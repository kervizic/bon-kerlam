// @vitest-environment node
/* photo-queue.test.ts — file d'envoi hors ligne des photos de ligne (beta.35). */
import { describe, expect, it } from "vitest";
import {
  createPhotoQueue, memoryStore, photoPaths, thumbPathOf, canAdd, countByType,
  isPermanentError, isDuplicate, rowOf, sortPhotos, MAX_PER_TYPE,
} from "./photo-queue";

const item = (id: string, extra: Record<string, unknown> = {}) => ({
  id, lvId: 12, tourId: 34, ligneId: 56, type: "avant", takenAt: "2026-11-27T10:00:00Z",
  lat: 48.8, lng: 2.3, accuracy: 9, blob: "B", thumb: "T", ...extra,
});
const netErr = () => Object.assign(new Error("TypeError: Failed to fetch"), { code: "" });

describe("photo-queue", () => {
  it("chemins storage : lv/<lv>/ligne/<ligne>/<uuid>.jpg + miniature", () => {
    const p = photoPaths(12, 56, "0f8fad5b-d9cb-469f-a165-70867728950e");
    expect(p.path).toBe("lv/12/ligne/56/0f8fad5b-d9cb-469f-a165-70867728950e.jpg");
    expect(p.thumbPath).toBe("lv/12/ligne/56/0f8fad5b-d9cb-469f-a165-70867728950e.thumb.jpg");
    expect(thumbPathOf("a/b.jpg")).toBe("a/b.thumb.jpg");
  });

  it("plafond : 4 photos par type et par ligne", () => {
    expect(MAX_PER_TYPE).toBe(4);
    const photos = [1, 2, 3, 4].map((i) => ({ id: i, ligne_id: 56, type: "avant" }));
    expect(countByType(photos, "56", "avant")).toBe(4);
    expect(canAdd(photos, 56, "avant")).toBe(false);
    expect(canAdd(photos, 56, "apres")).toBe(true);
    expect(canAdd(photos, 57, "avant")).toBe(true);
  });

  it("rowOf : ligne SQL conforme", () => {
    const r = rowOf(item("u1"));
    expect(r).toStrictEqual({
      id: "u1", ligne_id: 56, lv_id: 12, tour_id: 34, type: "avant", taken_at: "2026-11-27T10:00:00Z",
      lat: 48.8, lng: 2.3, accuracy_m: 9, storage_path: "lv/12/ligne/56/u1.jpg",
    });
    expect(rowOf(item("u2", { lat: undefined, lng: undefined, accuracy: undefined })).lat).toBe(null);
  });

  it("classification des erreurs", () => {
    expect(isPermanentError(netErr())).toBe(false);
    expect(isPermanentError({ code: "42501" })).toBe(true);
    expect(isPermanentError({ code: "23514", message: "Maximum 4 photos" })).toBe(true);
    expect(isPermanentError({ code: "23503" })).toBe(true);
    expect(isPermanentError({ status: 403 })).toBe(true);
    expect(isPermanentError({ statusCode: "400" })).toBe(true);
    expect(isPermanentError({ status: 429 })).toBe(false);
    expect(isPermanentError({ status: 503 })).toBe(false);
    expect(isDuplicate({ code: "23505" })).toBe(true);
    expect(isDuplicate({ statusCode: "409", message: "The resource already exists" })).toBe(true);
    expect(isPermanentError({ code: "23505" })).toBe(false);
  });

  it("hors ligne : la photo reste en file, puis part au retour du réseau", async () => {
    let online = false;
    const sent: unknown[] = [];
    const store = memoryStore();
    const q = createPhotoQueue({
      store,
      upload: async (it) => { if (!online) throw netErr(); sent.push(it.id); },
    });
    await q.enqueue(item("a"));
    await q.enqueue(item("b"));
    expect((await q.list()).length).toBe(2);
    expect(sent).toStrictEqual([]);
    online = true; // retour du réseau
    const n = await q.flush();
    expect(n).toBe(2);
    expect(sent).toStrictEqual(["a", "b"]); // ordre de prise conservé
    expect((await q.list()).length).toBe(0);
  });

  it("erreur définitive : retirée de la file et signalée ; les suivantes partent", async () => {
    const dropped: unknown[] = [];
    const sent: unknown[] = [];
    const q = createPhotoQueue({
      store: memoryStore(),
      upload: async (it) => {
        if (it.id === "x") throw { code: "42501", message: "RLS" };
        sent.push(it.id);
      },
      onDrop: (it) => dropped.push(it.id),
    });
    await q.enqueue(item("x"));
    await q.enqueue(item("y"));
    expect(dropped).toStrictEqual(["x"]);
    expect(sent).toStrictEqual(["y"]);
    expect((await q.list()).length).toBe(0);
  });

  it("flush concurrents mutualisés (pas de double envoi)", async () => {
    let calls = 0;
    const store = memoryStore();
    await store.put(item("a", { queuedAt: "1" }));
    const q = createPhotoQueue({ store, upload: async () => { calls += 1; await new Promise((r) => setTimeout(r, 10)); } });
    await Promise.all([q.flush(), q.flush(), q.flush()]);
    expect(calls).toBe(1);
  });

  it("sortPhotos : Avant puis Après, chronologique", () => {
    const out = sortPhotos([
      { id: 1, type: "apres", taken_at: "2026-01-01T10:00" },
      { id: 2, type: "avant", taken_at: "2026-01-01T11:00" },
      { id: 3, type: "avant", taken_at: "2026-01-01T09:00" },
    ]);
    expect(out.map((p) => p.id)).toStrictEqual([3, 2, 1]);
  });

  it("élément ajouté pendant un envoi en cours : envoyé dans la foulée (beta.36)", async () => {
    const store = memoryStore();
    const sent: unknown[] = [];
    let release: ((value?: unknown) => void) | undefined;
    const gate = new Promise((r) => { release = r; });
    const q = createPhotoQueue({
      store,
      upload: async (it) => { if (it.id === "a") await gate; sent.push(it.id); },
    });
    const p1 = q.enqueue({ id: "a", queuedAt: "1" });
    await new Promise((r) => setTimeout(r, 5));
    const p2 = q.enqueue({ id: "b", queuedAt: "2" });
    release?.();
    await Promise.all([p1, p2]);
    expect(sent).toStrictEqual(["a", "b"]);
    expect((await q.list()).length).toBe(0);
  });
});
