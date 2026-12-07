import { useEffect } from "react";

/**
 * Clavier logiciel ouvert (mobile) : les barres fixes du bas (navigation et
 * action principale) sont MASQUÉES (retour Manu 07/12/2026 : « Signer remonte
 * au-dessus du clavier »).
 *
 * Cause : sur iPhone, le clavier réduit la zone VISIBLE (window.visualViewport)
 * sans réduire la fenêtre de mise en page ; Safari fait défiler celle-ci, et un
 * élément `position: fixed; bottom: 0` reste collé au bas de la FENÊTRE, donc se
 * retrouve au milieu de l'écran, avec de la page dessous puis le clavier.
 *
 * Détection : focus dans un champ éditable de la page (hors tiroir / fiche :
 * `[role=dialog]`), sur mobile seulement. Le focus suffit (masquage immédiat,
 * avant même l'animation du clavier) ; si la zone visible a rétréci puis
 * retrouvé sa hauteur alors que le focus reste (clavier fermé par Android ou
 * un clavier physique), les barres reviennent. Les barres gardent leur place
 * réservée en bas de page : aucun saut de mise en page, aucun focus déplacé.
 * Signal posé sur <html data-clavier="ouvert"> ; les barres ont
 * `in-data-[clavier=ouvert]:hidden`.
 */

/** Rétrécissement de la zone visible (px) au-delà duquel le clavier est ouvert. */
export const CLAVIER_SEUIL = 120;

const NON_TEXTE = new Set(["button", "checkbox", "radio", "range", "file", "color", "submit", "reset", "image", "hidden"]);

/** Champ qui ouvre un clavier (ou la roue de sélection d'iOS), hors tiroir. */
export function isEditableOutsideDialog(el: Element | null): boolean {
  if (!el || !(el instanceof HTMLElement)) return false;
  if (el.closest('[role="dialog"],[role="alertdialog"]')) return false;
  if (el.isContentEditable) return true;
  const tag = el.tagName;
  if (tag === "TEXTAREA" || tag === "SELECT") return !(el as HTMLTextAreaElement).disabled;
  if (tag === "INPUT") {
    const input = el as HTMLInputElement;
    return !input.disabled && !input.readOnly && !NON_TEXTE.has(input.type);
  }
  return false;
}

export interface ClavierEtat {
  mobile: boolean;
  /** Focus dans un champ éditable de la page. */
  champ: boolean;
  /** Rétrécissement actuel de la zone visible (px). */
  retrecissement: number;
  /** Un rétrécissement net a été vu depuis la prise de focus. */
  vuOuvert: boolean;
}

export function clavierOuvert(e: ClavierEtat): boolean {
  if (!e.mobile || !e.champ) return false;
  // Clavier vu ouvert puis refermé alors que le focus reste : barres de retour.
  if (e.vuOuvert && e.retrecissement < CLAVIER_SEUIL) return false;
  return true;
}

/** Pose / retire <html data-clavier="ouvert">. À monter une fois (coquille). */
export function useSoftKeyboardFlag(mobileQuery = "(max-width: 767.98px)"): void {
  useEffect(() => {
    if (typeof window === "undefined") return;
    const root = document.documentElement;
    const mq = window.matchMedia(mobileQuery);
    const vv = window.visualViewport;
    let vuOuvert = false;
    const retrecissement = () => (vv ? Math.max(0, window.innerHeight - vv.height) : 0);
    const update = () => {
      const champ = isEditableOutsideDialog(document.activeElement);
      if (!champ) vuOuvert = false;
      else if (retrecissement() >= CLAVIER_SEUIL) vuOuvert = true;
      const ouvert = clavierOuvert({ mobile: mq.matches, champ, retrecissement: retrecissement(), vuOuvert });
      if (ouvert) root.dataset.clavier = "ouvert";
      else delete root.dataset.clavier;
    };
    // focusout : l'élément suivant n'est connu qu'après coup.
    const later = () => setTimeout(update, 0);
    document.addEventListener("focusin", update);
    document.addEventListener("focusout", later);
    vv?.addEventListener("resize", update);
    mq.addEventListener("change", update);
    update();
    return () => {
      document.removeEventListener("focusin", update);
      document.removeEventListener("focusout", later);
      vv?.removeEventListener("resize", update);
      mq.removeEventListener("change", update);
      delete root.dataset.clavier;
    };
  }, [mobileQuery]);
}
