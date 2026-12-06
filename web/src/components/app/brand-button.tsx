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

/**
 * Bouton de création en tête de liste (Manu 06/12/2026) : style « contour »,
 * bord orange charte 2 px, fond de la surface, texte --brand-text (#9A4A00 en
 * clair ≈ 6,3:1 ; #FF9A3D en sombre ≈ 7:1), léger fond orangé au survol / appui,
 * anneau de focus conservé ; pleine largeur sous 900 px. Sans icône.
 */
export function BrandOutlineButton({ className, ...props }: BrandButtonProps) {
  return (
    <Button
      {...props}
      variant="ghost"
      className={cn(
        "w-full border-2 border-brand bg-card font-medium text-brand-text hover:bg-brand-subtle active:bg-brand-subtle min-[900px]:w-auto",
        className,
      )}
    />
  );
}
