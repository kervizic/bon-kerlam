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

/** Numéro KER-xxxxx, ou « Brouillon du JJ/MM — client ». */
export function lvRowTitle(lv: LvLike, refs: Refs = {}): string {
  if (lv.numero) return lv.numero;
  const d = formatDateFr(lv.date_etablissement);
  const jjmm = d && d !== "—" ? d.slice(0, 5) : "";
  const client = lvClientName(lv, refs);
  const base = jjmm ? `Brouillon du ${jjmm}` : "Brouillon";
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
  corbeille: T[];
  annulee: T[];
  signee: T[];
  text: string;
  needsMotif: boolean;
  actionable: boolean;
}

/** Brouillon sans numéro -> corbeille ; numérotée non signée -> annulée ; signée -> intouchée. */
export function describeSelectionDeletion<T extends LvLike>(lvs: T[]): DeletionPlan<T> {
  const corbeille = lvs.filter((lv) => !lv.numero && lv.statut !== "signee");
  const annulee = lvs.filter((lv) => lv.numero && lv.statut !== "signee" && lv.statut !== "annulee");
  const signee = lvs.filter((lv) => lv.statut === "signee");
  const parts: string[] = [];
  if (corbeille.length) parts.push(`${plur(corbeille.length, "brouillon", "brouillons")} → corbeille`);
  if (annulee.length) parts.push(`${plur(annulee.length, "lettre", "lettres")} → annulée${annulee.length > 1 ? "s" : ""}`);
  let text = parts.join(", ") || "Aucune lettre supprimable dans la sélection.";
  if (signee.length) text += ` (${plur(signee.length, "lettre signée non modifiée", "lettres signées non modifiées")})`;
  return { corbeille, annulee, signee, text, needsMotif: annulee.length > 0, actionable: corbeille.length + annulee.length > 0 };
}

/** Résultat de rpcLvSupprimerLot -> message de confirmation. */
export function deletionDoneText(res: { corbeille?: number; annulee?: number; ignore_signee?: number } | null | undefined): string {
  const done: string[] = [];
  if (res?.corbeille) done.push(plur(res.corbeille, "brouillon mis à la corbeille", "brouillons mis à la corbeille"));
  if (res?.annulee) done.push(plur(res.annulee, "lettre annulée", "lettres annulées"));
  if (res?.ignore_signee) done.push(plur(res.ignore_signee, "lettre signée non modifiée", "lettres signées non modifiées"));
  return done.length ? done.join(", ") + "." : "Rien à supprimer.";
}

export type MesLvFilter = "a-signer" | "signees" | "corbeille";

/** Liste principale : non signées (ou signées sous le filtre), annulées masquées, 60 max. */
export function rowsForFilter<T extends LvLike>(data: T[], filter: Exclude<MesLvFilter, "corbeille">): T[] {
  return data
    .filter((lv) => lv.statut !== "annulee")
    .filter((lv) => (filter === "signees" ? lv.statut === "signee" : lv.statut !== "signee"))
    .slice(0, 60);
}
