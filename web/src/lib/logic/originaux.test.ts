import { describe, expect, it } from "vitest";
import { createPhotoQueue, memoryStore } from "./photo-queue";
import { DELAI_ORIGINAL_MS, envoyerOriginal, estErreurReseau, ORIGINAL_MAX, ORIGINAL_QUALITE, originalAuPlusTard, prendreOriginaux } from "./originaux";

const blob = new Blob(["x"], { type: "image/jpeg" });
const echec = (e: unknown) => () => Promise.reject(e);

describe("photo d'origine : réglages retenus", () => {
  it("3000 px au plus, JPEG 85", () => {
    expect(ORIGINAL_MAX).toBe(3000);
    expect(ORIGINAL_QUALITE).toBe(0.85);
  });
});

describe("estErreurReseau : seul le réseau absent fait attendre l'original", () => {
  it.each([
    [new TypeError("Failed to fetch"), true],
    [Object.assign(new Error("TypeError: Failed to fetch"), { code: "" }), true],
    [{ name: "StorageUnknownError", message: "Load failed" }, true],
    [{ message: "NetworkError when attempting to fetch resource." }, true],
    [{ message: "new row violates row-level security policy", statusCode: "403" }, false],
    [{ message: "The resource already exists", status: 400, statusCode: "409" }, false],
    [{ message: "Internal Server Error", status: 500 }, false],
    [{ message: "Payload too large", statusCode: "413" }, false],
    [null, false],
  ])("%o -> %s", (err, attendu) => expect(estErreurReseau(err)).toBe(attendu));
});

describe("envoyerOriginal : un échec ne bloque jamais", () => {
  it("dépôt réussi", async () => {
    await expect(envoyerOriginal(() => Promise.resolve(), "u/1/d/f.jpg", blob)).resolves.toBe("depose");
  });
  it("409 (déjà déposé) compte comme un succès", async () => {
    await expect(envoyerOriginal(echec({ message: "The resource already exists", status: 400, statusCode: "409" }), "p", blob)).resolves.toBe("doublon");
  });
  it.each([
    [{ message: "new row violates row-level security policy", statusCode: "403" }],
    [{ message: "Internal Server Error", status: 500 }],
    [new Error("inattendu")],
  ])("refus ou panne serveur (%o) : abandon silencieux", async (e) => {
    await expect(envoyerOriginal(echec(e), "p", blob)).resolves.toBe("abandonne");
  });
  it("réseau absent : l'erreur remonte (la file attendra le retour du réseau)", async () => {
    await expect(envoyerOriginal(echec(new TypeError("Failed to fetch")), "p", blob)).rejects.toThrow();
  });
});

describe("prendreOriginaux : seulement ceux des fichiers envoyés, retirés de la réserve", () => {
  it("garde le verso tant que le recto n'est pas là", () => {
    const reserve: Record<string, Blob> = { "u/1/d/r.jpg": blob, "u/1/d/v.jpg": blob };
    const pris = prendreOriginaux(reserve, { "u/1/d/r.jpg": blob, "u/1/d/r.thumb.jpg": blob });
    expect(Object.keys(pris)).toEqual(["u/1/d/r.jpg"]);
    expect(Object.keys(reserve)).toEqual(["u/1/d/v.jpg"]);
    expect(prendreOriginaux(reserve, { "u/1/d/autre.pdf": blob })).toEqual({});
  });
});

describe("file hors réseau : l'original suit sa face et ne bloque pas la suite", () => {
  type Op = { id: string; queuedAt: string; kind: string; ok?: boolean };
  it("original refusé par le serveur : abandonné sans alerte, le document suivant part quand même", async () => {
    const envoyes: string[] = [];
    const abandons: string[] = [];
    const q = createPhotoQueue<Op>({
      store: memoryStore<Op>(),
      upload: async (op) => {
        if (op.kind === "original") {
          await envoyerOriginal(echec({ message: "new row violates row-level security policy", statusCode: "403" }), op.id, blob);
          return;
        }
        envoyes.push(op.id);
      },
      onDrop: (op) => abandons.push(op.id),
    });
    await q.enqueue({ id: "face", queuedAt: "2026-12-11T08:00:00.000Z", kind: "upsert" });
    await q.enqueue({ id: "original", queuedAt: "2026-12-11T08:00:00.001Z", kind: "original" });
    await q.enqueue({ id: "suivant", queuedAt: "2026-12-11T08:00:01.000Z", kind: "upsert" });
    expect(envoyes).toEqual(["face", "suivant"]);
    expect(abandons).toEqual([]);
    expect(await q.list()).toEqual([]);
  });
});

describe("originalAuPlusTard : la face cadrée n'attend jamais plus que le délai", () => {
  it("prêt à temps : l'original ; trop lent ou en échec : null", async () => {
    await expect(originalAuPlusTard(Promise.resolve(blob), 50)).resolves.toBe(blob);
    await expect(originalAuPlusTard(new Promise<Blob>((r) => setTimeout(() => r(blob), 200)), 20)).resolves.toBeNull();
    await expect(originalAuPlusTard(Promise.reject(new Error("illisible")), 50)).resolves.toBeNull();
    expect(DELAI_ORIGINAL_MS).toBe(3000);
  });
});
