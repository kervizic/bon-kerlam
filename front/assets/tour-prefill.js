/* tour-prefill.js — logique pure de la reprise des lignes au choix du lieu de
 * chargement d'un tour (beta.34). Aucune dépendance DOM : testable (cf.
 * tour-prefill.test.mjs).
 *
 * Principe : quand on choisit (ou change) le lieu de chargement d'un tour ET que
 * ce tour n'a encore aucune ligne saisie à la main (lignes vides ou lignes
 * reprises automatiquement et non modifiées depuis), on pré-remplit les lignes
 * avec celles du DERNIER tour partant de ce même lieu. On n'écrase JAMAIS une
 * ligne saisie à la main.
 */

// Une ligne est « vide » si ni article ni quantité renseignés.
export function isLigneVide(l) {
  if (!l) return true;
  const hasArticle = l.article_id != null && String(l.article_id) !== "";
  const hasQte = l.quantite != null && String(l.quantite).trim() !== "";
  return !hasArticle && !hasQte;
}

// Peut-on reprendre (pré-remplir) les lignes de ce tour sans rien écraser ?
// Oui seulement si CHAQUE ligne est soit vide, soit issue d'une reprise
// automatique précédente (_reprise === true) ET non modifiée depuis
// (_userTouched !== true). Une liste vide est reprenable.
export function peutReprendre(lignes) {
  return (lignes || []).every(
    (l) => !l || (!l._userTouched && (isLigneVide(l) || l._reprise === true)),
  );
}

// Normalise les lignes renvoyées par la RPC en patchs de création
// (nature/quantité/unité). Les lignes vides côté source sont écartées.
export function lignesReprises(rows) {
  return (rows || [])
    .filter(
      (r) =>
        r &&
        (r.article_id != null ||
          (r.quantite != null && String(r.quantite).trim() !== "")),
    )
    .map((r) => ({
      article_id: r.article_id != null ? r.article_id : null,
      quantite: r.quantite != null ? r.quantite : null,
      unite: r.unite || "t",
    }));
}

// Libellé d'unité avec pluriel, pour l'affichage dans l'app (même table que le
// worker pdf.unite_label). « 1 benne » / « 2 bennes ».
export function uniteLabel(code, quantite) {
  const q = Number(String(quantite == null ? 1 : quantite).replace(",", "."));
  const plural = Number.isFinite(q) && q > 1;
  const map = {
    t: "t",
    m3: "m³",
    unite: plural ? "unités" : "unité",
    big_bag: plural ? "big bags" : "big bag",
    benne: plural ? "bennes" : "benne",
    jour: plural ? "jours" : "jour",
    heure: plural ? "heures" : "heure",
  };
  return map[code] || code || "";
}

/* ------------------------------------------------------------- beta.37 -- */

// Ligne d'article « brouillon » affichée d'office sur un tour sans ligne : non
// enregistrée tant qu'elle est vide (absente du PDF / récap, jamais bloquante).
// beta.38 : unité par défaut « benne » ; `sens` = 'aller' (défaut) ou 'retour'.
export const UNITE_PAR_DEFAUT = "benne";
export function newDraftLigne(sens = "aller") {
  return { id: null, article_id: null, quantite: null, unite: UNITE_PAR_DEFAUT, sens: sensOf({ sens }), _draft: true };
}

// Sens d'une ligne : 'retour' seulement si explicitement au retour (défaut aller).
export function sensOf(ligne) {
  return ligne && ligne.sens === "retour" ? "retour" : "aller";
}

// Lignes d'un sens donné (aller par défaut).
export function lignesDuSens(lignes, sens = "aller") {
  return (lignes || []).filter((l) => sensOf(l) === sens);
}

// Lieu où se CHARGENT les lignes d'un sens : aller -> chargement du tour (A) ;
// retour -> déchargement de l'aller (B), le camion y recharge pour revenir en A.
export function lieuDeChargement(tour, sens = "aller") {
  const t = tour || {};
  const side = sens === "retour" ? "dechargement" : "chargement";
  const siteId = side === "chargement" ? t.site_chargement_id : t.site_dechargement_id;
  const adresse = side === "chargement" ? t.chargement_adresse : t.dechargement_adresse;
  return { siteId: siteId != null ? siteId : null, adresse: adresse ? adresse : null, which: side };
}

// Une ligne brouillon ne s'enregistre que si elle porte une nature ou une
// quantité (la seule unité ne suffit pas : c'est la valeur par défaut).
export function draftLigneDoitEtreEnregistree(values) {
  return !isLigneVide(values);
}

// Tour précédent (ordre le plus élevé) parmi les entrées { tour } de la lettre.
export function tourPrecedent(entries) {
  let best = null;
  for (const e of entries || []) {
    const t = e && e.tour ? e.tour : e;
    if (!t || t.deleted_at) continue;
    if (!best || Number(t.ordre || 0) > Number(best.ordre || 0)
      || (Number(t.ordre || 0) === Number(best.ordre || 0) && Number(t.id || 0) > Number(best.id || 0))) best = t;
  }
  return best;
}

// Champs de chargement d'un NOUVEAU tour repris du déchargement du tour
// précédent (site permanent OU adresse de chantier). null si le précédent n'a
// pas de lieu de déchargement : on laisse alors le chargement vide.
// beta.38 : si le tour précédent a un RETOUR, le camion est revenu au point de
// départ -> chargement = A (chargement du précédent) ; sinon B (sa livraison).
export function chargementDepuisPrecedent(prev) {
  if (!prev) return null;
  const side = prev.avec_retour ? "chargement" : "dechargement";
  const site = prev[`site_${side}_id`] != null ? prev[`site_${side}_id`] : null;
  const adresse = prev[`${side}_adresse`] ? prev[`${side}_adresse`] : null;
  if (site == null && !adresse) return null;
  return {
    site_chargement_id: site,
    chargement_adresse: adresse,
    chargement_lat: adresse && prev[`${side}_lat`] != null ? prev[`${side}_lat`] : null,
    chargement_lon: adresse && prev[`${side}_lon`] != null ? prev[`${side}_lon`] : null,
  };
}

// Clé du lieu de chargement d'un tour (détecte un changement pendant une requête).
export function cleChargement(tour, sens = "aller") {
  const l = lieuDeChargement(tour, sens);
  return `${l.siteId != null ? l.siteId : ""}|${String(l.adresse || "").trim().toLowerCase()}`;
}
