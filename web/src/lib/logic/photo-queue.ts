/* photo-queue.ts — file d'envoi des photos de ligne (beta.35).
 * Port TypeScript de front/assets/photo-queue.js (logique identique ; seule
 * différence : le nom de base IndexedDB par défaut d'`idbStore` vient de
 * STORAGE.indexedDb.photos, cf. "@/lib/storage-keys").
 *
 * TOUTE photo passe par cette file (en ligne comme hors ligne) : elle est
 * d'abord conservée localement (IndexedDB), affichée tout de suite avec un
 * indicateur « en attente », puis envoyée dès que possible (immédiatement si le
 * réseau est là, sinon au retour du réseau). L'envoi est IDEMPOTENT : l'id de la
 * photo (UUID) est aussi son nom de fichier ; un doublon (objet ou ligne déjà
 * présent) est traité comme un succès. Une erreur DÉFINITIVE (droits, plafond,
 * ligne supprimée) retire la photo de la file ; une erreur réseau la conserve.
 *
 * Aucune dépendance DOM hors `idbStore` : testable sous Node (photo-queue.test.ts).
 */
import { STORAGE } from "@/lib/storage-keys";

export const MAX_PER_TYPE = 4;
export const BUCKET = "photos-lignes";

type Id = string | number;

/** Clé d'un élément de magasin (keyPath "id"). */
export type StoreKey = Id;

/** Élément quelconque d'un magasin keyé par `id`. */
export interface StoredItem {
  id: StoreKey;
  queuedAt?: string;
  [key: string]: unknown;
}

/** Magasin injecté ({ put, get, delete, getAll, clear }). */
export interface KeyedStore<T extends { id: StoreKey }> {
  put(item: T): Promise<void>;
  delete(id: StoreKey): Promise<void>;
  get(id: StoreKey): Promise<T | null>;
  getAll(): Promise<T[]>;
  clear(): Promise<void>;
}

/** Élément de la file des photos de ligne. */
export interface PhotoQueueItem {
  id: string;
  lvId: Id;
  tourId: Id;
  ligneId: Id;
  type: string;
  takenAt: string;
  lat?: number | null;
  lng?: number | null;
  accuracy?: number | null;
  blob?: unknown;
  thumb?: unknown;
  queuedAt?: string;
}

/** Ligne SQL bon.ligne_photos. */
export interface LignePhotoRow {
  id: string;
  ligne_id: Id;
  lv_id: Id;
  tour_id: Id;
  type: string;
  taken_at: string;
  lat: number | null;
  lng: number | null;
  accuracy_m: number | null;
  storage_path: string;
}

export function photoPaths(lvId: Id, ligneId: Id, id: Id): { path: string; thumbPath: string } {
  const path = `lv/${lvId}/ligne/${ligneId}/${id}.jpg`;
  return { path, thumbPath: thumbPathOf(path) };
}

export function thumbPathOf(path: unknown): string {
  return String(path).replace(/\.jpg$/, ".thumb.jpg");
}

interface PhotoLike {
  ligne_id?: Id | null;
  type?: string | null;
  taken_at?: string | null;
}

/** Nombre de photos d'un type sur une ligne (photos en base + en attente). */
export function countByType(photos: readonly PhotoLike[] | null | undefined, ligneId: Id, type: string): number {
  return (photos || []).filter((p) => String(p.ligne_id) === String(ligneId) && p.type === type).length;
}

export function canAdd(photos: readonly PhotoLike[] | null | undefined, ligneId: Id, type: string): boolean {
  return countByType(photos, ligneId, type) < MAX_PER_TYPE;
}

/** Ordre d'affichage : Avant puis Après, chacun du plus ancien au plus récent. */
export function sortPhotos<T extends PhotoLike>(photos: readonly T[] | null | undefined): T[] {
  const rank = (t: string | null | undefined): number => (t === "avant" ? 0 : 1);
  return (photos || []).slice().sort((a, b) =>
    rank(a.type) - rank(b.type) || String(a.taken_at).localeCompare(String(b.taken_at)));
}

/** Forme lâche d'une erreur Supabase / storage / réseau. */
interface ErrorLike {
  code?: unknown;
  status?: unknown;
  statusCode?: unknown;
  message?: unknown;
  error?: unknown;
}

export function isDuplicate(err: unknown): boolean {
  if (!err) return false;
  const e = Object(err) as ErrorLike;
  const code = String(e.code || "");
  const status = Number(e.status || e.statusCode || 0);
  return code === "23505" || status === 409 || /duplicate|already exists/i.test(String(e.message || e.error || ""));
}

/** Erreur définitive (rejouer ne servirait à rien) vs transitoire (réseau). */
export function isPermanentError(err: unknown): boolean {
  if (!err) return false;
  if (isDuplicate(err)) return false;
  const e = Object(err) as ErrorLike;
  const code = String(e.code || "");
  // 42501 RLS/droits, 23514 plafond/cohérence, 23503 ligne/lettre supprimée, 22xxx données.
  if (/^(42501|23514|23503|23502|22)/.test(code)) return true;
  const status = Number(e.status || e.statusCode || 0);
  return status >= 400 && status < 500 && status !== 408 && status !== 429;
}

/** Ligne SQL (bon.ligne_photos) d'un élément de file. */
export function rowOf(item: PhotoQueueItem): LignePhotoRow {
  return {
    id: item.id,
    ligne_id: item.ligneId,
    lv_id: item.lvId,
    tour_id: item.tourId,
    type: item.type,
    taken_at: item.takenAt,
    lat: item.lat ?? null,
    lng: item.lng ?? null,
    accuracy_m: item.accuracy ?? null,
    storage_path: photoPaths(item.lvId, item.ligneId, item.id).path,
  };
}

/** Magasin en mémoire (tests, mode démo). */
export function memoryStore<T extends { id: StoreKey } = StoredItem>(): KeyedStore<T> {
  const m = new Map<StoreKey, T>();
  return {
    async put(item) { m.set(item.id, item); },
    async delete(id) { m.delete(id); },
    async get(id) { return m.get(id) || null; },
    async getAll() { return Array.from(m.values()); },
    async clear() { m.clear(); },
  };
}

/** Évolution de la file, passée à `onChange`. */
export type QueueEvent<T> =
  | { sent: T }
  | { dropped: T }
  | { queued: T }
  | { removed: StoreKey };

export interface PhotoQueueOptions<T extends { id: StoreKey; queuedAt?: string }> {
  store: KeyedStore<T>;
  upload: (item: T) => unknown;
  onChange?: (event: QueueEvent<T>) => void;
  onDrop?: (item: T, err: unknown) => void;
}

export interface PhotoQueue<T extends { id: StoreKey; queuedAt?: string }> {
  enqueue(item: T): Promise<number>;
  /** Envoie ce qui est en file ; un seul envoi à la fois (appels concurrents mutualisés). */
  flush(): Promise<number>;
  list(): Promise<T[]>;
  remove(id: StoreKey): Promise<void>;
}

/**
 * File d'envoi. `upload(item)` doit lever en cas d'échec (erreur portant
 * code/status). `onChange()` est appelé à chaque évolution (ajout, envoi,
 * abandon) ; `onDrop(item, err)` sur abandon définitif.
 */
export function createPhotoQueue<T extends { id: StoreKey; queuedAt?: string }>(
  { store, upload, onChange = () => {}, onDrop = () => {} }: PhotoQueueOptions<T>,
): PhotoQueue<T> {
  let running: Promise<number> | null = null;
  let again = false; // élément ajouté pendant un envoi : relance immédiate

  async function runOnce(): Promise<number> {
    const items = (await store.getAll()).sort((a, b) => String(a.queuedAt).localeCompare(String(b.queuedAt)));
    let sent = 0;
    for (const item of items) {
      try {
        await upload(item);
        await store.delete(item.id);
        sent += 1;
        onChange({ sent: item });
      } catch (err) {
        if (isPermanentError(err)) {
          await store.delete(item.id);
          onDrop(item, err);
          onChange({ dropped: item });
          continue;
        }
        break; // réseau absent : on réessaiera au retour du réseau
      }
    }
    return sent;
  }

  return {
    async enqueue(item) {
      await store.put({ queuedAt: new Date().toISOString(), ...item });
      onChange({ queued: item });
      return this.flush();
    },
    /** Envoie ce qui est en file ; un seul envoi à la fois (appels concurrents mutualisés). */
    flush() {
      if (running) {
        again = true;
        return running;
      }
      running = (async () => {
        let sent = 0;
        do {
          again = false;
          sent += await runOnce();
        } while (again);
        return sent;
      })().finally(() => { running = null; });
      return running;
    },
    async list() { return store.getAll(); },
    async remove(id) { await store.delete(id); onChange({ removed: id }); },
  };
}

/* --------------------------------------------------------- IndexedDB (nav.) -- */
// Les Blobs sont stockés en ArrayBuffer (plus robuste sur Safari iOS), avec leur
// type MIME (beta.36 : PDF des documents) ; y compris dans un sous-objet `files`.
// Rétro-compatible : un ArrayBuffer nu (file beta.35) est relu en image/jpeg.
const isBlob = (v: unknown): v is Blob =>
  !!v && typeof (v as Blob).arrayBuffer === "function" && typeof (v as Blob).type === "string";

/** Blob sérialisé pour IndexedDB. */
export interface PackedBlob {
  __blob: ArrayBuffer;
  type: string;
}

function isPackedBlob(v: unknown): v is PackedBlob {
  return !!v && (v as { __blob?: unknown }).__blob instanceof ArrayBuffer;
}

export async function packBlobs(obj: object | null | undefined): Promise<Record<string, unknown>> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj || {})) {
    if (isBlob(v)) out[k] = { __blob: await v.arrayBuffer(), type: v.type || "image/jpeg" };
    else if (k === "files" && v && typeof v === "object") out[k] = await packBlobs(v);
    else out[k] = v;
  }
  return out;
}

export function unpackBlobs(obj: object | null | undefined): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj || {})) {
    if (isPackedBlob(v)) out[k] = new Blob([v.__blob], { type: v.type || "image/jpeg" });
    else if (v instanceof ArrayBuffer) out[k] = new Blob([v], { type: "image/jpeg" });
    else if (k === "files" && v && typeof v === "object") out[k] = unpackBlobs(v);
    else out[k] = v;
  }
  return out;
}

export function idbStore<T extends { id: StoreKey } = StoredItem>(
  dbName: string = STORAGE.indexedDb.photos,
  storeName: string = "queue",
): KeyedStore<T> {
  let dbp: Promise<IDBDatabase> | null = null;
  const open = (): Promise<IDBDatabase> => {
    if (!dbp) {
      dbp = new Promise<IDBDatabase>((resolve, reject) => {
        const req = indexedDB.open(dbName, 1);
        req.onupgradeneeded = () => req.result.createObjectStore(storeName, { keyPath: "id" });
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    }
    return dbp;
  };
  const tx = async <R>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<R>): Promise<R | undefined> => {
    const db = await open();
    return new Promise<R | undefined>((resolve, reject) => {
      const t = db.transaction(storeName, mode);
      const r = fn(t.objectStore(storeName));
      t.oncomplete = () => resolve(r && "result" in r ? r.result : undefined);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    });
  };
  return {
    async put(item) {
      const rec = await packBlobs(item);
      await tx("readwrite", (s) => s.put(rec));
    },
    async get(id) {
      const r = await tx<unknown>("readonly", (s) => s.get(id));
      return r ? (unpackBlobs(r) as unknown as T) : null;
    },
    async delete(id) { await tx("readwrite", (s) => s.delete(id)); },
    async getAll() {
      const rows = (await tx<unknown[]>("readonly", (s) => s.getAll())) || [];
      return rows.map((row) => unpackBlobs(row as object) as unknown as T);
    },
    async clear() { await tx("readwrite", (s) => s.clear()); },
  };
}
