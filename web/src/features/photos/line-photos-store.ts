/**
 * Photos « Avant » / « Après » par ligne de marchandise (port de
 * front/assets/line-photos.js, logique identique, sans DOM) :
 * - 4 photos max par type et par ligne (canAdd) ;
 * - TOUTE photo passe par la file locale IndexedDB (photo-queue) : affichée
 *   tout de suite avec « en attente d'envoi », envoyée dès que possible,
 *   idempotente, erreurs définitives retirées (toast) ;
 * - filigrane (type, n° de lettre, date/heure, GPS), EXIF retiré, 1600 px ;
 * - ajout possible après signature ; suppression interdite sur lettre signée,
 *   sinon permise pour une photo en attente ou prise par l'utilisateur ;
 * - URL signées mises en cache 9 min ; relance de la file au retour du réseau,
 *   au premier plan et toutes les 30 s.
 */
import { useSyncExternalStore } from "react";
import { loadData } from "@/lib/api/queries";
import type { LettreVoiture } from "@/lib/api/types";
import {
  canAdd,
  createPhotoQueue,
  idbStore,
  memoryStore,
  photoPaths,
  sortPhotos,
  thumbPathOf,
  type KeyedStore,
  type PhotoQueueItem,
} from "@/lib/logic/photo-queue";
import { blobToDataUrl, getGps, photoMeta, watermarkImage, watermarkLines, type GpsPosition, type PhotoOrigin } from "@/lib/logic/photo-watermark";
import { readExif } from "@/lib/logic/exif";
import { isDemoMode } from "@/lib/demo";
import { notifyError } from "@/lib/notify";
import { STORAGE } from "@/lib/storage-keys";

export const URL_TTL_MS = 9 * 60 * 1000; // URL signées 10 min côté serveur : marge 1 min
export type PhotoType = "avant" | "apres";

export interface LinePhoto {
  id: string;
  ligne_id: string | number;
  lv_id: string | number;
  tour_id: string | number;
  type: PhotoType;
  taken_at: string;
  storage_path: string;
  created_by: string | null;
  pending: boolean;
  localThumb?: string;
  localFull?: string;
  /** Lignes inscrites sur la photo (photos locales : texte alternatif). */
  watermark?: string[];
}

/** L'origine (prise / import) et le filigrane suivent la photo jusque dans la file hors ligne. */
type QueueItem = PhotoQueueItem & { id: string; blob: Blob; thumb: Blob; createdBy: string | null; queuedAt?: string; origin?: PhotoOrigin; watermark?: string[] };

function uuid(): string {
  return crypto.randomUUID();
}

class LinePhotosStore {
  private photos = new Map<string, LinePhoto>();
  private urls = new Map<string, { url: string; at: number }>();
  private listeners = new Set<() => void>();
  private version = 0;
  private lv: LettreVoiture | null = null;
  private email: string | null = null;
  private started = false;
  readonly queue = createPhotoQueue<QueueItem>({
    store: (typeof indexedDB !== "undefined"
      ? idbStore(isDemoMode() ? STORAGE.indexedDb.photosDemo : STORAGE.indexedDb.photos)
      : memoryStore()) as KeyedStore<QueueItem>,
    upload: async (item) => (await loadData()).uploadLignePhoto(item as never),
    onChange: (ev) => {
      const sent = (ev as { sent?: QueueItem }).sent;
      const p = sent ? this.photos.get(sent.id) : undefined;
      if (p) {
        p.pending = false;
        this.emit();
      }
    },
    onDrop: (item, err) => {
      this.photos.delete(item.id);
      this.emit();
      notifyError(`Photo non envoyée : ${(err as Error)?.message || "refusée"}`);
    },
  });

  subscribe = (l: () => void) => {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  };
  snapshot = () => this.version;
  private emit() {
    this.version++;
    this.listeners.forEach((l) => l());
  }

  /** Relance de la file : retour du réseau, premier plan, toutes les 30 s. */
  start(): () => void {
    if (this.started) return () => {};
    this.started = true;
    const kick = () => void this.queue.flush().catch(() => {});
    const onVis = () => document.visibilityState === "visible" && kick();
    window.addEventListener("online", kick);
    document.addEventListener("visibilitychange", onVis);
    const timer = setInterval(async () => {
      if ((await this.queue.list().catch(() => [])).length && navigator.onLine !== false) kick();
    }, 30_000);
    kick();
    return () => {
      this.started = false;
      window.removeEventListener("online", kick);
      document.removeEventListener("visibilitychange", onVis);
      clearInterval(timer);
    };
  }

  setContext(lv: LettreVoiture | null, email: string | null) {
    this.lv = lv;
    this.email = email;
  }

  /** Photos de la lettre : serveur + photos encore en file (hors ligne). */
  async loadLv(lv: LettreVoiture | null): Promise<void> {
    for (const p of this.photos.values()) this.revoke(p);
    this.photos.clear();
    // Garde la lettre complète (statut, numéro) posée par setContext si c'est la même.
    if (!lv || String(this.lv?.id) !== String(lv.id)) this.lv = lv;
    if (!lv || lv.id == null) return this.emit();
    let rows: LinePhoto[];
    try {
      rows = (await (await loadData()).listLignePhotos(lv.id)) as unknown as LinePhoto[];
    } catch {
      rows = []; // hors ligne : au moins les photos en attente
    }
    for (const r of rows) this.photos.set(r.id, { ...r, pending: false });
    const pending = await this.queue.list().catch(() => [] as QueueItem[]);
    for (const it of pending) {
      if (String(it.lvId) !== String(lv.id) || this.photos.has(it.id)) continue;
      this.photos.set(it.id, await this.localPhoto(it));
    }
    this.emit();
    void this.queue.flush().catch(() => {});
  }

  private async localPhoto(it: QueueItem): Promise<LinePhoto> {
    let localThumb: string;
    try {
      localThumb = await blobToDataUrl(it.thumb);
    } catch {
      localThumb = URL.createObjectURL(it.thumb);
    }
    return {
      id: it.id,
      ligne_id: it.ligneId,
      lv_id: it.lvId,
      tour_id: it.tourId,
      type: it.type as PhotoType,
      taken_at: it.takenAt,
      storage_path: photoPaths(it.lvId, it.ligneId, it.id).path,
      created_by: it.createdBy ?? this.email,
      pending: true,
      localThumb,
      localFull: URL.createObjectURL(it.blob),
      watermark: it.watermark,
    };
  }

  private revoke(p: LinePhoto) {
    if (p.localThumb?.startsWith("blob:")) URL.revokeObjectURL(p.localThumb);
    if (p.localFull) URL.revokeObjectURL(p.localFull);
  }

  photosOf(ligneId: string | number): LinePhoto[] {
    return sortPhotos([...this.photos.values()].filter((p) => String(p.ligne_id) === String(ligneId)));
  }

  countForTour(tourId: string | number): number {
    return [...this.photos.values()].filter((p) => String(p.tour_id) === String(tourId)).length;
  }

  canAdd(ligneId: string | number, type: PhotoType): boolean {
    return canAdd(this.photosOf(ligneId), ligneId, type);
  }

  /**
   * Original d'une photo EN ATTENTE d'envoi, lu dans la file (pas par fetch d'une URL d'objet :
   * la CSP de /react/ n'autorise pas `blob:` en connect-src). Null si elle n'y est plus.
   */
  async pendingBlob(id: string): Promise<Blob | null> {
    const items = await this.queue.list().catch(() => [] as QueueItem[]);
    return items.find((it) => it.id === id)?.blob ?? null;
  }

  canDelete(p: LinePhoto): boolean {
    if (!this.lv || this.lv.statut === "signee") return false;
    // Bon parti en signature (0045) : rien ne se supprime (la base le refuserait aussi).
    const lv = this.lv as { statut?: string; documenso_document_id?: unknown; signature_job_state?: string | null };
    if (lv.statut === "envoyee" || lv.documenso_document_id != null || lv.signature_job_state === "recording" || lv.signature_job_state === "sending") return false;
    if (p.pending) return true;
    return !!(this.email && p.created_by && p.created_by.toLowerCase() === this.email.toLowerCase());
  }

  /**
   * Prise ou import d'une photo : filigrane selon l'origine (photoMeta), mise en
   * file, affichage immédiat. `gps` : position du navigateur, PRISE seulement.
   */
  async add(
    file: File,
    target: { ligneId: string | number; tourId: string | number; type: PhotoType },
    { origin, gps }: { origin: PhotoOrigin; gps?: Promise<GpsPosition | null> | null },
  ) {
    const lv = this.lv;
    if (!file || !lv || lv.id == null || !this.canAdd(target.ligneId, target.type)) return;
    const now = new Date(); // horloge de l'appareil au moment de la prise
    const exif = readExif(await file.arrayBuffer().catch(() => new ArrayBuffer(0)));
    const browserPos = origin === "camera" ? await Promise.race([gps ?? Promise.resolve(null), new Promise<null>((r) => setTimeout(() => r(null), 2500))]) : null;
    const meta = photoMeta(origin, exif, { now, gps: browserPos });
    const pos = meta.gps;
    const takenAt = meta.takenAt ?? now; // colonne obligatoire ; non inscrite sur une photo importée sans date
    const watermark = watermarkLines({ type: target.type, numero: lv.numero ?? null, takenAt: meta.takenAt, gps: pos });
    let out;
    try {
      out = await watermarkImage(file, { type: target.type, numero: lv.numero ?? null, takenAt: meta.takenAt, gps: pos });
    } catch {
      notifyError("Image illisible.");
      return;
    }
    const item: QueueItem = {
      id: uuid(),
      lvId: lv.id,
      tourId: target.tourId,
      ligneId: Number(target.ligneId),
      type: target.type,
      takenAt: takenAt.toISOString(),
      lat: pos ? pos.lat : null,
      lng: pos ? pos.lng : null,
      accuracy: pos && Number.isFinite(pos.accuracy) ? (pos.accuracy ?? null) : null,
      blob: out.blob,
      thumb: out.thumb,
      createdBy: this.email,
      origin,
      watermark,
    };
    this.photos.set(item.id, await this.localPhoto(item));
    this.emit();
    await this.queue.enqueue(item).catch(() => {});
  }

  async remove(p: LinePhoto): Promise<boolean> {
    if (!this.canDelete(p)) return false;
    try {
      if (p.pending) await this.queue.remove(p.id);
      else await (await loadData()).deleteLignePhoto(p.id);
    } catch {
      notifyError("Suppression impossible pour le moment.");
      return false;
    }
    this.revoke(p);
    this.photos.delete(p.id);
    this.emit();
    return true;
  }

  /** Ligne supprimée : ses photos partent avec elle (file locale comprise). */
  async removeLine(ligneId: string | number): Promise<void> {
    for (const p of this.photosOf(ligneId)) {
      if (p.pending) await this.queue.remove(p.id).catch(() => {});
      this.revoke(p);
      this.photos.delete(p.id);
    }
    this.emit();
  }

  /** URL signées (cache 9 min) ; hors ligne : rien, réessai à la prochaine apparition. */
  async urlsFor(paths: string[]): Promise<Record<string, string>> {
    const now = Date.now();
    const missing = paths.filter((p) => !this.urls.has(p) || now - this.urls.get(p)!.at > URL_TTL_MS);
    if (missing.length) {
      try {
        const got = await (await loadData()).signedUrlsLignePhotos(missing);
        for (const [p, url] of Object.entries(got ?? {})) this.urls.set(p, { url, at: now });
      } catch {
        /* hors ligne */
      }
    }
    const out: Record<string, string> = {};
    for (const p of paths) if (this.urls.has(p)) out[p] = this.urls.get(p)!.url;
    return out;
  }

  cachedUrl(path: string): string | undefined {
    return this.urls.get(path)?.url;
  }
}

export const linePhotos = new LinePhotosStore();
export { getGps, thumbPathOf };

/** Photos d'une ligne, rafraîchies à chaque changement du magasin. */
export function useLinePhotos(ligneId: string | number | null): LinePhoto[] {
  useSyncExternalStore(linePhotos.subscribe, linePhotos.snapshot, linePhotos.snapshot);
  return ligneId == null ? [] : linePhotos.photosOf(ligneId);
}
