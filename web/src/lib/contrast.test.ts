import { describe, expect, it } from "vitest";
import { contrastRatio } from "./contrast";

describe("contrastRatio", () => {
  it("noir sur blanc = 21:1", () => {
    expect(contrastRatio("#000", "#ffffff")).toBeCloseTo(21, 5);
  });
  it("symétrique", () => {
    expect(contrastRatio("#fd8008", "#2b2b2b")).toBeCloseTo(contrastRatio("#2b2b2b", "#fd8008"), 10);
  });
  it("blanc sur l'orange de marque échoue AA (raison de la règle anthracite)", () => {
    expect(contrastRatio("#ffffff", "#fd8008")).toBeLessThan(4.5);
  });
});

describe("« Ajouter un tour » en texte orange sur le fond de page (Manu 08/12/2026)", () => {
  it("--brand-outline ≥ 4,5:1 sur --background, clair et sombre", () => {
    expect(contrastRatio("#a25001", "#f4f4f2")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio("#fd8008", "#1b1b1a")).toBeGreaterThanOrEqual(4.5);
  });
});
