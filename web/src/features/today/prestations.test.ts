// @vitest-environment node
import { describe, expect, it } from "vitest";
import { defaultMateriel, prestationsSansQuantite, quantiteAuChoix, resumePrestations, UNITES_PRESTATION } from "./prestations";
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
  it("quantité 1 au choix d'une prestation, jamais sur une saisie, effacée si la prestation est retirée", () => {
    expect(quantiteAuChoix(4, null, false)).toEqual({ quantite: 1, auto: true });
    expect(quantiteAuChoix(4, 2.5, false)).toBeNull(); // saisie (ou dernière mesure) gardée
    expect(quantiteAuChoix(5, 1, true)).toBeNull(); // autre prestation : le 1 reste
    expect(quantiteAuChoix(null, 1, true)).toEqual({ quantite: null, auto: false });
    expect(quantiteAuChoix(null, 3, false)).toBeNull(); // valeur saisie jamais effacée
  });
  it("résumé de la fiche repliée : une prestation, plusieurs, aucune", () => {
    const cat = [{ id: 1, libelle: "Jour de régie avec chauffeur" }, { id: 2, libelle: "Heure supplémentaire jour" }];
    expect(resumePrestations([{ prestation_id: 1, quantite: 1, unite: "jour" }], cat)).toBe("Jour de régie avec chauffeur · 1 jour");
    expect(resumePrestations([{ prestation_id: 2, quantite: 1.5, unite: "heure" }], cat)).toBe("Heure supplémentaire jour · 1,5 heure");
    expect(resumePrestations([{ prestation_id: 1, quantite: 1, unite: "jour" }, { prestation_id: 2, quantite: 2, unite: "heure" }], cat)).toBe("2 prestations");
    expect(resumePrestations([{ prestation_id: null, quantite: null, unite: "jour" }], cat)).toBeNull();
    expect(resumePrestations([], cat)).toBeNull();
  });
  it("prestation affichée sans quantité : à compléter à 1 (jamais une valeur saisie, jamais sans prestation)", () => {
    const rows = [
      { id: 1, prestation_id: 4, quantite: null },
      { id: 2, prestation_id: 4, quantite: 3 },
      { id: 3, prestation_id: null, quantite: null },
    ];
    expect(prestationsSansQuantite(rows).map((r) => r.id)).toEqual([1]);
  });
});
