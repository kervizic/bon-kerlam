/**
 * « Mes documents » (port de front/assets/my-documents.js, partie données) :
 * - cache local IndexedDB des documents du SEUL propriétaire connecté (recto,
 *   verso, miniatures, PDF) pour les montrer sans réseau (contrôle routier) ;
 * - file d'envoi IndexedDB : ajouts / modifications / suppressions hors ligne
 *   envoyés au retour du réseau ; liste = cache + opérations en file ;
 * - affichage immédiat du local puis alignement sur le serveur ;
 * - préchargement silencieux 1,5 s après l'ouverture de session ;
 * - à la déconnexion : dernier envoi borné à 4 s puis purge cache + file.
 */
import { useSyncExternalStore } from "react";
import { loadData } from "@/lib/api/queries";
import { isDemoMode } from "@/lib/demo";
import { mergeDocs, purgeLocal, rowOf, syncCache, type DocCacheEntry, type DocOp, type DocRow, type MergedDoc } from "@/lib/logic/doc-store";
import { createPhotoQueue, idbStore, memoryStore, type KeyedStore } from "@/lib/logic/photo-queue";
import { notifyError } from "@/lib/notify";
import { STORAGE } from "@/lib/storage-keys";

export type Doc = MergedDoc<Blob>;
type Op = DocOp<Blob> & { id: string; queuedAt: string };

const demo = isDemoMode();
const hasIdb = typeof indexedDB !== "undefined";

class DocsStore {
  private docs: Doc[] = [];
  private listeners = new Set<() => void>();
  private email = "";
  private userId: string | number | null = null;
  private renderTimer: ReturnType<typeof setTimeout> | null = null;
  readonly cache: KeyedStore<DocCacheEntry<Blob>> = hasIdb
    ? idbStore(demo ? STORAGE.indexedDb.docsCacheDemo : STORAGE.indexedDb.docsCache, "docs")
    : memoryStore();
  readonly queueStore: KeyedStore<Op> = hasIdb ? idbStore(demo ? STORAGE.indexedDb.docsQueueDemo : STORAGE.indexedDb.docsQueue, "queue") : memoryStore();
  readonly queue = createPhotoQueue<Op>({
    store: this.queueStore,
    upload: async (op) => (await loadData()).sendDocumentOp(op as never),
    onChange: async (ev) => {
      const sent = (ev as { sent?: Op }).sent;
      if (sent) {
        try {
          if (sent.kind === "original") {
            /* sauvegarde serveur seulement : rien dans le cache du téléphone */
          } else if (sent.kind === "delete") await this.cache.delete(sent.docId);
          else {
            const prev = await this.cache.get(sent.docId);
            await this.cache.put({
              id: sent.docId,
              owner: sent.owner || this.email,
              row: { ...(prev ? prev.row : {}), ...sent.row },
              files: { ...(prev ? prev.files : {}), ...(sent.files || {}) },
            });
          }
        } catch {
          /* cache indisponible : affichage serveur au prochain chargement */
        }
      }
      if (sent || (ev as { dropped?: unknown }).dropped) this.scheduleRender();
    },
    onDrop: (_op, err) => notifyError(`Document non envoyé : ${(err as Error)?.message || "refusé"}`),
  });

  subscribe = (l: () => void) => {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  };
  snapshot = () => this.docs;
  /** Vrai dès que le serveur a répondu (ou a échoué) : avant, une liste vide n'est PAS « aucun document ». */
  charge = false;
  snapshotCharge = () => this.charge;
  private emit() {
    this.listeners.forEach((l) => l());
  }

  setContext(email: string | null, userId: string | number | null) {
    if (String(email ?? "").toLowerCase() !== this.email) this.charge = false;
    this.email = String(email ?? "").toLowerCase();
    this.userId = userId;
  }

  async localList(owner = this.email): Promise<Doc[]> {
    const cached = await this.cache.getAll().catch(() => [] as DocCacheEntry<Blob>[]);
    const ops = await this.queue.list().catch(() => [] as Op[]);
    return mergeDocs(cached, ops, owner || null);
  }

  private scheduleRender() {
    if (this.renderTimer) return;
    this.renderTimer = setTimeout(async () => {
      this.renderTimer = null;
      this.docs = await this.localList();
      this.emit();
    }, 30);
  }

  private async fetchFiles(paths: string[]): Promise<Record<string, Blob>> {
    const urls = await (await loadData()).signedUrlsDocuments(paths);
    const out: Record<string, Blob> = {};
    await Promise.all(
      Object.entries(urls || {}).map(async ([p, url]) => {
        const r = await fetch(url, { cache: "no-store" });
        if (r.ok) out[p] = await r.blob();
      }),
    );
    return out;
  }

  /** Local d'abord (immédiat, hors ligne), puis alignement sur le serveur. */
  async load(): Promise<void> {
    this.docs = await this.localList();
    this.emit();
    try {
      if (this.userId == null) throw new Error("profil indisponible");
      const rows = (await (await loadData()).listDocumentsChauffeur(this.userId)) as unknown as (DocRow & { id: string })[];
      await syncCache({ cache: this.cache, rows, owner: this.email, fetchFiles: (p) => this.fetchFiles(p) });
      this.docs = await this.localList();
    } catch {
      /* hors ligne : on reste sur le cache local */
    }
    this.charge = true;
    this.emit();
    void this.queue.flush().catch(() => {});
  }

  async enqueue(op: Omit<Op, "id" | "owner" | "queuedAt"> & { queuedAt?: string }): Promise<void> {
    const full = { id: crypto.randomUUID(), owner: this.email, queuedAt: new Date().toISOString(), ...op } as Op;
    try {
      await this.queue.enqueue(full);
    } catch {
      notifyError("Stockage local indisponible.");
    }
    this.scheduleRender();
  }

  /** Face(s) en file, puis leurs photos d'origine JUSTE DERRIÈRE (envoyées après, jamais bloquantes). */
  async upsert(row: DocRow & { id: string }, files: Record<string, Blob>, originaux: Record<string, Blob> = {}): Promise<void> {
    const t = Date.now();
    await this.enqueue({ kind: "upsert", docId: row.id, row: rowOf(row) as DocRow, files, queuedAt: new Date(t).toISOString() });
    if (Object.keys(originaux).length)
      await this.enqueue({ kind: "original", docId: row.id, files: originaux, queuedAt: new Date(t + 1).toISOString() });
  }

  /** Suppression : retire d'abord les opérations en file du document, puis met en file la suppression. */
  async remove(docId: string, existed = true): Promise<void> {
    try {
      for (const o of (await this.queue.list()).filter((x) => x.docId === docId)) await this.queue.remove(o.id);
    } catch {
      /* file indisponible */
    }
    if (existed) await this.enqueue({ kind: "delete", docId });
    else this.scheduleRender();
  }

  /** Déconnexion : dernier envoi (4 s max) puis purge du cache et de la file. */
  async purge(): Promise<void> {
    await purgeLocal({ cache: this.cache, queueStore: this.queueStore, flush: () => this.queue.flush(), timeoutMs: 4000 });
    this.docs = [];
    this.emit();
  }

  /** Documents du cache sans session (écran de connexion hors ligne), lecture seule. */
  async offlineDocs(): Promise<Doc[]> {
    return this.localList("");
  }
}

export const docsStore = new DocsStore();

export function useDocs(): Doc[] {
  return useSyncExternalStore(docsStore.subscribe, docsStore.snapshot, docsStore.snapshot);
}

/** La liste a-t-elle reçu la réponse du serveur (ou son échec) ? */
export function useDocsCharges(): boolean {
  return useSyncExternalStore(docsStore.subscribe, docsStore.snapshotCharge, docsStore.snapshotCharge);
}
