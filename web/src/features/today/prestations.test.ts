// @vitest-environment node
import { describe, expect, it } from "vitest";
import { defaultMateriel, UNITES_PRESTATION } from "./prestations";
import { frQty, parseFrFloat } from "./tours";

describe("prestations (front/)", () => {
  it("matériel déduit du camion de la lettre", () => {
    const camions = [{ id: 1, materiel_id: 7 }, { id: 2, materiel_id: null }];
    expect(defaultMateriel(1, camions)).toBe(7);
    expect(defaultMateriel(2, camions)).toBeNull();
    expect(defaultMateriel(null, camions)).toBeNull();
  });
  it("unités jour / heure / unité ; quantités à virgule", () => {
    expect(UNITES_PRESTATION.map((u) => u.value)).toEqual(["jour", "heure", "unite"]);
    expect(frQty(3.5)).toBe("3,5");
    expect(parseFrFloat("3,5")).toBe(3.5);
    expect(parseFrFloat(" ")).toBeNull();
    expect(parseFrFloat("abc")).toBeNull();
  });
});
