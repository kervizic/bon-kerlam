/**
 * Boutons principaux (marque). Règle de Manu du 06/12/2026 : contour orange,
 * plus aucun fond orange plein. Composition du Button @fluid : le registre
 * n'est pas modifié. Marqueur `btn-principal` (tests, repérage).
 */
import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type BrandButtonProps = Omit<ComponentProps<typeof Button>, "variant">;

/**
 * Règle des boutons (Manu 06/12/2026, remplace l'orange plein) : TOUT bouton
 * principal est en contour, bord ET texte (et icône) de la même couleur
 * --brand-outline, fond de la surface, léger fond orangé au survol / appui ;
 * désactivé : gris lisible (pas d'opacité). Composition du Button @fluid.
 */
const OUTLINE = cn(
  "btn-principal border-2 border-[color:var(--brand-outline)] bg-card font-medium text-[color:var(--brand-outline)]",
  "hover:bg-[color-mix(in_oklab,var(--brand-outline)_10%,var(--card))] active:bg-[color-mix(in_oklab,var(--brand-outline)_14%,var(--card))]",
  "disabled:not-aria-busy:opacity-100 disabled:border-border disabled:bg-muted disabled:text-muted-foreground",
);

export function BrandButton({ className, ...props }: BrandButtonProps) {
  return <Button {...props} variant="ghost" className={cn(OUTLINE, className)} />;
}

/** Bouton de création en tête de liste : même contour, pleine largeur sous 900 px. */
export function BrandOutlineButton({ className, ...props }: BrandButtonProps) {
  return <BrandButton {...props} className={cn("btn-create w-full min-[900px]:w-auto", className)} />;
}
