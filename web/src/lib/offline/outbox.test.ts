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

describe("file : refus et compte (bon sur le téléphone, 13/12/2026)", () => {
  it("écriture refusée par le serveur : retirée, signalée, la suite part (plus jamais bloquée)", async () => {
    const store = memoryStore();
    await store.add({ table: "clients", rid: 1, patch: {}, compte: "a" });
    await store.add({ table: "clients", rid: 2, patch: {}, compte: "a" });
    await store.add({ table: "clients", rid: 3, patch: {}, compte: "a" });
    const vus: number[] = [];
    const refus: number[] = [];
    const ob = createOutbox({
      store,
      compte: () => "a",
      onRefus: (op) => refus.push(Number(op.rid)),
      updaters: async () => ({
        clients: async (id) => {
          if (id === 2) throw Object.assign(new Error("permission denied"), { code: "42501" });
          vus.push(Number(id));
        },
      }),
    });
    expect(await ob.flush()).toBe(0);
    expect(vus).toEqual([1, 3]);
    expect(refus).toEqual([2]);
  });

  it("jamais rejouée sous un autre compte ; reprise quand le compte revient ; ancienne écriture sans compte reprise par le compte connecté", async () => {
    const store = memoryStore();
    await store.add({ table: "clients", rid: 1, patch: {}, compte: "a" });
    await store.add({ table: "clients", rid: 2, patch: {} });
    let courant: string | null = "b";
    const vus: number[] = [];
    const ob = createOutbox({ store, compte: () => courant, updaters: async () => ({ clients: async (id) => void vus.push(Number(id)) }) });
    await ob.flush();
    expect(vus).toEqual([2]); // sans compte : reprise par le compte connecté ; celle de « a » attend
    courant = null;
    await ob.flush();
    expect(vus).toEqual([2]);
    courant = "a";
    await ob.flush();
    expect(vus).toEqual([2, 1]);
  });
});

describe("isNetworkError : coupures des différents navigateurs", () => {
  it("Chrome, Safari (iPhone), Firefox ; pas un refus du serveur", () => {
    expect(isNetworkError({ message: "TypeError: Failed to fetch" })).toBe(true);
    expect(isNetworkError({ message: "TypeError: Load failed" })).toBe(true);
    expect(isNetworkError({ message: "NetworkError when attempting to fetch resource." })).toBe(true);
    expect(isNetworkError({ message: "Lettre signée : modification impossible", code: "42501" })).toBe(false);
  });
});
