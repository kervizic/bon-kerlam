// @vitest-environment node
// Tests « Mes documents » (beta.36) : expiration, chemins, cache hors ligne,
// file d'envoi (réutilise photo-queue.js), purge à la déconnexion.
import { describe, expect, it } from "vitest";
import {
  expiryStatus, daysUntil, docTitle, filePath, thumbOf, isPdfPath, rowOf, sortDocs,
  wantedFiles, syncCache, mergeDocs, purgeLocal, formatDateFr,
} from "./doc-store";
import type { DocCacheEntry, DocOp } from "./doc-store";
import type { PackedBlob } from "./photo-queue";
import { createPhotoQueue, memoryStore, packBlobs, unpackBlobs } from "./photo-queue";

const TODAY = new Date(2026, 10, 27); // 27/11/2026
const D = "11111111-2222-4333-8444-555555555555";
const F = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";

describe("doc-store", () => {
  it("statut d'expiration : rouge si expiré, orange si < 60 j, rien sinon", () => {
    expect(expiryStatus(null, TODAY)).toBe(null);
    expect(expiryStatus("2026-11-26", TODAY)).toBe("expired");
    expect(expiryStatus("2026-11-27", TODAY)).toBe("soon"); // expire aujourd'hui
    expect(expiryStatus("2027-01-25", TODAY)).toBe("soon"); // 59 j
    expect(expiryStatus("2027-01-26", TODAY)).toBe("ok"); // 60 j
    expect(daysUntil("2026-12-07", TODAY)).toBe(10);
    expect(formatDateFr("2027-01-31")).toBe("31/01/2027");
  });

  it("titres, chemins et ligne SQL", () => {
    // Manu 09/12/2026 : le type seul, plus de libellé (sauf le nom facultatif de « Autre »).
    expect(docTitle({ type: "caces", libelle: "R482 cat. A" })).toBe("CACES");
    expect(docTitle({ type: "autre" })).toBe("Autre");
    expect(docTitle({ type: "autre", libelle: "ADR" })).toBe("ADR");
    expect(docTitle({ type: "permis" })).toBe("Permis de conduire");
    const p = filePath(12, D, F, "jpg");
    expect(p).toBe(`u/12/${D}/${F}.jpg`);
    expect(thumbOf(p)).toBe(`u/12/${D}/${F}.thumb.jpg`);
    expect(thumbOf(filePath(12, D, F, "pdf"))).toBe(`u/12/${D}/${F}.thumb.jpg`); // vignette PDF (09/12/2026)
    expect(thumbOf(`u/12/${D}/${F}.thumb.jpg`)).toBe(null);
    expect(isPdfPath(filePath(12, D, F, "pdf"))).toBeTruthy();
    // Ni numéro ni libellé envoyés (valeurs gardées en base) ; « Autre » : son nom.
    expect(rowOf({ id: D, type: "permis", recto_path: p, libelle: "SPÉCIMEN", numero: "12", extra: 1 })).toStrictEqual({
      id: D, type: "permis", expiration: null, recto_path: p, verso_path: null,
    });
    expect(rowOf({ id: D, type: "autre", recto_path: p, libelle: "ADR", numero: "12" })).toStrictEqual({
      id: D, type: "autre", libelle: "ADR", expiration: null, recto_path: p, verso_path: null,
    });
    // PDF : sa vignette (1re page) est aussi gardée hors ligne (09/12/2026).
    expect(wantedFiles({ recto_path: p, verso_path: filePath(12, D, F, "pdf") })).toStrictEqual([p, thumbOf(p), filePath(12, D, F, "pdf"), thumbOf(filePath(12, D, F, "pdf"))]);
    const s = sortDocs([{ type: "autre", libelle: "Z" }, { type: "caces", libelle: "R489" }, { type: "permis" }]);
    expect(s.map((d) => d.type)).toStrictEqual(["permis", "caces", "autre"]);
  });

  it("cache hors ligne : télécharge les manquants, réutilise l'existant, retire les disparus", async () => {
    const cache = memoryStore<DocCacheEntry<string>>();
    const fetched: string[] = [];
    const fetchFiles = async (paths: string[]) => {
      fetched.push(...paths);
      return Object.fromEntries(paths.map((p) => [p, `blob:${p}`]));
    };
    const r1 = { id: "d1", type: "permis", recto_path: "u/1/d1/a.jpg", verso_path: "u/1/d1/b.pdf" };
    const r2 = { id: "d2", type: "caces", recto_path: "u/1/d2/c.jpg" };
    await syncCache({ cache, rows: [r1, r2], owner: "a@k.fr", fetchFiles });
    expect(fetched.length).toBe(6); // + vignette du PDF (09/12/2026)
    // 2e passage : rien à télécharger ; d2 a disparu côté serveur, d1 a un nouveau recto.
    fetched.length = 0;
    const r1b = { ...r1, recto_path: "u/1/d1/z.jpg" };
    await syncCache({ cache, rows: [r1b], owner: "a@k.fr", fetchFiles });
    expect(fetched.sort()).toStrictEqual(["u/1/d1/z.jpg", "u/1/d1/z.thumb.jpg"]);
    const all = await cache.getAll();
    expect(all.map((c) => c.id)).toStrictEqual(["d1"]);
    expect(Object.keys(all[0].files).sort()).toStrictEqual(["u/1/d1/b.pdf", "u/1/d1/b.thumb.jpg", "u/1/d1/z.jpg", "u/1/d1/z.thumb.jpg"]);
    // Autre propriétaire (changement de compte) : le cache précédent est vidé.
    await syncCache({ cache, rows: [], owner: "b@k.fr", fetchFiles });
    expect((await cache.getAll()).length).toBe(0);
  });

  it("affichage hors ligne : cache + ajouts / modifications / suppressions en file", () => {
    const cached: DocCacheEntry<string>[] = [
      { id: "d1", owner: "a", row: { id: "d1", type: "permis", recto_path: "r1" }, files: { r1: "B1" } },
      { id: "d2", owner: "a", row: { id: "d2", type: "caces", libelle: "R482", recto_path: "r2" }, files: {} },
      { id: "x", owner: "autre", row: { id: "x", type: "permis", recto_path: "rx" }, files: {} },
    ];
    const ops: DocOp<string>[] = [
      { id: "o2", kind: "upsert", docId: "d1", owner: "a", queuedAt: "2", row: { id: "d1", type: "permis", recto_path: "r1", expiration: "2027-01-01" } },
      { id: "o1", kind: "upsert", docId: "d3", owner: "a", queuedAt: "1", row: { id: "d3", type: "fco_fimo", recto_path: "r3" }, files: { r3: "B3" } },
      { id: "o3", kind: "delete", docId: "d2", owner: "a", queuedAt: "3" },
    ];
    const list = mergeDocs(cached, ops, "a");
    expect(list.map((d) => d.id)).toStrictEqual(["d1", "d3"]);
    expect(list[0].expiration).toBe("2027-01-01");
    expect(list[0].files.r1).toBe("B1");
    expect(list[0].pending && list[1].pending).toBeTruthy();
    expect(list[1].files.r3).toBe("B3");
  });

  it("file d'envoi : en attente hors ligne, envoyée au retour du réseau, dans l'ordre", async () => {
    const store = memoryStore();
    let online = false;
    const sent: unknown[] = [];
    const q = createPhotoQueue({
      store,
      upload: async (op) => {
        if (!online) throw Object.assign(new Error("Failed to fetch"), { code: "" });
        sent.push(op.id);
      },
    });
    await q.enqueue({ id: "o1", kind: "upsert", docId: "d1", queuedAt: "1" });
    await q.enqueue({ id: "o2", kind: "delete", docId: "d1", queuedAt: "2" });
    expect((await q.list()).length, "conservées hors ligne").toBe(2);
    online = true;
    await q.flush();
    expect(sent).toStrictEqual(["o1", "o2"]);
    expect((await q.list()).length).toBe(0);
  });

  it("purge à la déconnexion : cache ET file vidés après une dernière tentative d'envoi", async () => {
    const cache = memoryStore();
    const queueStore = memoryStore();
    await cache.put({ id: "d1", owner: "a", row: {}, files: { p: "B" } });
    await queueStore.put({ id: "o1", kind: "upsert" });
    let flushed = false;
    await purgeLocal({ cache, queueStore, flush: async () => { flushed = true; } });
    expect(flushed).toBeTruthy();
    expect((await cache.getAll()).length).toBe(0);
    expect((await queueStore.getAll()).length).toBe(0);
    // Flush qui ne répond jamais (réseau pendant) : la purge a lieu quand même.
    await queueStore.put({ id: "o2" });
    await purgeLocal({ cache, queueStore, flush: () => new Promise(() => {}), timeoutMs: 20 });
    expect((await queueStore.getAll()).length).toBe(0);
  });

  it("sérialisation IndexedDB : Blobs (JPEG + PDF) imbriqués, compat beta.35", async () => {
    const pdf = new Blob([new Uint8Array([37, 80, 68, 70])], { type: "application/pdf" });
    const jpg = new Blob([new Uint8Array([255, 216])], { type: "image/jpeg" });
    const packed = await packBlobs({ id: "o1", files: { a: pdf, b: jpg }, n: 3 });
    expect((packed.files as Record<string, PackedBlob>).a.__blob instanceof ArrayBuffer).toBeTruthy();
    const back = unpackBlobs(packed);
    expect((back.files as Record<string, Blob>).a.type).toBe("application/pdf");
    expect((back.files as Record<string, Blob>).b.type).toBe("image/jpeg");
    expect(back.n).toBe(3);
    const legacy = unpackBlobs({ id: "p", blob: new Uint8Array([1]).buffer });
    expect((legacy.blob as Blob).type).toBe("image/jpeg");
  });
});

describe("AIPR (Manu 08/12/2026)", () => {
  it("type proposé, titre, aide et rang après le CACES", async () => {
    const { DOC_TYPES, TYPE_HINTS, docTitle, sortDocs } = await import("./doc-store");
    expect(DOC_TYPES.map((t) => t.value)).toContain("aipr");
    expect(docTitle({ type: "aipr" })).toBe("AIPR");
    expect(TYPE_HINTS.aipr).toMatch(/5 ans/);
    expect(sortDocs([{ type: "autre", libelle: "Z" }, { type: "aipr" }, { type: "caces" }]).map((d) => d.type)).toStrictEqual(["caces", "aipr", "autre"]);
  });
});


describe("docShortTitle (liste Documents, 09/12/2026)", () => {
  it("type court seul ; nom facultatif seulement pour « Autre »", async () => {
    const { docShortTitle } = await import("./doc-store");
    expect(docShortTitle({ type: "permis" })).toBe("Permis de conduire");
    expect(docShortTitle({ type: "fco_fimo" })).toBe("Carte CQC (FCO/FIMO)");
    expect(docShortTitle({ type: "caces", libelle: "R482 cat. A" })).toBe("CACES");
    expect(docShortTitle({ type: "permis", libelle: "SPÉCIMEN permis" })).toBe("Permis de conduire");
    expect(docShortTitle({ type: "autre", libelle: "Visite médicale" })).toBe("Visite médicale");
    expect(docShortTitle({ type: "autre" })).toBe("Autre");
  });
});

describe("photo d'origine (0055) : jamais affichée ni gardée dans le cache", () => {
  it("une opération « original » en file ne crée ni document ni fichier visible", () => {
    const b = new Blob(["o"]);
    const cached = [{ id: "d1", owner: "a", row: { id: "d1", type: "permis", recto_path: "u/1/d1/r.jpg", verso_path: null, expiration: null }, files: {} }];
    const ops: DocOp<Blob>[] = [
      { id: "o1", kind: "original", docId: "d1", owner: "a", queuedAt: "2", files: { "u/1/d1/r.jpg": b } },
      { id: "o2", kind: "original", docId: "d2", owner: "a", queuedAt: "3", files: { "u/1/d2/r.jpg": b } },
    ];
    const list = mergeDocs(cached, ops, "a");
    expect(list.map((d) => d.id)).toEqual(["d1"]);
    expect(list[0]!.pending).toBe(false);
    expect(Object.keys(list[0]!.files)).toEqual([]);
  });
});
