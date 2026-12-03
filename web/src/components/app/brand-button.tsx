/**
 * Bouton « marque » (décision Manu) : action principale d'un écran, fond orange
 * #FD8008 (--brand), texte anthracite (--brand-foreground, JAMAIS blanc),
 * survol / pressé --brand-strong. Composition du Button @fluid (variante
 * « primary » + classe `btn-brand`, cf. src/styles/brand.css) : le fichier du
 * registre n'est pas modifié. Une seule action « marque » par écran.
 */
import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type BrandButtonProps = Omit<ComponentProps<typeof Button>, "variant">;

export function BrandButton({ className, ...props }: BrandButtonProps) {
  return <Button {...props} variant="primary" className={cn("btn-brand text-brand-foreground", className)} />;
}
