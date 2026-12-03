// @vitest-environment node
import { describe, expect, it } from "vitest";
import type { PdfCacheEntry } from "./pdf-cache";
import { PdfCache, formatGeneratedAt, pdfCacheKey, shouldCachePdf } from "./pdf-cache";

function memoryBackend() {
  const m = new Map<unknown, unknown>();
  return {
    _m: m,
    async get(k: string) { return m.get(k) as PdfCacheEntry<string> | undefined; },
    async put(k: string, v: PdfCacheEntry<string>) { m.set(k, v); },
    async delete(k: unknown) { m.delete(k); },
    async keys() { return [...m.keys()] as string[]; },
  };
}

describe("pdf-cache", () => {
  it("pdfCacheKey préfixe stable", () => {
    expect(pdfCacheKey(42)).toBe("lv-pdf-42");
  });

  it("shouldCachePdf : lettre non signée du chauffeur connecté", () => {
    expect(shouldCachePdf({ id: 1, statut: "en_cours", chauffeur_id: 7 }, 7)).toBe(true);
    expect(shouldCachePdf({ id: 1, statut: "a_signer", chauffeur_id: 7 }, 7)).toBe(true);
  });

  it("shouldCachePdf : lettre signée exclue", () => {
    expect(shouldCachePdf({ id: 1, statut: "signee", chauffeur_id: 7 }, 7)).toBe(false);
  });

  it("shouldCachePdf : autre chauffeur exclu", () => {
    expect(shouldCachePdf({ id: 1, statut: "en_cours", chauffeur_id: 9 }, 7)).toBe(false);
  });

  it("shouldCachePdf : garde-fous (lv nulle, sans chauffeur)", () => {
    expect(shouldCachePdf(null, 7)).toBe(false);
    expect(shouldCachePdf({ id: 1, statut: "en_cours", chauffeur_id: 7 }, null)).toBe(false);
    expect(shouldCachePdf({ statut: "en_cours", chauffeur_id: 7 }, 7)).toBe(false);
  });

  it("formatGeneratedAt : « généré le JJ/MM à HH:MM »", () => {
    const ts = new Date(2026, 10, 11, 9, 5).getTime(); // 11/11 09:05 (mois 0-indexé)
    expect(formatGeneratedAt(ts)).toBe("généré le 11/11 à 09:05");
  });

  it("PdfCache put/get", async () => {
    const cache = new PdfCache(memoryBackend());
    await cache.put(3, "BLOB", 123);
    const v = await cache.get(3);
    expect(v?.blob).toBe("BLOB");
    expect(v?.generatedAt).toBe(123);
    expect(v?.lvId).toBe(3);
    expect(await cache.get(99)).toBe(null);
  });

  it("PdfCache purge n'efface que les entrées PDF", async () => {
    const backend = memoryBackend();
    backend._m.set("autre-cle", "garde-moi");
    const cache = new PdfCache(backend);
    await cache.put(1, "A", 1);
    await cache.put(2, "B", 2);
    await cache.purge();
    expect(await cache.get(1)).toBe(null);
    expect(await cache.get(2)).toBe(null);
    expect(backend._m.get("autre-cle")).toBe("garde-moi");
  });
});
