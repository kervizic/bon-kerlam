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

import { champDuManque, dateCourte, ficheOuverteALouverture, replierAuPremierTour, resumeHoraires } from "./today-logic";

describe("Fiche du bon repliable (Manu 07/12/2026)", () => {
  it("à l'ouverture : dépliée le matin, date décalée ou incomplète ; repliée si complète avec un tour", () => {
    const base = { nbTours: 2, decalee: false, incomplete: false };
    expect(ficheOuverteALouverture(base)).toBe(false);
    expect(ficheOuverteALouverture({ ...base, nbTours: 0 })).toBe(true);
    expect(ficheOuverteALouverture({ ...base, decalee: true })).toBe(true);
    expect(ficheOuverteALouverture({ ...base, incomplete: true })).toBe(true);
  });
  it("se replie au premier tour, jamais pendant la saisie ni sur une date décalée", () => {
    const base = { avant: 0, apres: 1, decalee: false, saisieDansFiche: false };
    expect(replierAuPremierTour(base)).toBe(true);
    expect(replierAuPremierTour({ ...base, avant: 1, apres: 2 })).toBe(false);
    expect(replierAuPremierTour({ ...base, saisieDansFiche: true })).toBe(false);
    expect(replierAuPremierTour({ ...base, decalee: true })).toBe(false);
  });
  it("champ ciblé par un manque, résumé des horaires et de la date", () => {
    expect(champDuManque("client")).toBe("f_client_search");
    expect(champDuManque("contact_email")).toBe("f_interlocuteur_search");
    expect(champDuManque("date")).toBe("f-date");
    expect(resumeHoraires([{ debut: "07:00", fin: "12:00" }, { debut: "13:00", fin: "16:00" }])).toBe("07:00 - 12:00, 13:00 - 16:00");
    expect(resumeHoraires([])).toBe("");
    expect(dateCourte("2026-12-07")).toBe("lun. 7 déc.");
    expect(dateCourte(null)).toBe("");
  });
});
