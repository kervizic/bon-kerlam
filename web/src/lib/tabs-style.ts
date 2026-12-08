/**
 * Onglets @fluid sans pastille (Manu + impeccable, 08/12/2026) : même traitement
 * que la barre du bas et la bascule Chauffeur / Bureau. Onglet actif = texte
 * (et icône) orange --brand-outline ET semi-gras (deux repères, pas la couleur
 * seule) ; plus de fond gris derrière l'actif ni au survol.
 */
export const ONGLETS_SANS_PASTILLE =
  "[&_.bg-active]:!bg-transparent [&_[role=tab][aria-selected=true]_*]:!text-[color:var(--brand-outline)] [&_[role=tab][aria-selected=true]]:!text-[color:var(--brand-outline)] [&_[role=tab][aria-selected=true]]:font-semibold";

/**
 * Barre du bas ET bascule Chauffeur / Bureau de l'en-tête (Manu 08/12/2026, nuit) :
 * mêmes jetons (styles/brand.css) pour qu'ils ne divergent plus. Icône nettement
 * plus grande que le texte (--onglet-icone 24 px), libellé de l'onglet actif =
 * --onglet-texte (16 px, taille du texte courant), même graisse (semi-gras).
 */
export const ONGLETS_TAILLES =
  "[&_[role=tab]>svg]:!size-[var(--onglet-icone)] [&_[role=tab]_span]:!text-[length:var(--onglet-texte)] [&_[role=tab]_span]:!leading-[var(--onglet-texte-lh)]";
