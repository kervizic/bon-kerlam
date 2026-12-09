/**
 * Indice du glisser (Manu 09/12/2026) : la première ligne d'une liste à glisser fait un
 * petit sursaut à CHAQUE ouverture de la liste TANT QUE la personne n'a jamais réussi
 * un glisser sur cet appareil ; dès le premier glisser réussi (n'importe quelle liste),
 * plus jamais. Stockage local protégé (navigation privée, quota) : en cas d'erreur, on
 * considère que rien n'est mémorisé.
 */
export const CLE_GLISSER_REUSSI = "kerlam.glisser-reussi";

export function glisserDejaReussi(): boolean {
  try {
    return localStorage.getItem(CLE_GLISSER_REUSSI) === "1";
  } catch {
    return false;
  }
}

export function noterGlisserReussi(): void {
  try {
    localStorage.setItem(CLE_GLISSER_REUSSI, "1");
  } catch {
    /* stockage indisponible : l'indice continuera d'être rejoué, sans gravité */
  }
}

/** Une saisie est en cours (champ focalisé) : pas de sursaut. */
export function saisieEnCours(doc: Document = document): boolean {
  const a = doc.activeElement as HTMLElement | null;
  return !!a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
}
