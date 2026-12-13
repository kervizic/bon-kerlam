/**
 * Stockage persistant du bon sur le téléphone (journal des saisies + copie du bon), base IndexedDB
 * distincte de la base historique (pas de montée de version de celle-ci) : `<base>-bon`.
 * Survit à la fermeture de l'appli ; jamais vidé à la déconnexion (rattaché au compte).
 */
import { STORAGE } from "../storage-keys";
import type { Entree } from "./bon-journal";
import type { EtatCompte, StockageBon } from "./bon-local";

let ouverte: Promise<IDBDatabase> | null = null;
function base(): Promise<IDBDatabase> {
  if (ouverte) return ouverte;
  ouverte = new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") return reject(new Error("IndexedDB indisponible"));
    const req = indexedDB.open(`${STORAGE.indexedDb.main}-bon`, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("entrees")) db.createObjectStore("entrees", { keyPath: "seq", autoIncrement: true }).createIndex("compte", "compte");
      if (!db.objectStoreNames.contains("etats")) db.createObjectStore("etats");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  ouverte.catch(() => (ouverte = null));
  return ouverte;
}

function faire<T>(store: string, mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  return base().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(store, mode);
        const req = f(tx.objectStore(store));
        let r: T;
        req.onsuccess = () => (r = req.result as T);
        tx.oncomplete = () => resolve(r);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      }),
  );
}

export const stockageIdb: StockageBon = {
  entrees: async (compte) =>
    (await faire<Entree[]>("entrees", "readonly", (s) => s.index("compte").getAll(compte))).sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0)),
  ajouter: async (e) => {
    // Clé attribuée par la base : la propriété `seq` doit être ABSENTE (undefined est refusé).
    const { seq: _seq, ...sansCle } = e;
    return Number(await faire<IDBValidKey>("entrees", "readwrite", (s) => s.add(sansCle)));
  },
  maj: async (e) => void (await faire("entrees", "readwrite", (s) => s.put(e))),
  retirer: async (seq) => void (await faire("entrees", "readwrite", (s) => s.delete(seq))),
  lireEtat: (compte) => faire<EtatCompte | undefined>("etats", "readonly", (s) => s.get(compte)),
  ecrireEtat: async (compte, etat) => void (await faire("etats", "readwrite", (s) => s.put(etat, compte))),
};
