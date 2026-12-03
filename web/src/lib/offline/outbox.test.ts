import { describe, expect, it, vi } from "vitest";
import { getSyncSnapshot, resetSyncStatus } from "../sync-status";
import { createOutbox, isNetworkError, type QueuedOp, type QueueStore } from "./outbox";

function memoryStore(): QueueStore & { items: QueuedOp[] } {
  let seq = 0;
  const items: QueuedOp[] = [];
  return {
    items,
    all: async () => [...items],
    add: async (op) => items.push({ ...op, id: ++seq }),
    delete: async (id) => {
      const i = items.findIndex((x) => x.id === id);
      if (i >= 0) items.splice(i, 1);
    },
  };
}

describe("file d'écritures hors ligne (port de front/)", () => {
  it("erreur réseau -> mise en file (pas d'erreur), autre erreur -> remontée", async () => {
    resetSyncStatus(true);
    const store = memoryStore();
    const update = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    const ob = createOutbox({ updaters: async () => ({ tours: update }), store, flushDelayMs: 1e9 });
    await expect(ob.patchRemote("tours", 5, { km: 12 })).resolves.toBe("queued");
    expect(store.items).toHaveLength(1);
    expect(getSyncSnapshot().queueLength).toBe(1);
    const bad = createOutbox({
      updaters: async () => ({ tours: async () => Promise.reject(new Error("violates check constraint")) }),
      store: memoryStore(),
    });
    await expect(bad.patchRemote("tours", 5, {})).rejects.toThrow("check constraint");
  });

  it("rejeu FIFO : s'arrête au premier échec, ne saute rien", async () => {
    const store = memoryStore();
    await store.add({ table: "tours", rid: 1, patch: { a: 1 } });
    await store.add({ table: "tours", rid: 2, patch: { a: 2 } });
    await store.add({ table: "tours", rid: 3, patch: { a: 3 } });
    const seen: number[] = [];
    const ob = createOutbox({
      store,
      updaters: async () => ({
        tours: async (id) => {
          if (id === 2) throw new TypeError("network");
          seen.push(Number(id));
        },
      }),
    });
    expect(await ob.flush()).toBe(2);
    expect(seen).toEqual([1]);
    expect(store.items.map((x) => x.rid)).toEqual([2, 3]);
  });

  it("hors ligne : pas de rejeu", async () => {
    const store = memoryStore();
    await store.add({ table: "tours", rid: 1, patch: {} });
    const fn = vi.fn();
    const ob = createOutbox({ store, isOnline: () => false, updaters: async () => ({ tours: fn }) });
    expect(await ob.flush()).toBe(1);
    expect(fn).not.toHaveBeenCalled();
  });

  it("isNetworkError", () => {
    expect(isNetworkError(new TypeError("x"))).toBe(true);
    expect(isNetworkError(new Error("Failed to fetch"))).toBe(true);
    expect(isNetworkError(new Error("duplicate key"))).toBe(false);
  });
});
