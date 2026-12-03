/* swipe-actions.ts — gestes de ligne « à la iOS » (Mail / Messages) pour la
 * liste « Mes lettres de voiture » (beta.21).
 * Port TypeScript de la partie PURE de front/assets/swipe-actions.js (logique identique).
 *
 * NON PORTÉ (comportement non encore arbitré par Manu) : la partie DOM / gestes
 * de front/assets/swipe-actions.js, à savoir `attachSwipe(clip, content, panel,
 * { panelWidth, pointerCoarse })` (glissement tactile, seuil d'ouverture, retour
 * élastique, verrouillage d'axe) et `closeOpenSwipe()` (une seule ligne ouverte
 * à la fois).
 *
 * Norme iOS : on glisse la ligne VERS LA GAUCHE pour révéler, À DROITE de la
 * ligne, des actions. Ici : « Signer », « PDF », « Corbeille » (corbeille en
 * rouge, en dernier tout à droite). Un glissement long jusqu'au bout NE
 * déclenche AUCUNE action automatiquement (pas de suppression accidentelle).
 */

export type SwipeActionKey = "signer" | "pdf" | "corbeille";

export interface SwipeAction {
  key: SwipeActionKey;
  label: string;
  danger?: boolean;
}

/** Actions disponibles pour une lettre, dans l'ordre d'affichage (gauche→droite,
 *  la corbeille en dernier = la plus à droite). `signable` = la lettre peut être
 *  signée (ni déjà signée, ni déjà envoyée en signature). */
export function swipeActionsFor(
  lv: { statut?: string | null; [key: string]: unknown } | null | undefined,
  { signable }: { signable?: boolean } = {},
): SwipeAction[] {
  const actions: SwipeAction[] = [];
  const isSignee = lv && lv.statut === "signee";
  if (signable && !isSignee) actions.push({ key: "signer", label: "Signer" });
  actions.push({ key: "pdf", label: "PDF" });
  if (!isSignee) actions.push({ key: "corbeille", label: "Corbeille", danger: true });
  return actions;
}
