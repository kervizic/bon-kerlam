/**
 * Notifications (décision Manu : toasts Sonner à la place des alert() et de
 * showToast() de front/). Messages en langage métier : on n'affiche JAMAIS
 * `err.message` brut seul ; le détail technique, s'il est utile, passe en
 * description sous un message compréhensible.
 */
import { toast } from "sonner";

/** Durée du toast « Supprimé · Annuler » : le temps de réagir sur le terrain. */
export const UNDO_TOAST_MS = 8000;

export function notifySuccess(message: string, description?: string): void {
  toast.success(message, { description });
}

export function notifyInfo(message: string, description?: string): void {
  toast(message, { description });
}

/**
 * Erreur métier : `message` dit ce qui n'a pas marché et quoi faire
 * (« Photo non envoyée : elle repartira au retour du réseau. »).
 */
export function notifyError(message: string, options: { description?: string; id?: string } = {}): void {
  toast.error(message, { description: options.description, id: options.id, duration: 8000 });
}

/**
 * « Supprimé · Annuler » (glisser pour supprimer, corbeille) : `onUndo` est
 * appelé si l'utilisateur touche « Annuler » avant la fin du délai.
 */
export function notifyDeleted(
  /** Message complet, accordé : « Ligne supprimée », « Tour supprimé ». */
  message: string,
  onUndo: () => void | Promise<void>,
  options: { duration?: number } = {},
): string | number {
  return toast(message, {
    duration: options.duration ?? UNDO_TOAST_MS,
    action: {
      label: "Annuler",
      onClick: () => {
        void onUndo();
      },
    },
  });
}
