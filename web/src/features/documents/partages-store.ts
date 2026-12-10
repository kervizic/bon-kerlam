/**
 * Documents d'ENTREPRISE et de CLIENTS (0052) : cache local IndexedDB, comme « Mes documents »,
 * pour les consulter SANS réseau (contrôle routier, accès à un site client). Lecture seule
 * côté chauffeur ; le bureau écrit en ligne puis recharge.
 * - affichage immédiat du cache, puis alignement sur le serveur (documents retirés effacés) ;
 * - miniatures (photo réduite, ou 1re page d'un PDF) téléchargées seulement si elles manquent ;
 * - originaux : seulement pour la consultation hors réseau du chauffeur (`originaux`) ; le
 *   bureau ne télécharge jamais les PDF entiers pour afficher une liste (la visionneuse les
 *   charge à l'ouverture) ;
 * - préchargement 1,5 s après l'ouverture de session (app-shell) ; purge à la déconnexion.
 */
import { useSyncExternalStore } from "react";
import { onLogout } from "@/app/session";
import type { DocumentPartageAlbum } from "@/lib/api/types";
import { loadData } from "@/lib/api/queries";
import { isDemoMode } from "@/lib/demo";
import { fetchBlob } from "@/lib/file-delivery";
import { thumbOf } from "@/lib/logic/doc-store";
import { idbStore, memoryStore, type KeyedStore } from "@/lib/logic/photo-queue";
import { STORAGE } from "@/lib/storage-keys";

export type PartageLocal = DocumentPartageAlbum & { files: Record<string, Blob> };
type Entree = { id: string; row: DocumentPartageAlbum; files: Record<string, Blob> };

const hasIdb = typeof indexedDB !== "undefined";

class PartagesStore {
  private docs: PartageLocal[] = [];
  private listeners = new Set<() => void>();
  charge = false;
  private enCours: Promise<void> | null = null;
  readonly cache: KeyedStore<Entree> = hasIdb
    ? idbStore(isDemoMode() ? STORAGE.indexedDb.partagesCacheDemo : STORAGE.indexedDb.partagesCache, "docs")
    : memoryStore();

  subscribe = (l: () => void) => {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  };
  snapshot = () => this.docs;
  snapshotCharge = () => this.charge;
  private emit() {
    this.listeners.forEach((l) => l());
  }

  private async depuisCache() {
    const all = await this.cache.getAll().catch(() => [] as Entree[]);
    this.docs = all.map((e) => ({ ...e.row, files: e.files }));
    this.emit();
  }

  /** Cache d'abord, puis serveur. Hors réseau : le cache reste affiché. */
  load({ originaux = true }: { originaux?: boolean } = {}): Promise<void> {
    if (this.enCours) return this.enCours;
    this.enCours = (async () => {
      await this.depuisCache();
      try {
        const d = await loadData();
        const rows = await d.listDocumentsPartages();
        const ids = new Set(rows.map((r) => r.id));
        for (const e of await this.cache.getAll().catch(() => [] as Entree[])) if (!ids.has(e.id)) await this.cache.delete(e.id);
        for (const row of rows) {
          const prev = await this.cache.get(row.id).catch(() => null);
          const files: Record<string, Blob> = {};
          // Tout fichier déjà en cache et encore dans l'album est gardé ; on complète ce qui manque.
          for (const f of row.fichiers) for (const p of [f.path, thumbOf(f.path)]) if (p && prev?.files[p]) files[p] = prev.files[p]!;
          const voulus = row.fichiers.flatMap((f) => [thumbOf(f.path)!, ...(originaux ? [f.path] : [])]);
          const manquants = voulus.filter((p) => !files[p]);
          if (manquants.length) {
            const urls = await d.signedUrlsDocumentsPartages(manquants).catch(() => ({}) as Record<string, string>);
            for (const p of manquants) {
              const b = urls[p] ? await fetchBlob(urls[p]).catch(() => null) : null;
              if (b) files[p] = b;
            }
          }
          await this.cache.put({ id: row.id, row, files });
        }
        await this.depuisCache();
      } catch {
        /* hors réseau ou refus : le cache reste affiché */
      } finally {
        this.charge = true;
        this.emit();
        this.enCours = null;
      }
    })();
    return this.enCours;
  }

  async purge() {
    await this.cache.clear().catch(() => undefined);
    this.docs = [];
    this.charge = false;
    this.emit();
  }
}

export const partagesStore = new PartagesStore();
onLogout(() => partagesStore.purge());

export function usePartages(): PartageLocal[] {
  return useSyncExternalStore(partagesStore.subscribe, partagesStore.snapshot);
}
export function usePartagesCharges(): boolean {
  return useSyncExternalStore(partagesStore.subscribe, partagesStore.snapshotCharge);
}
