/* tour-prefill.ts — logique pure de la reprise des lignes au choix du lieu de
 * chargement d'un tour (beta.34). Aucune dépendance DOM : testable (cf.
 * tour-prefill.test.ts).
 * Port TypeScript de front/assets/tour-prefill.js (logique identique).
 *
 * Principe : quand on choisit (ou change) le lieu de chargement d'un tour ET que
 * ce tour n'a encore aucune ligne saisie à la main (lignes vides ou lignes
 * reprises automatiquement et non modifiées depuis), on pré-remplit les lignes
 * avec celles du DERNIER tour partant de ce même lieu. On n'écrase JAMAIS une
 * ligne saisie à la main.
 */

type Id = string | number;

export type Sens = "aller" | "retour";

/** Ligne d'article d'un tour (champs utilisés par cette logique). */
export interface PrefillLigne {
  id?: Id | null;
  article_id?: Id | null;
  quantite?: string | number | null;
  unite?: string | null;
  sens?: string | null;
  _reprise?: boolean;
  _userTouched?: boolean;
  _draft?: boolean;
}

/** Ligne renvoyée par la RPC de reprise. */
export interface RepriseRow {
  article_id?: Id | null;
  quantite?: string | number | null;
  unite?: string | null;
}

export interface LigneReprise {
  article_id: Id | null;
  quantite: string | number | null;
  unite: string;
}

export interface DraftLigne {
  id: null;
  article_id: null;
  quantite: null;
  unite: string;
  sens: Sens;
  _draft: true;
}

/** Tour (champs utilisés par cette logique). */
export interface PrefillTour {
  id?: Id | null;
  ordre?: number | string | null;
  deleted_at?: string | null;
  avec_retour?: boolean | null;
  site_chargement_id?: Id | null;
  chargement_adresse?: string | null;
  chargement_lat?: number | null;
  chargement_lon?: number | null;
  site_dechargement_id?: Id | null;
  dechargement_adresse?: string | null;
  dechargement_lat?: number | null;
  dechargement_lon?: number | null;
}

export interface LieuDeChargement {
  siteId: Id | null;
  adresse: string | null;
  which: "chargement" | "dechargement";
}

export interface ChargementPatch {
  site_chargement_id: Id | null;
  chargement_adresse: string | null;
  chargement_lat: number | null;
  chargement_lon: number | null;
}

// Une ligne est « vide » si ni article ni quantité renseignés.
export function isLigneVide(l: PrefillLigne | null | undefined): boolean {
  if (!l) return true;
  const hasArticle = l.article_id != null && String(l.article_id) !== "";
  const hasQte = l.quantite != null && String(l.quantite).trim() !== "";
  return !hasArticle && !hasQte;
}

// Peut-on reprendre (pré-remplir) les lignes de ce tour sans rien écraser ?
// Oui seulement si CHAQUE ligne est soit vide, soit issue d'une reprise
// automatique précédente (_reprise === true) ET non modifiée depuis
// (_userTouched !== true). Une liste vide est reprenable.
export function peutReprendre(lignes: readonly (PrefillLigne | null | undefined)[] | null | undefined): boolean {
  return (lignes || []).every(
    (l) => !l || (!l._userTouched && (isLigneVide(l) || l._reprise === true)),
  );
}

// Normalise les lignes renvoyées par la RPC en patchs de création
// (nature/quantité/unité). Les lignes vides côté source sont écartées.
export function lignesReprises(rows: readonly (RepriseRow | null | undefined)[] | null | undefined): LigneReprise[] {
  return (rows || [])
    .filter(
      (r): r is RepriseRow =>
        !!r &&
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
export function uniteLabel(code: string | null | undefined, quantite: string | number | null | undefined): string {
  const q = Number(String(quantite == null ? 1 : quantite).replace(",", "."));
  const plural = Number.isFinite(q) && q > 1;
  const map: Record<string, string> = {
    t: "t",
    m3: "m³",
    unite: plural ? "unités" : "unité",
    big_bag: plural ? "big bags" : "big bag",
    benne: plural ? "bennes" : "benne",
    jour: plural ? "jours" : "jour",
    heure: plural ? "heures" : "heure",
  };
  return map[String(code)] || code || "";
}

/* ------------------------------------------------------------- beta.37 -- */

// Ligne d'article « brouillon » affichée d'office sur un tour sans ligne : non
// enregistrée tant qu'elle est vide (absente du PDF / récap, jamais bloquante).
// beta.38 : unité par défaut « benne » ; `sens` = 'aller' (défaut) ou 'retour'.
export const UNITE_PAR_DEFAUT = "benne";
export function newDraftLigne(sens: string = "aller"): DraftLigne {
  return { id: null, article_id: null, quantite: null, unite: UNITE_PAR_DEFAUT, sens: sensOf({ sens }), _draft: true };
}

// Sens d'une ligne : 'retour' seulement si explicitement au retour (défaut aller).
export function sensOf(ligne: { sens?: string | null } | null | undefined): Sens {
  return ligne && ligne.sens === "retour" ? "retour" : "aller";
}

// Lignes d'un sens donné (aller par défaut).
export function lignesDuSens<T extends PrefillLigne>(lignes: readonly T[] | null | undefined, sens: string = "aller"): T[] {
  return (lignes || []).filter((l) => sensOf(l) === sens);
}

// Lieu où se CHARGENT les lignes d'un sens : aller -> chargement du tour (A) ;
// retour -> déchargement de l'aller (B), le camion y recharge pour revenir en A.
export function lieuDeChargement(tour: PrefillTour | null | undefined, sens: string = "aller"): LieuDeChargement {
  const t: PrefillTour = tour || {};
  const side: "chargement" | "dechargement" = sens === "retour" ? "dechargement" : "chargement";
  const siteId = side === "chargement" ? t.site_chargement_id : t.site_dechargement_id;
  const adresse = side === "chargement" ? t.chargement_adresse : t.dechargement_adresse;
  return { siteId: siteId != null ? siteId : null, adresse: adresse ? adresse : null, which: side };
}

// Une ligne brouillon ne s'enregistre que si elle porte une nature ou une
// quantité (la seule unité ne suffit pas : c'est la valeur par défaut).
export function draftLigneDoitEtreEnregistree(values: PrefillLigne | null | undefined): boolean {
  return !isLigneVide(values);
}

// Tour précédent (ordre le plus élevé) parmi les entrées { tour } de la lettre.
export function tourPrecedent<T extends PrefillTour>(
  entries: readonly (T | { tour?: T | null } | null | undefined)[] | null | undefined,
): T | null {
  let best: T | null = null;
  for (const e of entries || []) {
    const t: T | null | undefined = e && "tour" in e && e.tour ? e.tour : (e as T | null | undefined);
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
export function chargementDepuisPrecedent(prev: PrefillTour | null | undefined): ChargementPatch | null {
  if (!prev) return null;
  const side: "chargement" | "dechargement" = prev.avec_retour ? "chargement" : "dechargement";
  const site = prev[`site_${side}_id`] != null ? prev[`site_${side}_id`] ?? null : null;
  const adresse = prev[`${side}_adresse`] ? prev[`${side}_adresse`] ?? null : null;
  if (site == null && !adresse) return null;
  return {
    site_chargement_id: site,
    chargement_adresse: adresse,
    chargement_lat: adresse && prev[`${side}_lat`] != null ? prev[`${side}_lat`] ?? null : null,
    chargement_lon: adresse && prev[`${side}_lon`] != null ? prev[`${side}_lon`] ?? null : null,
  };
}

// Clé du lieu de chargement d'un tour (détecte un changement pendant une requête).
export function cleChargement(tour: PrefillTour | null | undefined, sens: string = "aller"): string {
  const l = lieuDeChargement(tour, sens);
  return `${l.siteId != null ? l.siteId : ""}|${String(l.adresse || "").trim().toLowerCase()}`;
}

/**
 * « + Ajouter un tour » : lieux préremplis d'après le tour précédent (site, adresse, position,
 * chantier). Manu 10/12/2026 : « si il y a un retour ça doit être comme l'aller. Si il n'y a pas
 * de retour ça doit être inversé ». Jamais les lignes. null si le précédent n'a aucun lieu.
 */
export function lieuxDuTourSuivant(prev: (PrefillTour & { projet_id?: unknown }) | null | undefined): Record<string, unknown> | null {
  if (!prev) return null;
  const p = prev as Record<string, unknown>;
  // Règle Manu 10/12/2026 : précédent AVEC retour -> le camion est revenu en A, le nouveau tour
  // refait l'aller (mêmes lieux) ; SANS retour -> il repart de B vers A (lieux inversés).
  const inverse = !prev.avec_retour;
  const out: Record<string, unknown> = {};
  for (const [src, dst] of [["chargement", inverse ? "dechargement" : "chargement"], ["dechargement", inverse ? "chargement" : "dechargement"]] as const) {
    for (const [from, to] of [[`site_${src}_id`, `site_${dst}_id`], [`${src}_adresse`, `${dst}_adresse`], [`${src}_lat`, `${dst}_lat`], [`${src}_lon`, `${dst}_lon`]]) {
      const v = p[from];
      if (v != null && v !== "") out[to] = v;
    }
  }
  if (p.projet_id != null && p.projet_id !== "") out.projet_id = p.projet_id;
  const aUnLieu = ["site_chargement_id", "chargement_adresse", "site_dechargement_id", "dechargement_adresse"].some((c) => c in out);
  return aUnLieu ? out : null;
}

/**
 * Lieu de DÉCHARGEMENT de l'aller (règle des articles) : site, ou adresse d'un chantier nommé
 * (projet). Une adresse posée sans chantier reste propre au bon : elle ne sert pas de référence.
 */
export function lieuDeDechargement(tour: (PrefillTour & { projet_id?: unknown }) | null | undefined): { siteId: unknown; adresse: string | null } {
  const t = tour || {};
  const siteId = t.site_dechargement_id != null ? t.site_dechargement_id : null;
  const adresse = siteId == null && (t as { projet_id?: unknown }).projet_id != null && t.dechargement_adresse ? String(t.dechargement_adresse) : null;
  return { siteId, adresse };
}

export function cleDechargement(tour: (PrefillTour & { projet_id?: unknown }) | null | undefined): string {
  const l = lieuDeDechargement(tour);
  return `${l.siteId != null ? String(l.siteId) : ""}|${String(l.adresse || "").trim().toLowerCase()}`;
}
