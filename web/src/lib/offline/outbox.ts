/**
 * File d'écritures hors ligne (port de front/assets/app.js enqueueWrite /
 * flushQueue / patchRemote) : une écriture qui échoue pour cause RÉSEAU est
 * mise en file (IndexedDB « queue ») et rejouée dans l'ordre au retour du réseau
 * et toutes les 30 s ; une panne réseau arrête le rejeu (rien n'est sauté).
 * 13/12/2026 (bon sur le téléphone) :
 * - une écriture REFUSÉE par le serveur (droits, bon signé…) ne bloque plus la file : elle est
 *   retirée, signalée (onRefus : message au chauffeur, trace pour le bureau), la suite part ;
 * - chaque écriture est rattachée au compte qui l'a faite (empreinte) : jamais rejouée sous un
 *   autre compte, rejouée quand ce compte revient. Les écritures d'avant cette version (sans
 *   compte) sont reprises par le premier compte connecté après la mise à jour.
 * Le nombre d'éléments en file (du compte connecté) alimente le badge de synchro.
 */
import { idbAdd, idbAll, idbDelete, idbSetKeyPath as idbSet } from "./local-db";
import { setQueueLength } from "../sync-status";

export interface QueuedOp {
  /** Clé auto-incrémentée de la file. */
  id?: number;
  table: string;
  createdAt?: number;
  patch: Record<string, unknown>;
  /** Identifiant de l'enregistrement distant (front/ : champ `id` de l'op). */
  rid: string | number;
  /** Empreinte du compte qui a fait l'écriture (absente avant le 13/12/2026). */
  compte?: string;
}

export interface QueueStore {
  all(): Promise<QueuedOp[]>;
  add(op: QueuedOp): Promise<unknown>;
  delete(id: number): Promise<void>;
  /** Réécrit un élément (reprise d'une écriture sans compte). */
  put?(op: QueuedOp): Promise<unknown>;
}

export type Updater = (id: string | number, patch: Record<string, unknown>) => Promise<unknown>;

export const idbQueueStore: QueueStore = {
  all: () => idbAll<QueuedOp>("queue"),
  add: (op) => idbAdd("queue", op),
  delete: (id) => idbDelete("queue", id),
  put: (op) => idbSet("queue", op.id!, op),
};

/** Erreur réseau (front/ isNetworkError) : TypeError ou message réseau. */
export function isNetworkError(err: unknown): boolean {
  if (err instanceof TypeError) return true;
  const msg = err && typeof err === "object" && "message" in err ? String((err as { message: unknown }).message) : "";
  // « Load failed » : message de WebKit (Safari, iPhone) pour une requête coupée.
  return /network|fetch|failed to fetch|load failed/i.test(msg);
}

export interface Outbox {
  patchRemote(table: string, id: string | number, patch: Record<string, unknown>): Promise<"sent" | "queued">;
  flush(): Promise<number>;
  length(): Promise<number>;
  start(): () => void;
}

export function createOutbox({
  updaters,
  store = idbQueueStore,
  isOnline = () => (typeof navigator === "undefined" ? true : navigator.onLine),
  flushDelayMs = 1500,
  intervalMs = 30_000,
  compte = () => "",
  onRefus = () => {},
}: {
  updaters: () => Promise<Record<string, Updater>>;
  store?: QueueStore;
  isOnline?: () => boolean;
  flushDelayMs?: number;
  intervalMs?: number;
  /** Empreinte du compte connecté ; null : personne, rien n'est rejoué. */
  compte?: () => string | null;
  /** Écriture refusée par le serveur (retirée de la file). */
  onRefus?: (op: QueuedOp, err: unknown) => void;
}): Outbox {
  let flushTimer: ReturnType<typeof setTimeout> | null = null;

  const aMoi = (op: QueuedOp, c: string | null) => c != null && (op.compte == null || op.compte === c);
  const refresh = async () => {
    const c = compte();
    const n = (await store.all().catch(() => [] as QueuedOp[])).filter((op) => aMoi(op, c)).length;
    setQueueLength(n);
    return n;
  };

  const apply = async (op: QueuedOp) => {
    const fn = (await updaters())[op.table];
    if (!fn) throw new Error("Opération de file inconnue : " + op.table);
    return fn(op.rid, op.patch);
  };

  const flush = async () => {
    const c = compte();
    if (!isOnline() || c == null) return refresh();
    const items = (await store.all().catch(() => [] as QueuedOp[])).filter((op) => aMoi(op, c));
    for (const item of items) {
      if (item.compte == null && store.put) await store.put({ ...item, compte: c }).catch(() => undefined);
      try {
        await apply(item);
        if (item.id != null) await store.delete(item.id);
      } catch (err) {
        if (isNetworkError(err)) break; // panne réseau : on reprendra dans l'ordre
        // Refus du serveur : retiré, signalé, la suite part (plus jamais de file bloquée).
        if (item.id != null) await store.delete(item.id).catch(() => undefined);
        onRefus(item, err);
      }
    }
    return refresh();
  };

  const scheduleFlush = () => {
    if (flushTimer) return;
    flushTimer = setTimeout(() => {
      flushTimer = null;
      void flush();
    }, flushDelayMs);
  };

  return {
    async patchRemote(table, id, patch) {
      try {
        await apply({ table, rid: id, patch });
        return "sent";
      } catch (err) {
        if (!isNetworkError(err)) throw err;
        await store.add({ table, rid: id, patch, createdAt: Date.now(), compte: compte() ?? undefined });
        await refresh();
        scheduleFlush();
        return "queued"; // hors ligne : pas une erreur pour l'appelant
      }
    },
    flush,
    length: refresh,
    start() {
      const onOnline = () => void flush();
      window.addEventListener("online", onOnline);
      const timer = setInterval(() => void flush(), intervalMs);
      void refresh();
      return () => {
        window.removeEventListener("online", onOnline);
        clearInterval(timer);
      };
    },
  };
}
