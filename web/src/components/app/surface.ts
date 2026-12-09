/**
 * Surfaces (uniformisation visible du 09/12/2026) : UNE carte, UNE ligne de liste.
 * Même arrondi (rounded-xl), même bord (1 px --border), même fond (bg-card), mêmes
 * marges intérieures ; pas d'ombre, pas de barre de couleur sur un côté.
 */
/** Carte (bloc de contenu, tuile, fiche dans une liste de formulaires). */
export const CARTE = "rounded-xl border bg-card p-4";
/** Ligne de liste (lettres, fiches, documents, alertes) : marges intérieures de la ligne. */
export const LIGNE = "rounded-xl border bg-card";
export const LIGNE_INTERIEUR = "px-4 py-3";
/** Pile verticale d'une page : même espacement entre les blocs partout. */
export const PILE_PAGE = "flex flex-col gap-4";
