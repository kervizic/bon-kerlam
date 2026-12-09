/**
 * Règles de la liste « Mes lettres » portées de front/assets/app.js
 * (lvClientName, lvRowTitle, isSignable, signatureManageState,
 * describeSelectionDeletion, plur, loadMesLv). Logique pure.
 */
import { formatDateFr } from "@/lib/format";
import type { Client, LettreVoiture, Projet } from "@/lib/api/types";

/** Accord singulier / pluriel (jamais « lettre(s) »). */
export function plur(n: number, singulier: string, pluriel: string): string {
  return `${n} ${n > 1 ? pluriel : singulier}`;
}

type LvLike = Pick<LettreVoiture, "id" | "numero" | "statut" | "date_etablissement"> &
  Partial<Pick<LettreVoiture, "projet_id" | "expediteur" | "signature_job_state" | "signature_mode">>;

export interface Refs {
  projets?: Pick<Projet, "id" | "client_id">[];
  clients?: Pick<Client, "id" | "raison_sociale">[];
  clientDisplayName?: (c: Pick<Client, "id" | "raison_sociale">) => string;
}

/** Client d'une lettre : client_id de la lettre (beta.17), sinon via son projet, sinon le champ saisi (expediteur). */
export function lvClientName(lv: LvLike, refs: Refs = {}): string {
  const clientId = (lv as { client_id?: unknown }).client_id;
  const direct = clientId != null ? (refs.clients ?? []).find((c) => String(c.id) === String(clientId)) : undefined;
  if (direct?.raison_sociale) return refs.clientDisplayName ? refs.clientDisplayName(direct) : direct.raison_sociale;
  const projet = (refs.projets ?? []).find((p) => p.id === lv.projet_id);
  if (projet) {
    const client = (refs.clients ?? []).find((c) => c.id === projet.client_id);
    if (client?.raison_sociale) return refs.clientDisplayName ? refs.clientDisplayName(client) : client.raison_sociale;
  }
  return lv.expediteur ?? "";
}

/** Numéro KER-xxxxx ; sans numéro (hors ligne, avant la connexion) : « Bon du JJ/MM - client ». */
export function lvRowTitle(lv: LvLike, refs: Refs = {}): string {
  if (lv.numero) return lv.numero;
  const d = formatDateFr(lv.date_etablissement);
  const jjmm = d && d !== "—" ? d.slice(0, 5) : "";
  const client = lvClientName(lv, refs);
  const base = jjmm ? `Bon du ${jjmm}` : "Bon en attente de numéro";
  return client ? `${base} - ${client}` : base;
}

/** Signable : ni signée, ni en enregistrement, ni en attente du client par mail. */
export function isSignable(lv: LvLike): boolean {
  if (lv.statut === "signee") return false;
  if (lv.signature_job_state === "recording") return false;
  if (lv.statut === "envoyee" && lv.signature_mode === "par_mail") return false;
  return true;
}

/** Signature déjà en cours : « recording » (sur place) ou « mail » (client). */
export function signatureManageState(lv: LvLike | null | undefined): "recording" | "mail" | null {
  if (!lv || lv.statut === "signee") return null;
  if (lv.signature_job_state === "recording") return "recording";
  if (lv.statut === "envoyee" && lv.signature_mode === "par_mail") return "mail";
  return null;
}

export interface DeletionPlan<T> {
  annulee: T[];
  signee: T[];
  text: string;
  needsMotif: boolean;
  actionable: boolean;
}

/** 0041 : toute lettre non signée (non déjà annulée) est ANNULÉE avec motif ; signée -> intouchée. */
export function describeSelectionDeletion<T extends LvLike>(lvs: T[]): DeletionPlan<T> {
  const annulee = lvs.filter((lv) => lv.statut !== "signee" && lv.statut !== "annulee");
  const signee = lvs.filter((lv) => lv.statut === "signee");
  let text = annulee.length
    ? `${plur(annulee.length, "lettre sera annulée", "lettres seront annulées")} : numéro conservé, visible dans «\u00a0Annulées\u00a0».`
    : "Aucune lettre à annuler dans la sélection.";
  if (signee.length) text += ` (${plur(signee.length, "lettre signée non modifiée", "lettres signées non modifiées")})`;
  return { annulee, signee, text, needsMotif: annulee.length > 0, actionable: annulee.length > 0 };
}

/** Résultat de rpcLvSupprimerLot -> message de confirmation. */
export function deletionDoneText(res: { annulee?: number; ignore_signee?: number } | null | undefined): string {
  const done: string[] = [];
  if (res?.annulee) done.push(plur(res.annulee, "lettre annulée", "lettres annulées"));
  if (res?.ignore_signee) done.push(plur(res.ignore_signee, "lettre signée non modifiée", "lettres signées non modifiées"));
  return done.length ? done.join(", ") + "." : "Rien à annuler.";
}

export type MesLvFilter = "a-signer" | "signees" | "annulees";

/** Liste principale : non signées (ou signées sous le filtre), annulées masquées, 60 max. */
export function rowsForFilter<T extends LvLike>(data: T[], filter: Exclude<MesLvFilter, "annulees">): T[] {
  return data
    .filter((lv) => lv.statut !== "annulee")
    .filter((lv) => (filter === "signees" ? lv.statut === "signee" : lv.statut !== "signee"))
    .slice(0, 60);
}

/**
 * États affichés de la Liste (Manu 09/12/2026) : trois interrupteurs indépendants,
 * au moins un allumé, « À signer » seul par défaut, mémorisés sur l'appareil.
 */
export const ETATS_LV: Array<{ id: MesLvFilter; label: string }> = [
  { id: "a-signer", label: "À signer" },
  { id: "signees", label: "Signées" },
  { id: "annulees", label: "Annulées" },
];
export const ETATS_LV_DEFAUT: MesLvFilter[] = ["a-signer"];

/** Lecture tolérante du choix mémorisé (valeur absente, illisible ou vide -> défaut). */
export function lireEtats(brut: string | null): MesLvFilter[] {
  try {
    const v = JSON.parse(brut ?? "null") as unknown;
    if (!Array.isArray(v)) return ETATS_LV_DEFAUT;
    const ok = ETATS_LV.map((e) => e.id).filter((id) => v.includes(id));
    return ok.length ? ok : ETATS_LV_DEFAUT;
  } catch {
    return ETATS_LV_DEFAUT;
  }
}

/** Allume / éteint un état ; le dernier allumé ne s'éteint pas. */
export function basculerEtat(etats: MesLvFilter[], id: MesLvFilter): MesLvFilter[] {
  if (!etats.includes(id)) return ETATS_LV.map((e) => e.id).filter((x) => x === id || etats.includes(x));
  return etats.length > 1 ? etats.filter((x) => x !== id) : etats;
}

/** Lettre à signer : ni signée, ni annulée, ni déjà envoyée en signature. */
export function estASigner(lv: LvLike): boolean {
  return lv.statut !== "annulee" && isSignable(lv);
}

/** Lignes des états allumés, mélangées par date (plus récente d'abord), 60 par état au plus. */
export function rowsForEtats<T extends LvLike>(data: T[], annulees: T[], etats: MesLvFilter[]): T[] {
  const out: T[] = [];
  if (etats.includes("a-signer")) out.push(...rowsForFilter(data, "a-signer"));
  if (etats.includes("signees")) out.push(...rowsForFilter(data, "signees"));
  if (etats.includes("annulees")) out.push(...annulees.slice(0, 60));
  if (etats.length === 1) return out;
  return out
    .map((lv, i) => ({ lv, i }))
    .sort((a, b) => (b.lv.date_etablissement ?? "").localeCompare(a.lv.date_etablissement ?? "") || a.i - b.i)
    .map((x) => x.lv);
}
