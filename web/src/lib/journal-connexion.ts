/**
 * Journal LOCAL des arrivées sur l'écran de connexion (Manu 09/12/2026 : reconnexions
 * inexpliquées). Sur l'appareil seulement, dans le stockage local (clé
 * STORAGE.local.journalConnexion) : date et raison, jamais d'e-mail ni de jeton.
 * 20 entrées au plus. Consultable dans la console du navigateur :
 * JSON.parse(localStorage.getItem("bon_journal_connexion")).
 */
import { readStorage, writeStorage } from "@/lib/safe-storage";
import { STORAGE } from "@/lib/storage-keys";

export type RaisonConnexion = "pas-de-session" | "session-expiree" | "deconnexion-volontaire" | "erreur-reseau";
export interface EntreeJournal {
  le: string;
  raison: RaisonConnexion;
}

const MAX = 20;
const DECONNEXION = "bon_deconnexion_volontaire";

export function lireJournalConnexion(): EntreeJournal[] {
  try {
    const v = JSON.parse(readStorage(STORAGE.local.journalConnexion) ?? "[]") as unknown;
    return Array.isArray(v) ? (v.filter((e) => e && typeof e.le === "string" && typeof e.raison === "string") as EntreeJournal[]) : [];
  } catch {
    return [];
  }
}

export function noterArriveeConnexion(raison: RaisonConnexion, le: Date = new Date()): void {
  const j = [...lireJournalConnexion(), { le: le.toISOString(), raison }].slice(-MAX);
  writeStorage(STORAGE.local.journalConnexion, JSON.stringify(j));
}

/** Déconnexion volontaire : notée tout de suite, et l'arrivée qui suit le rechargement n'est pas comptée deux fois. */
export function noterDeconnexionVolontaire(): void {
  noterArriveeConnexion("deconnexion-volontaire");
  writeStorage(DECONNEXION, "1", "session");
}

export function consommerDeconnexionVolontaire(): boolean {
  if (readStorage(DECONNEXION, "session") !== "1") return false;
  writeStorage(DECONNEXION, null, "session");
  return true;
}
