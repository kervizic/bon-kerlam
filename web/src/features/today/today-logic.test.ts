// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  adresseLabel,
  clientDisplayName,
  clientSearchText,
  collectCreneaux,
  creneauxForDisplay,
  defaultAdresseId,
  defaultCreneaux,
  hhmm,
  normalizeText,
  projetLabel,
  sortProjets,
} from "./today-logic";

describe("Aujourd'hui : règles d'en-tête (front/)", () => {
  it("créneaux : HH:MM, retenus dès une heure, astreinte acceptée, ligne vide à l'affichage", () => {
    expect(hhmm("08:00:00")).toBe("08:00");
    expect(collectCreneaux([{ debut: "", fin: "" }, { debut: "22:00", fin: "06:00" }, { debut: "", fin: "12:00" }])).toEqual([
      { debut: "22:00", fin: "06:00" },
      { debut: "", fin: "12:00" },
    ]);
    expect(creneauxForDisplay(null)).toEqual([{ debut: "", fin: "" }]);
    expect(defaultCreneaux(null)).toEqual([{ debut: "07:00", fin: "16:00" }]);
    expect(defaultCreneaux([{ debut: "06:30", fin: "15:00" }])).toEqual([{ debut: "06:30", fin: "15:00" }]);
  });
  it("client : alias de groupe si plusieurs adresses ; recherche sur tous les alias", () => {
    expect(clientDisplayName({ raison_sociale: "Veolia Eau Épinay", alias: "Veolia", nb_adresses: 3 })).toBe("Veolia");
    expect(clientDisplayName({ raison_sociale: "Syneos", alias: "S", nb_adresses: 1 })).toBe("Syneos");
    expect(clientSearchText({ raison_sociale: "A", alias: "B", aliases: ["C"] })).toBe("A B C");
  });
  it("adresses : libellé · adresse ; principale par défaut", () => {
    expect(adresseLabel({ id: 1, libelle: "Siège", adresse: "1 rue X" })).toBe("Siège · 1 rue X");
    expect(adresseLabel({ id: 7, libelle: null, adresse: null })).toBe("Adresse #7");
    expect(defaultAdresseId([{ id: 1, is_principale: false }, { id: 2, is_principale: true }])).toBe(2);
    expect(defaultAdresseId([])).toBeNull();
  });
  it("projets : libellé, tri français, recherche sans accents", () => {
    expect(projetLabel({ id: 3, nom: null, adresse: "Rue du Port" })).toBe("Rue du Port");
    expect(projetLabel({ id: 3, nom: "", adresse: "" })).toBe("Projet #3");
    expect(sortProjets([{ id: 1, nom: "Écluse", adresse: null }, { id: 2, nom: "Alpha", adresse: null }, { id: 3, nom: "zone", adresse: null }]).map((p) => p.id)).toEqual([2, 1, 3]);
    expect(normalizeText("  Épinay ")).toBe("epinay");
  });
});
