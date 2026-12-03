/**
 * File d'écritures hors ligne (port de front/assets/app.js enqueueWrite /
 * flushQueue / patchRemote) : une écriture qui échoue pour cause RÉSEAU est
 * mise en file (IndexedDB « queue ») et rejouée dans l'ordre (FIFO, on ne saute
 * jamais un élément en échec) au retour du réseau et toutes les 30 s. Le
 * nombre d'éléments en file alimente le badge de synchro et bloque la mise à
 * jour automatique de l'appli (sync-status).
 */
import { idbAdd, idbAll, idbDelete } from "./local-db";
import { setQueueLength } from "../sync-status";

export interface QueuedOp {
  /** Clé auto-incrémentée de la file. */
  id?: number;
  table: string;
  createdAt?: number;
  patch: Record<string, unknown>;
  /** Identifiant de l'enregistrement distant (front/ : champ `id` de l'op). */
  rid: string | number;
}

export interface QueueStore {
  all(): Promise<QueuedOp[]>;
  add(op: QueuedOp): Promise<unknown>;
  delete(id: number): Promise<void>;
}

export type Updater = (id: string | number, patch: Record<string, unknown>) => Promise<unknown>;

export const idbQueueStore: QueueStore = {
  all: () => idbAll<QueuedOp>("queue"),
  add: (op) => idbAdd("queue", op),
  delete: (id) => idbDelete("queue", id),
};

/** Erreur réseau (front/ isNetworkError) : TypeError ou message réseau. */
export function isNetworkError(err: unknown): boolean {
  if (err instanceof TypeError) return true;
  const msg = err && typeof err === "object" && "message" in err ? String((err as { message: unknown }).message) : "";
  return /network|fetch|failed to fetch/i.test(msg);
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
}: {
  updaters: () => Promise<Record<string, Updater>>;
  store?: QueueStore;
  isOnline?: () => boolean;
  flushDelayMs?: number;
  intervalMs?: number;
}): Outbox {
  let flushTimer: ReturnType<typeof setTimeout> | null = null;

  const refresh = async () => {
    const n = (await store.all().catch(() => [] as QueuedOp[])).length;
    setQueueLength(n);
    return n;
  };

  const apply = async (op: QueuedOp) => {
    const fn = (await updaters())[op.table];
    if (!fn) throw new Error("Opération de file inconnue : " + op.table);
    return fn(op.rid, op.patch);
  };

  const flush = async () => {
    if (!isOnline()) return refresh();
    const items = await store.all().catch(() => [] as QueuedOp[]);
    for (const item of items) {
      try {
        await apply(item);
        if (item.id != null) await store.delete(item.id);
      } catch {
        break; // ordre FIFO : on ne saute pas un élément en échec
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
        await store.add({ table, rid: id, patch, createdAt: Date.now() });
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
