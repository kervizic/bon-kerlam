import { describe, expect, it } from "vitest";
import { schedulePdfCacheRefresh } from "./lv-pdf";

describe("PDF hors ligne régénéré (front/ schedulePdfCacheRefresh)", () => {
  const lv = { id: 7, statut: "en_cours", chauffeur_id: 3 } as const;
  it("lettre non signée du chauffeur, en ligne : régénération programmée", () => {
    expect(schedulePdfCacheRefresh(lv, 3, true)).toBe(true);
  });
  it("hors ligne, lettre signée ou d'un autre chauffeur : rien", () => {
    expect(schedulePdfCacheRefresh(lv, 3, false)).toBe(false);
    expect(schedulePdfCacheRefresh({ ...lv, statut: "signee" }, 3, true)).toBe(false);
    expect(schedulePdfCacheRefresh(lv, 4, true)).toBe(false);
  });
});
