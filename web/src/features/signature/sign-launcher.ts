/**
 * Point d'entrée de la signature, appelé par Mes lettres et Aujourd'hui.
 * L'écran de signature est branché à l'étape « Signature » ; d'ici là, un
 * abonné unique reçoit la demande (store minimal sans dépendance React).
 */
import type { LettreVoiture } from "@/lib/api/types";
import { notifyError } from "@/lib/notify";

type Handler = (lvs: LettreVoiture[]) => void;
let handler: Handler | null = null;

export function setSignHandler(h: Handler | null): void {
  handler = h;
}

/* ---------------------------------------------------------- garde-fous (13/12/2026) -- */
export interface ContexteSignature {
  /** E-mail du compte connecté (minuscules). */
  email: string | null;
  bureau: boolean;
}
let contexte: ContexteSignature = { email: null, bureau: false };
let saisiesEnAttente: (lvId: number) => number = () => 0;
export function fixerContexteSignature(c: ContexteSignature): void {
  contexte = { email: c.email ? c.email.trim().toLowerCase() : null, bureau: c.bureau };
}
/** Branché par le bon sur le téléphone : saisies pas encore parties pour une lettre. */
export function fixerSaisiesEnAttente(f: (lvId: number) => number): void {
  saisiesEnAttente = f;
}

/**
 * Raison de refuser l'envoi en signature, ou null (Manu 13/12/2026 : « Il peut valider sans
 * reseau. Pas envoyer en signature » ; « le bureau ne peut pas envoyer a signer un bon non
 * validé ! »). La base refuse aussi l'annulation ; l'envoi passe par le service de signature.
 */
export function refusSignature(
  lvs: Pick<LettreVoiture, "id" | "statut" | "owner_email">[],
  c: ContexteSignature,
  enLigne: boolean,
  enAttente: (lvId: number) => number,
): string | null {
  if (!enLigne) return "L'envoi en signature demande du réseau. Réessayez une fois connecté.";
  if (lvs.some((lv) => Number(lv.id) < 0 || enAttente(Number(lv.id)) > 0))
    return "Ce bon a des saisies pas encore enregistrées sur le serveur. Réessayez une fois connecté.";
  if (c.bureau && lvs.some((lv) => lv.statut === "en_cours" && String(lv.owner_email ?? "").toLowerCase() !== c.email))
    return "Ce bon est en cours chez le chauffeur : il ne peut être envoyé en signature qu'une fois validé.";
  return null;
}

/** Vrai si l'envoi en signature peut commencer ; sinon le message est affiché. */
export function signaturePossible(lvs: Pick<LettreVoiture, "id" | "statut" | "owner_email">[]): boolean {
  const refus = refusSignature(lvs, contexte, typeof navigator === "undefined" || navigator.onLine !== false, saisiesEnAttente);
  if (refus) notifyError(refus);
  return !refus;
}

/** Lance la signature des lettres données (choix du signataire, sur place / par mail). */
export function startSignature(lvs: LettreVoiture[]): boolean {
  if (!handler || lvs.length === 0) return false;
  if (!signaturePossible(lvs)) return true;
  handler(lvs);
  return true;
}

/**
 * Lettres dont l'état de signature vient de changer (envoi par e-mail, signature
 * sur place, annulation) : l'écran qui les affiche les RELIT aussitôt (incident
 * bêta du 08/12/2026 : lettre envoyée restée modifiable à l'écran).
 */
type Listener = (lvIds: number[]) => void;
const listeners = new Set<Listener>();

export function onSignatureChange(l: Listener): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function signalSignatureChange(lvIds: Array<number | string>): void {
  const ids = lvIds.map(Number);
  for (const l of listeners) l(ids);
}

/** Message après annulation, selon ce que le prestataire de signature a répondu. */
export function messageAnnulation(documenso: unknown): string {
  if (documenso === "injoignable")
    return "Demande annulée : le bon est revenu « à signer ». Le service de signature n'a pas répondu : si le client reçoit un lien, il doit l'ignorer.";
  if (documenso === "absent") return "Demande annulée : le bon est revenu « à signer » (le document de signature n'existait plus).";
  return "Demande annulée : le bon est revenu « à signer » ; rouvrez-le pour le corriger.";
}

/**
 * « Annuler la demande » (Manu 08/12/2026 : « prévoir d'annuler une signature qui a
 * planté ») : le worker supprime le document s'il existe et remet la lettre « à
 * signer » ; l'annulation LOCALE aboutit même si le service de signature ne répond
 * pas (il le dit). Chauffeur sur ses lettres, bureau sur toutes.
 */
export async function annulerDemandeSignature(lvIds: Array<number | string>): Promise<boolean> {
  const [{ confirm }, { loadData }, { notifyError, notifySuccess }] = await Promise.all([
    import("@/components/app/confirm"),
    import("@/lib/api/queries"),
    import("@/lib/notify"),
  ]);
  const ok = await confirm({
    title: "Annuler la demande de signature ?",
    description: "Le lien envoyé au client ne fonctionnera plus ; le bon revient « à signer » et peut être rouvert pour corriger.",
    confirmLabel: "Annuler la demande",
    destructive: true,
  });
  if (!ok) return false;
  try {
    const res = (await (await loadData()).workerSignatureCancel(lvIds)) as { documenso?: unknown };
    signalSignatureChange(lvIds);
    notifySuccess(messageAnnulation(res?.documenso));
    return true;
  } catch {
    notifyError("Annulation impossible pour le moment. Vérifiez le réseau puis réessayez.");
    return false;
  }
}
