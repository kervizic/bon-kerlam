/**
 * Onglets @fluid sans pastille (Manu + impeccable, 08/12/2026) : même traitement
 * que la barre du bas et la bascule Chauffeur / Bureau. Onglet actif = texte
 * (et icône) orange --brand-outline ET semi-gras (deux repères, pas la couleur
 * seule) ; plus de fond gris derrière l'actif ni au survol.
 */
export const ONGLETS_SANS_PASTILLE =
  "[&_.bg-active]:!bg-transparent [&_[role=tab][aria-selected=true]_*]:!text-[color:var(--brand-outline)] [&_[role=tab][aria-selected=true]]:!text-[color:var(--brand-outline)] [&_[role=tab][aria-selected=true]]:font-semibold";
