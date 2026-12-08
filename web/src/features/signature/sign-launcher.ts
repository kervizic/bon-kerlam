/**
 * Point d'entrée de la signature, appelé par Mes lettres et Aujourd'hui.
 * L'écran de signature est branché à l'étape « Signature » ; d'ici là, un
 * abonné unique reçoit la demande (store minimal sans dépendance React).
 */
import type { LettreVoiture } from "@/lib/api/types";

type Handler = (lvs: LettreVoiture[]) => void;
let handler: Handler | null = null;

export function setSignHandler(h: Handler | null): void {
  handler = h;
}

/** Lance la signature des lettres données (choix du signataire, sur place / par mail). */
export function startSignature(lvs: LettreVoiture[]): boolean {
  if (!handler || lvs.length === 0) return false;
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
