// @vitest-environment node
/* tour-prefill.test.ts — logique pure de la reprise des lignes au choix du lieu
 * de chargement (beta.34) : non-écrasement des lignes saisies, reprise des lignes
 * vides/reprises, normalisation RPC, pluriel des unités (« 1 benne »/« 2 bennes »). */
import { describe, expect, it } from "vitest";
import {
  isLigneVide,
  peutReprendre,
  lignesReprises,
  uniteLabel,
  newDraftLigne,
  draftLigneDoitEtreEnregistree,
  tourPrecedent,
  chargementDepuisPrecedent,
  cleChargement,
  UNITE_PAR_DEFAUT,
  sensOf,
  lignesDuSens,
  lieuDeChargement, lieuxDuTourSuivant, lieuDeDechargement } from "./tour-prefill";

describe("tour-prefill", () => {
  it("isLigneVide : ni article ni quantité = vide", () => {
    expect(isLigneVide(null)).toBe(true);
    expect(isLigneVide({})).toBe(true);
    expect(isLigneVide({ unite: "t" })).toBe(true);
    expect(isLigneVide({ quantite: "" })).toBe(true);
    expect(isLigneVide({ article_id: 5 })).toBe(false);
    expect(isLigneVide({ quantite: "2" })).toBe(false);
    expect(isLigneVide({ quantite: 0 })).toBe(false);
  });

  it("peutReprendre : liste vide ou lignes vides -> oui", () => {
    expect(peutReprendre([])).toBe(true);
    expect(peutReprendre([{}, { unite: "t" }])).toBe(true);
  });

  it("peutReprendre : une ligne saisie à la main -> non (jamais écraser)", () => {
    expect(peutReprendre([{ article_id: 3, quantite: "1" }])).toBe(false);
    expect(peutReprendre([{}, { quantite: "2" }])).toBe(false);
  });

  it("peutReprendre : lignes reprises non modifiées -> oui, modifiées -> non", () => {
    expect(peutReprendre([{ article_id: 3, quantite: "1", _reprise: true }])).toBe(true);
    expect(peutReprendre([
        { article_id: 3, quantite: "1", _reprise: true, _userTouched: true },
      ])).toBe(false);
  });

  it("lignesReprises : écarte les lignes vides, défaut unité = t", () => {
    const rows = [
      { article_id: 7, article_nom: "Gravats", quantite: "1", unite: "benne" },
      { article_id: null, quantite: null, unite: null },
      { article_id: 2, quantite: "3", unite: null },
    ];
    expect(lignesReprises(rows)).toStrictEqual([
      { article_id: 7, quantite: "1", unite: "benne" },
      { article_id: 2, quantite: "3", unite: "t" },
    ]);
    expect(lignesReprises(null)).toStrictEqual([]);
  });

  it("uniteLabel : pluriel benne et unités connues", () => {
    expect(uniteLabel("benne", 1)).toBe("benne");
    expect(uniteLabel("benne", 2)).toBe("bennes");
    expect(uniteLabel("benne", "2,5")).toBe("bennes");
    expect(uniteLabel("m3", 3)).toBe("m³");
    expect(uniteLabel("t", 10)).toBe("t");
    expect(uniteLabel("unite", 2)).toBe("unités");
    expect(uniteLabel("big_bag", 2)).toBe("big bags");
    expect(uniteLabel("inconnue", 1)).toBe("inconnue");
  });

  /* ------------------------------------------------------------- beta.37 -- */

  it("beta.37 : ligne brouillon = vide, non enregistrée, remplaçable par une reprise", () => {
    const d = newDraftLigne();
    expect(d.id).toBe(null);
    expect(d.unite, "beta.38 : benne par défaut").toBe("benne");
    expect(d.sens).toBe("aller");
    expect(isLigneVide(d)).toBe(true);
    // Elle n'est pas dans entry.lignes : la liste reste reprenable.
    expect(peutReprendre([])).toBe(true);
    expect(newDraftLigne(), "un nouvel objet à chaque appel").not.toBe(d);
  });

  it("beta.37 : brouillon enregistré seulement avec nature ou quantité", () => {
    expect(draftLigneDoitEtreEnregistree({ article_id: null, quantite: "" })).toBe(false);
    expect(draftLigneDoitEtreEnregistree({ article_id: null, quantite: "", unite: "benne" })).toBe(false);
    expect(draftLigneDoitEtreEnregistree({ article_id: "3", quantite: "" })).toBe(true);
    expect(draftLigneDoitEtreEnregistree({ article_id: null, quantite: "2,5" })).toBe(true);
  });

  it("beta.37 : tour précédent = ordre le plus élevé (hors supprimés)", () => {
    expect(tourPrecedent([])).toBe(null);
    const a = { id: 1, ordre: 1 }, b = { id: 2, ordre: 2 }, c = { id: 3, ordre: 3, deleted_at: "x" };
    expect(tourPrecedent([{ tour: b }, { tour: a }, { tour: c }])).toBe(b);
    expect(tourPrecedent([a, b]), "accepte aussi des tours nus").toBe(b);
  });

  it("beta.37 : chargement du tour N = déchargement du tour N-1 (site)", () => {
    expect(chargementDepuisPrecedent({ site_chargement_id: 6, site_dechargement_id: 13 })).toStrictEqual({ site_chargement_id: 13, chargement_adresse: null, chargement_lat: null, chargement_lon: null });
  });

  it("beta.37 : chargement du tour N = déchargement du tour N-1 (adresse de chantier + GPS)", () => {
    expect(chargementDepuisPrecedent({ dechargement_adresse: "18 rue du Chantier", dechargement_lat: 48.8, dechargement_lon: 2.7 })).toStrictEqual({ site_chargement_id: null, chargement_adresse: "18 rue du Chantier", chargement_lat: 48.8, chargement_lon: 2.7 });
  });

  it("beta.37 : rien à reprendre si le tour précédent n'a pas de déchargement", () => {
    expect(chargementDepuisPrecedent(null)).toBe(null);
    expect(chargementDepuisPrecedent({ site_chargement_id: 6 })).toBe(null);
    expect(chargementDepuisPrecedent({ dechargement_adresse: "" })).toBe(null);
  });

  it("beta.37 : clé de chargement (changement détecté pendant la requête)", () => {
    expect(cleChargement({ site_chargement_id: 13 })).toBe(cleChargement({ site_chargement_id: 13, chargement_adresse: null }));
    expect(cleChargement({ site_chargement_id: 13 })).not.toBe(cleChargement({ site_chargement_id: 6 }));
    expect(cleChargement({ chargement_adresse: " Rue A " })).toBe(cleChargement({ chargement_adresse: "rue a" }));
  });

  /* ------------------------------------------------------------- beta.38 -- */

  it("beta.38 : unité par défaut benne, aller et retour", () => {
    expect(UNITE_PAR_DEFAUT).toBe("benne");
    expect(newDraftLigne("retour").unite).toBe("benne");
    expect(newDraftLigne("retour").sens).toBe("retour");
    expect(newDraftLigne("n'importe").sens).toBe("aller");
  });

  it("beta.38 : sens des lignes (aller par défaut, anciennes lignes sans sens)", () => {
    expect(sensOf({})).toBe("aller");
    expect(sensOf({ sens: "retour" })).toBe("retour");
    const ls = [{ id: 1 }, { id: 2, sens: "retour" }, { id: 3, sens: "aller" }];
    expect(lignesDuSens(ls).map((l) => l.id)).toStrictEqual([1, 3]);
    expect(lignesDuSens(ls, "retour").map((l) => l.id)).toStrictEqual([2]);
  });

  it("beta.38 : enchaînement - tour précédent avec retour -> chargement = A", () => {
    const prev = { site_chargement_id: 6, site_dechargement_id: 13, avec_retour: true };
    expect(chargementDepuisPrecedent(prev)).toStrictEqual({ site_chargement_id: 6, chargement_adresse: null, chargement_lat: null, chargement_lon: null });
  });

  it("beta.38 : enchaînement - retour depuis une adresse de chantier (A) + GPS", () => {
    const prev = { chargement_adresse: "18 rue du Chantier", chargement_lat: 48.8, chargement_lon: 2.7,
      site_dechargement_id: 13, avec_retour: true };
    expect(chargementDepuisPrecedent(prev)).toStrictEqual({ site_chargement_id: null, chargement_adresse: "18 rue du Chantier", chargement_lat: 48.8, chargement_lon: 2.7 });
  });

  it("beta.38 : enchaînement - sans retour -> chargement = B (inchangé beta.37)", () => {
    const prev = { site_chargement_id: 6, site_dechargement_id: 13, avec_retour: false };
    expect(chargementDepuisPrecedent(prev)?.site_chargement_id).toBe(13);
  });

  it("beta.38 : lieu de chargement d'un sens (retour = déchargement de l'aller)", () => {
    const t = { site_chargement_id: 6, dechargement_adresse: "Veolia, Noisy" };
    expect(lieuDeChargement(t, "aller")).toStrictEqual({ siteId: 6, adresse: null, which: "chargement" });
    expect(lieuDeChargement(t, "retour")).toStrictEqual({ siteId: null, adresse: "Veolia, Noisy", which: "dechargement" });
    expect(cleChargement(t, "aller")).not.toBe(cleChargement(t, "retour"));
    expect(cleChargement({ site_dechargement_id: 13 }, "retour")).toBe(cleChargement({ site_chargement_id: 13 }));
  });

  it("beta.38 : reprise du retour - lignes vides du retour remplaçables, saisies jamais", () => {
    const ls = [{ id: 1, article_id: 5, quantite: 1, _userTouched: true }, { id: 2, sens: "retour" }];
    expect(peutReprendre(lignesDuSens(ls, "retour"))).toBe(true);
    expect(peutReprendre(lignesDuSens(ls, "aller"))).toBe(false);
    expect(peutReprendre(lignesDuSens([{ sens: "retour", quantite: "8" }], "retour"))).toBe(false);
  });
});

describe("ajout d'un tour et règle des articles (Manu 09/12/2026)", () => {
  it("nouveau tour, précédent AVEC retour : lieux de l'aller du précédent (Manu 10/12/2026)", () => {
    const prev = { id: 1, ordre: 1, site_chargement_id: 10, site_dechargement_id: 20, avec_retour: true, projet_id: null, chargement_adresse: null } as never;
    expect(lieuxDuTourSuivant(prev)).toEqual({ site_chargement_id: 10, site_dechargement_id: 20 });
  });
  it("nouveau tour, précédent SANS retour : lieux inversés (site, adresse et coordonnées)", () => {
    const prev = {
      id: 1, ordre: 1, avec_retour: false, projet_id: 7,
      site_chargement_id: 10, chargement_adresse: "A", chargement_lat: 1, chargement_lon: 2,
      site_dechargement_id: null, dechargement_adresse: "B", dechargement_lat: 3, dechargement_lon: 4,
    } as never;
    expect(lieuxDuTourSuivant(prev)).toEqual({
      site_dechargement_id: 10, dechargement_adresse: "A", dechargement_lat: 1, dechargement_lon: 2,
      chargement_adresse: "B", chargement_lat: 3, chargement_lon: 4, projet_id: 7,
    });
    // Un seul lieu connu : il change de côté, l'autre reste vide.
    expect(lieuxDuTourSuivant({ id: 2, ordre: 1, site_dechargement_id: 20 } as never)).toEqual({ site_chargement_id: 20 });
  });
  it("nouveau tour : précédent sans aucun lieu, ou premier tour -> rien (comportement inchangé)", () => {
    expect(lieuxDuTourSuivant({ id: 2, ordre: 1 } as never)).toBeNull();
    expect(lieuxDuTourSuivant({ id: 2, ordre: 1, avec_retour: true } as never)).toBeNull();
    expect(lieuxDuTourSuivant(null)).toBeNull();
  });
  it("lieu de déchargement de référence : site, ou adresse d'un chantier nommé seulement", () => {
    expect(lieuDeDechargement({ site_dechargement_id: 5 } as never)).toEqual({ siteId: 5, adresse: null });
    expect(lieuDeDechargement({ dechargement_adresse: "1 rue X", projet_id: 3 } as never)).toEqual({ siteId: null, adresse: "1 rue X" });
    expect(lieuDeDechargement({ dechargement_adresse: "1 rue X" } as never)).toEqual({ siteId: null, adresse: null });
  });
});
