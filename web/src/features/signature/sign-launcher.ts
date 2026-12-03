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
