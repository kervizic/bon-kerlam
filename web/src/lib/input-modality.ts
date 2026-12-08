/**
 * Mode de saisie courant sur <html data-saisie="pointeur|clavier"> (Manu 08/12/2026,
 * « des fois c'est entouré en orange, des fois non ») : après un TOUCHER, l'onglet
 * touché gardait le focus et WebKit / Chromium le marquaient :focus-visible (focus
 * rendu par script), d'où l'anneau. Règle : l'anneau de focus n'apparaît qu'en
 * navigation au clavier. Les styles (tokens.css) masquent l'anneau tant que la
 * dernière saisie est un toucher / clic, sauf dans les champs de saisie.
 */
const NAV_KEYS = new Set(["Tab", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End", "PageUp", "PageDown"]);

function isEditable(t: EventTarget | null): boolean {
  return t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
}

export function startInputModality(root: HTMLElement = document.documentElement): () => void {
  root.dataset.saisie = "pointeur";
  const onPointer = () => {
    root.dataset.saisie = "pointeur";
  };
  const onKey = (e: KeyboardEvent) => {
    // Tab toujours ; flèches & co. seulement hors champ (déplacer le curseur d'un
    // champ n'est pas « naviguer au clavier »).
    if (e.key === "Tab" || (NAV_KEYS.has(e.key) && !isEditable(e.target))) root.dataset.saisie = "clavier";
  };
  window.addEventListener("pointerdown", onPointer, { capture: true, passive: true });
  window.addEventListener("keydown", onKey, { capture: true });
  return () => {
    window.removeEventListener("pointerdown", onPointer, { capture: true });
    window.removeEventListener("keydown", onKey, { capture: true });
  };
}
