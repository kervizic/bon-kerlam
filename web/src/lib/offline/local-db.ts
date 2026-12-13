/**
 * Base IndexedDB principale (port de front/assets/app.js openDb / idb*) :
 * nom STORAGE.indexedDb.main, version 2, magasins :
 *  - "cache"    (clé/valeur) : dernier instantané connu (lettre du jour, hors ligne) ;
 *  - "queue"    (autoIncrement, keyPath id) : écritures en attente de réseau ;
 *  - "pdfcache" (clé/valeur) : PDF des lettres non signées du chauffeur.
 * Même schéma que front/ : à la bascule (noms définitifs), les données d'un
 * chauffeur restent lisibles.
 */
import { STORAGE } from "../storage-keys";

export const DB_VERSION = 2;
export type StoreName = "cache" | "queue" | "pdfcache";

let dbPromise: Promise<IDBDatabase> | null = null;

export function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") return reject(new Error("IndexedDB indisponible"));
    const req = indexedDB.open(STORAGE.indexedDb.main, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("cache")) db.createObjectStore("cache");
      if (!db.objectStoreNames.contains("queue")) db.createObjectStore("queue", { keyPath: "id", autoIncrement: true });
      if (!db.objectStoreNames.contains("pdfcache")) db.createObjectStore("pdfcache");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  dbPromise.catch(() => {
    dbPromise = null;
  });
  return dbPromise;
}

function request<T>(store: StoreName, mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(store, mode);
        const req = run(tx.objectStore(store));
        if (mode === "readonly") {
          req.onsuccess = () => resolve(req.result as T);
          req.onerror = () => reject(req.error);
        } else {
          let result: T;
          req.onsuccess = () => (result = req.result as T);
          tx.oncomplete = () => resolve(result);
          tx.onerror = () => reject(tx.error);
        }
      }),
  );
}

export const idbGet = <T>(store: StoreName, key: IDBValidKey) => request<T | undefined>(store, "readonly", (s) => s.get(key));
export const idbSet = (store: StoreName, key: IDBValidKey, value: unknown) => request<IDBValidKey>(store, "readwrite", (s) => s.put(value, key)).then(() => undefined);
export const idbAdd = (store: StoreName, value: unknown) => request<IDBValidKey>(store, "readwrite", (s) => s.add(value));
export const idbDelete = (store: StoreName, key: IDBValidKey) => request<undefined>(store, "readwrite", (s) => s.delete(key)).then(() => undefined);
export const idbAll = <T>(store: StoreName) => request<T[]>(store, "readonly", (s) => s.getAll()).then((r) => r ?? []);
export const idbKeys = (store: StoreName) => request<IDBValidKey[]>(store, "readonly", (s) => s.getAllKeys()).then((r) => r ?? []);
/** Réécrit un élément d'un magasin à clé interne (keyPath) : file d'écritures. */
export const idbSetKeyPath = (store: StoreName, _key: IDBValidKey, value: unknown) => request<IDBValidKey>(store, "readwrite", (s) => s.put(value)).then(() => undefined);
