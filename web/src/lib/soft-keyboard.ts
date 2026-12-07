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
 * Retour des barres différé de 350 ms (sinon Safari avale le toucher sur un
 * bouton, voir plus bas) ; champ retiré du DOM avec le focus : vérifié toutes
 * les 500 ms tant que les barres sont masquées.
 * Signal posé sur <html data-clavier="ouvert"> ; les barres ont
 * `in-data-[clavier=ouvert]:hidden`.
 */

/** Rétrécissement de la zone visible (px) au-delà duquel le clavier est ouvert. */
export const CLAVIER_SEUIL = 120;

/** Délai de retour des barres après la sortie d'un champ (voir focusout). */
export const RETOUR_BARRES_MS = 350;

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
    let retour: ReturnType<typeof setTimeout> | undefined;
    let veille: ReturnType<typeof setInterval> | undefined;
    const retrecissement = () => (vv ? Math.max(0, window.innerHeight - vv.height) : 0);
    const etat = () => {
      const champ = isEditableOutsideDialog(document.activeElement);
      if (!champ) vuOuvert = false;
      else if (retrecissement() >= CLAVIER_SEUIL) vuOuvert = true;
      return clavierOuvert({ mobile: mq.matches, champ, retrecissement: retrecissement(), vuOuvert });
    };
    const poser = () => {
      clearTimeout(retour);
      retour = undefined;
      root.dataset.clavier = "ouvert";
      // Champ retiré du DOM pendant qu'il a le focus (aucun focusout) : vérifié ici.
      veille ??= setInterval(update, 500);
    };
    const retirer = () => {
      delete root.dataset.clavier;
      clearInterval(veille);
      veille = undefined;
    };
    /*
     * Masquage IMMÉDIAT, retour DIFFÉRÉ (RETOUR_BARRES_MS). Toucher un bouton
     * pendant la saisie déplace le focus : si les barres réapparaissaient
     * aussitôt, Safari (iOS) verrait un changement de contenu pendant le toucher
     * et n'enverrait pas le clic (bouton « mort »). Il surveille les minuteurs
     * posés pendant le toucher jusqu'à ~250 ms : on attend au-delà, puis on
     * réévalue.
     */
    function update() {
      if (etat()) return poser();
      if (root.dataset.clavier !== "ouvert" || retour) return;
      retour = setTimeout(() => {
        retour = undefined;
        if (etat()) poser();
        else retirer();
      }, RETOUR_BARRES_MS);
    }
    // Évènements de focus : l'élément actif n'est fiable qu'après coup (WebKit).
    const apres = () => void setTimeout(update, 0);
    document.addEventListener("focusin", apres);
    document.addEventListener("focusout", apres);
    vv?.addEventListener("resize", update);
    mq.addEventListener("change", update);
    update();
    return () => {
      document.removeEventListener("focusin", apres);
      document.removeEventListener("focusout", apres);
      vv?.removeEventListener("resize", update);
      mq.removeEventListener("change", update);
      clearTimeout(retour);
      retirer();
    };
  }, [mobileQuery]);
}
