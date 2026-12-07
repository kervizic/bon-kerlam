/* status-labels.ts — libellés français des statuts de lettre de voiture (beta.9).
 * Port TypeScript de front/assets/status-labels.js (logique identique).
 * Jamais de code brut (« a_signer », « en_cours »…) affiché : on passe toujours
 * par statutLabel(). La classe CSS de la pastille reste le code brut (couleur).
 */

export const STATUT_LV_LABELS: Readonly<Record<string, string>> = {
  preparee: "Préparée",
  en_cours: "En cours",
  cloturee: "Clôturée",
  a_signer: "À signer",
  envoyee: "En attente de signature",
  en_attente_signature: "En attente de signature",
  signee: "Signée",
  facturee: "Facturée",
  annulee: "Annulée",
};

export function statutLabel(code: string | null | undefined): string {
  if (!code) return "";
  return STATUT_LV_LABELS[code] || String(code);
}

export interface BadgeLv {
  numero?: string | null;
  statut?: string | null;
  signature_job_state?: string | null;
  signature_mode?: string | null;
}

export interface LvBadge {
  label: string;
  cls: string | null | undefined;
}

/* Badge d'une lettre dans les listes : { label, cls } (cls = suffixe de classe
 * CSS `.badge-<cls>`). Règle défensive (beta.21, bug « Clôturée ») : une lettre
 * SANS numéro est TOUJOURS un brouillon, quel que soit son statut en base — on
 * n'affiche jamais « Clôturée » / « Préparée »… sur un brouillon. Le numéro
 * n'étant attribué qu'au premier tour, l'absence de numéro = brouillon. */
export function lvBadge(lv: BadgeLv | null | undefined): LvBadge {
  // 0039 : toute lettre est numérotée à sa création ; sans numéro = bon local
  // (hors ligne) en attente de rattachement.
  if (!lv || !lv.numero) return { label: "Numéro à venir", cls: "brouillon" };
  // beta.33 : états de signature sur place / mail (hors lettres déjà signées).
  if (lv.statut !== "signee") {
    if (lv.signature_job_state === "recording") return { label: "Signée - enregistrement…", cls: "a_signer" };
    if (lv.signature_job_state === "failed") return { label: "Signature non enregistrée", cls: "echec" };
    if (lv.statut === "envoyee" && lv.signature_mode === "par_mail") return { label: "En attente du client", cls: "envoyee" };
  }
  return { label: statutLabel(lv.statut), cls: lv.statut };
}
