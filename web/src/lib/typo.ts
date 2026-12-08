/**
 * Rôles typographiques de l'appli (impeccable, Manu 08/12/2026) : un même rôle =
 * une même taille partout, chauffeur ET bureau. Les tailles viennent de l'échelle
 * unique de styles/tokens.css (--fs-*), aussi lue par les composants @fluid.
 *
 * | rôle                  | taille / graisse | exemples                                  |
 * |-----------------------|------------------|-------------------------------------------|
 * | titrePage             | 24 / 600         | « Aujourd'hui », « Clients »              |
 * | titreSection          | 18 / 600         | « Fiche du bon », « Tours », « Synthèse » |
 * | titreCarte            | 16 / 600         | « Tour n°1 », « Aller », « Horaires »     |
 * | libellé de champ      | 16 / 600         | « Date », « Chargement » (FormField)      |
 * | texte, bouton, action | 16 / 400–500     | valeurs, « Terminer », « Ajouter un tour »|
 * | intertitreListe       | 14 / 600         | groupes d'une liste (fiche lieu)          |
 * | secondaire            | 14 / 400         | aides, statuts, méta                      |
 * | micro                 | 12 / 500–600     | pastilles, libellés de la barre du bas    |
 */
export const TYPO = {
  titrePage: "text-[length:var(--fs-display,24px)] leading-[var(--lh-display,30px)] font-semibold",
  titreSection: "text-[length:var(--fs-title,18px)] leading-[var(--lh-title,24px)] font-semibold",
  titreCarte: "text-[length:var(--fs-subtitle,16px)] leading-[var(--lh-subtitle,22px)] font-semibold",
  intertitreListe: "text-[length:var(--fs-caption,14px)] leading-[var(--lh-caption,20px)] font-semibold",
  secondaire: "text-[length:var(--fs-caption,14px)] leading-[var(--lh-caption,20px)] text-muted-foreground",
} as const;
