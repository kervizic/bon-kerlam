/**
 * État de synchronisation affiché par le badge « Enregistré / Envoi… / Hors ligne ».
 *
 * Équivalent de `window.bonSync` dans front/ (app.js) : `queueLength` = écritures
 * en attente dans la file IndexedDB (rejouées au retour du réseau),
 * `pendingSaves` = enregistrements en vol (autosave par champ). La file réelle
 * (étape Aujourd'hui) appelle `setQueueLength` et `trackSave` ; le badge et
 * l'invite de mise à jour (« moment calme ») ne lisent que ce store.
 */
import { useSyncExternalStore } from "react";

export type SyncState = "saved" | "sending" | "offline";

export interface SyncSnapshot {
  online: boolean;
  /** Écritures en file hors ligne, pas encore envoyées. */
  queueLength: number;
  /** Enregistrements en cours d'envoi. */
  pendingSaves: number;
}

let snapshot: SyncSnapshot = {
  online: typeof navigator === "undefined" ? true : navigator.onLine,
  queueLength: 0,
  pendingSaves: 0,
};
const listeners = new Set<() => void>();

function update(patch: Partial<SyncSnapshot>) {
  const next = { ...snapshot, ...patch };
  if (next.online === snapshot.online && next.queueLength === snapshot.queueLength && next.pendingSaves === snapshot.pendingSaves) return;
  snapshot = next;
  for (const l of listeners) l();
}

export function getSyncSnapshot(): SyncSnapshot {
  return snapshot;
}

export function subscribeSync(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Hors ligne si pas de réseau ; « Envoi… » si quelque chose attend ou part ; sinon « Enregistré ». */
export function deriveSyncState(s: SyncSnapshot): SyncState {
  if (!s.online) return "offline";
  if (s.queueLength > 0 || s.pendingSaves > 0) return "sending";
  return "saved";
}

export function setOnline(online: boolean): void {
  update({ online });
}

// Deux files alimentent le même compteur : l'ancienne file (autres fiches) et le journal du bon.
let fileAncienne = 0;
let journal = 0;
export function setQueueLength(queueLength: number): void {
  fileAncienne = Math.max(0, queueLength);
  update({ queueLength: fileAncienne + journal });
}
/** Saisies du bon pas encore parties (journal du bon sur le téléphone, 13/12/2026). */
export function setJournalLength(n: number): void {
  journal = Math.max(0, n);
  update({ queueLength: fileAncienne + journal });
}

/** Suit un enregistrement : « Envoi… » le temps de la promesse. */
export async function trackSave<T>(work: Promise<T>): Promise<T> {
  update({ pendingSaves: snapshot.pendingSaves + 1 });
  try {
    return await work;
  } finally {
    update({ pendingSaves: Math.max(0, snapshot.pendingSaves - 1) });
  }
}

/** Remet l'état à zéro (tests). */
export function resetSyncStatus(online = true): void {
  fileAncienne = 0;
  journal = 0;
  snapshot = { online, queueLength: 0, pendingSaves: 0 };
  for (const l of listeners) l();
}

let networkListening = false;
/** Branche `online` / `offline` du navigateur (appelé une fois au démarrage). */
export function listenNetworkStatus(): () => void {
  if (networkListening || typeof window === "undefined") return () => {};
  networkListening = true;
  const on = () => setOnline(true);
  const off = () => setOnline(false);
  window.addEventListener("online", on);
  window.addEventListener("offline", off);
  setOnline(navigator.onLine);
  return () => {
    networkListening = false;
    window.removeEventListener("online", on);
    window.removeEventListener("offline", off);
  };
}

export function useSyncSnapshot(): SyncSnapshot {
  return useSyncExternalStore(subscribeSync, getSyncSnapshot, getSyncSnapshot);
}

export function useSyncState(): SyncState {
  return deriveSyncState(useSyncSnapshot());
}
