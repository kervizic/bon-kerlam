/**
 * Noms accessibles ANGLAIS posés en dur par des composants du registre @fluid
 * (Combobox « Clear » / « Open » / « Selected », Dialog « Close », pastilles
 * « Remove … »). On ne modifie pas le registre : on les traduit dans le DOM dès
 * qu'ils apparaissent (observateur unique, attributs aria-label seulement).
 */
const EXACT: Record<string, string> = {
  Clear: "Effacer",
  Open: "Ouvrir la liste",
  Selected: "Sélectionné",
  Close: "Fermer",
};

export function translateLabel(label: string): string | null {
  if (label in EXACT) return EXACT[label]!;
  const m = /^Remove (.+)$/.exec(label);
  return m ? `Retirer ${m[1]}` : null;
}

function fix(root: ParentNode) {
  for (const el of Array.from(root.querySelectorAll<HTMLElement>("[aria-label]"))) {
    const fr = translateLabel(el.getAttribute("aria-label") ?? "");
    if (fr) el.setAttribute("aria-label", fr);
  }
  // « Close » écrit en texte masqué (sr-only) dans le Dialog du registre.
  for (const el of Array.from(root.querySelectorAll<HTMLElement>(".sr-only"))) {
    const fr = el.childElementCount === 0 ? translateLabel(el.textContent ?? "") : null;
    if (fr) el.textContent = fr;
  }
}

let started = false;
export function startRegistryLabelsFr(doc: Document = document): void {
  if (started || typeof MutationObserver === "undefined") return;
  started = true;
  fix(doc.body);
  // Une passe par image au plus (les listes animées ajoutent beaucoup de nœuds).
  let queued = false;
  new MutationObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      fix(doc.body);
    });
  }).observe(doc.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["aria-label"] });
}
