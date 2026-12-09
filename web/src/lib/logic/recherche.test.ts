import { describe, expect, it } from "vitest";
import { correspond, morceaux } from "./recherche";

const BON = "LAMAURY Guillaume Franciliane KER-03042 08/12/2026 2026-12-08 Régie Franciliane Claire Fontaine GH-204-TY";

describe("recherche par morceaux", () => {
  it("« guil franc » et « franc guil » trouvent le bon de Guillaume pour Franciliane", () => {
    expect(correspond(BON, "guil franc")).toBe(true);
    expect(correspond(BON, "franc guil")).toBe(true);
  });
  it("au milieu d'un mot, sans majuscules ni accents", () => {
    expect(correspond(BON, "LLAUME ANCIL")).toBe(true);
    expect(correspond(BON, "regie")).toBe(true);
    expect(correspond(BON, "03042 204")).toBe(true);
  });
  it("chaque morceau doit se retrouver", () => {
    expect(correspond(BON, "guil veolia")).toBe(false);
  });
  it("saisie vide : tout correspond ; espaces multiples ignorés", () => {
    expect(correspond(BON, "   ")).toBe(true);
    expect(morceaux("  guil   franc ")).toEqual(["guil", "franc"]);
  });
});
