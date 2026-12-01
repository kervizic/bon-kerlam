/* tour-prefill.test.mjs — logique pure de la reprise des lignes au choix du lieu
 * de chargement (beta.34) : non-écrasement des lignes saisies, reprise des lignes
 * vides/reprises, normalisation RPC, pluriel des unités (« 1 benne »/« 2 bennes »). */
import test from "node:test";
import assert from "node:assert/strict";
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
  lieuDeChargement,
} from "./tour-prefill.js";

test("isLigneVide : ni article ni quantité = vide", () => {
  assert.equal(isLigneVide(null), true);
  assert.equal(isLigneVide({}), true);
  assert.equal(isLigneVide({ unite: "t" }), true);
  assert.equal(isLigneVide({ quantite: "" }), true);
  assert.equal(isLigneVide({ article_id: 5 }), false);
  assert.equal(isLigneVide({ quantite: "2" }), false);
  assert.equal(isLigneVide({ quantite: 0 }), false);
});

test("peutReprendre : liste vide ou lignes vides -> oui", () => {
  assert.equal(peutReprendre([]), true);
  assert.equal(peutReprendre([{}, { unite: "t" }]), true);
});

test("peutReprendre : une ligne saisie à la main -> non (jamais écraser)", () => {
  assert.equal(peutReprendre([{ article_id: 3, quantite: "1" }]), false);
  assert.equal(peutReprendre([{}, { quantite: "2" }]), false);
});

test("peutReprendre : lignes reprises non modifiées -> oui, modifiées -> non", () => {
  assert.equal(
    peutReprendre([{ article_id: 3, quantite: "1", _reprise: true }]),
    true,
  );
  assert.equal(
    peutReprendre([
      { article_id: 3, quantite: "1", _reprise: true, _userTouched: true },
    ]),
    false,
  );
});

test("lignesReprises : écarte les lignes vides, défaut unité = t", () => {
  const rows = [
    { article_id: 7, article_nom: "Gravats", quantite: "1", unite: "benne" },
    { article_id: null, quantite: null, unite: null },
    { article_id: 2, quantite: "3", unite: null },
  ];
  assert.deepEqual(lignesReprises(rows), [
    { article_id: 7, quantite: "1", unite: "benne" },
    { article_id: 2, quantite: "3", unite: "t" },
  ]);
  assert.deepEqual(lignesReprises(null), []);
});

test("uniteLabel : pluriel benne et unités connues", () => {
  assert.equal(uniteLabel("benne", 1), "benne");
  assert.equal(uniteLabel("benne", 2), "bennes");
  assert.equal(uniteLabel("benne", "2,5"), "bennes");
  assert.equal(uniteLabel("m3", 3), "m³");
  assert.equal(uniteLabel("t", 10), "t");
  assert.equal(uniteLabel("unite", 2), "unités");
  assert.equal(uniteLabel("big_bag", 2), "big bags");
  assert.equal(uniteLabel("inconnue", 1), "inconnue");
});

/* ------------------------------------------------------------- beta.37 -- */

test("beta.37 : ligne brouillon = vide, non enregistrée, remplaçable par une reprise", () => {
  const d = newDraftLigne();
  assert.equal(d.id, null);
  assert.equal(d.unite, "benne", "beta.38 : benne par défaut");
  assert.equal(d.sens, "aller");
  assert.equal(isLigneVide(d), true);
  // Elle n'est pas dans entry.lignes : la liste reste reprenable.
  assert.equal(peutReprendre([]), true);
  assert.notEqual(newDraftLigne(), d, "un nouvel objet à chaque appel");
});

test("beta.37 : brouillon enregistré seulement avec nature ou quantité", () => {
  assert.equal(draftLigneDoitEtreEnregistree({ article_id: null, quantite: "" }), false);
  assert.equal(draftLigneDoitEtreEnregistree({ article_id: null, quantite: "", unite: "benne" }), false);
  assert.equal(draftLigneDoitEtreEnregistree({ article_id: "3", quantite: "" }), true);
  assert.equal(draftLigneDoitEtreEnregistree({ article_id: null, quantite: "2,5" }), true);
});

test("beta.37 : tour précédent = ordre le plus élevé (hors supprimés)", () => {
  assert.equal(tourPrecedent([]), null);
  const a = { id: 1, ordre: 1 }, b = { id: 2, ordre: 2 }, c = { id: 3, ordre: 3, deleted_at: "x" };
  assert.equal(tourPrecedent([{ tour: b }, { tour: a }, { tour: c }]), b);
  assert.equal(tourPrecedent([a, b]), b, "accepte aussi des tours nus");
});

test("beta.37 : chargement du tour N = déchargement du tour N-1 (site)", () => {
  assert.deepEqual(
    chargementDepuisPrecedent({ site_chargement_id: 6, site_dechargement_id: 13 }),
    { site_chargement_id: 13, chargement_adresse: null, chargement_lat: null, chargement_lon: null },
  );
});

test("beta.37 : chargement du tour N = déchargement du tour N-1 (adresse de chantier + GPS)", () => {
  assert.deepEqual(
    chargementDepuisPrecedent({ dechargement_adresse: "18 rue du Chantier", dechargement_lat: 48.8, dechargement_lon: 2.7 }),
    { site_chargement_id: null, chargement_adresse: "18 rue du Chantier", chargement_lat: 48.8, chargement_lon: 2.7 },
  );
});

test("beta.37 : rien à reprendre si le tour précédent n'a pas de déchargement", () => {
  assert.equal(chargementDepuisPrecedent(null), null);
  assert.equal(chargementDepuisPrecedent({ site_chargement_id: 6 }), null);
  assert.equal(chargementDepuisPrecedent({ dechargement_adresse: "" }), null);
});

test("beta.37 : clé de chargement (changement détecté pendant la requête)", () => {
  assert.equal(cleChargement({ site_chargement_id: 13 }), cleChargement({ site_chargement_id: 13, chargement_adresse: null }));
  assert.notEqual(cleChargement({ site_chargement_id: 13 }), cleChargement({ site_chargement_id: 6 }));
  assert.equal(cleChargement({ chargement_adresse: " Rue A " }), cleChargement({ chargement_adresse: "rue a" }));
});

/* ------------------------------------------------------------- beta.38 -- */

test("beta.38 : unité par défaut benne, aller et retour", () => {
  assert.equal(UNITE_PAR_DEFAUT, "benne");
  assert.equal(newDraftLigne("retour").unite, "benne");
  assert.equal(newDraftLigne("retour").sens, "retour");
  assert.equal(newDraftLigne("n'importe").sens, "aller");
});

test("beta.38 : sens des lignes (aller par défaut, anciennes lignes sans sens)", () => {
  assert.equal(sensOf({}), "aller");
  assert.equal(sensOf({ sens: "retour" }), "retour");
  const ls = [{ id: 1 }, { id: 2, sens: "retour" }, { id: 3, sens: "aller" }];
  assert.deepEqual(lignesDuSens(ls).map((l) => l.id), [1, 3]);
  assert.deepEqual(lignesDuSens(ls, "retour").map((l) => l.id), [2]);
});

test("beta.38 : enchaînement - tour précédent avec retour -> chargement = A", () => {
  const prev = { site_chargement_id: 6, site_dechargement_id: 13, avec_retour: true };
  assert.deepEqual(chargementDepuisPrecedent(prev),
    { site_chargement_id: 6, chargement_adresse: null, chargement_lat: null, chargement_lon: null });
});

test("beta.38 : enchaînement - retour depuis une adresse de chantier (A) + GPS", () => {
  const prev = { chargement_adresse: "18 rue du Chantier", chargement_lat: 48.8, chargement_lon: 2.7,
    site_dechargement_id: 13, avec_retour: true };
  assert.deepEqual(chargementDepuisPrecedent(prev),
    { site_chargement_id: null, chargement_adresse: "18 rue du Chantier", chargement_lat: 48.8, chargement_lon: 2.7 });
});

test("beta.38 : enchaînement - sans retour -> chargement = B (inchangé beta.37)", () => {
  const prev = { site_chargement_id: 6, site_dechargement_id: 13, avec_retour: false };
  assert.equal(chargementDepuisPrecedent(prev).site_chargement_id, 13);
});

test("beta.38 : lieu de chargement d'un sens (retour = déchargement de l'aller)", () => {
  const t = { site_chargement_id: 6, dechargement_adresse: "Veolia, Noisy" };
  assert.deepEqual(lieuDeChargement(t, "aller"), { siteId: 6, adresse: null, which: "chargement" });
  assert.deepEqual(lieuDeChargement(t, "retour"), { siteId: null, adresse: "Veolia, Noisy", which: "dechargement" });
  assert.notEqual(cleChargement(t, "aller"), cleChargement(t, "retour"));
  assert.equal(cleChargement({ site_dechargement_id: 13 }, "retour"), cleChargement({ site_chargement_id: 13 }));
});

test("beta.38 : reprise du retour - lignes vides du retour remplaçables, saisies jamais", () => {
  const ls = [{ id: 1, article_id: 5, quantite: 1, _userTouched: true }, { id: 2, sens: "retour" }];
  assert.equal(peutReprendre(lignesDuSens(ls, "retour")), true);
  assert.equal(peutReprendre(lignesDuSens(ls, "aller")), false);
  assert.equal(peutReprendre(lignesDuSens([{ sens: "retour", quantite: "8" }], "retour")), false);
});
