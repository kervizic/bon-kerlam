/**
 * BOUTON D'AJOUT du bureau (Manu 10/12/2026 : « les nouveau et ajouter sont tous diferant !!! on
 * peut uniformiser ») : une seule brique, une seule forme (bouton à contour, SANS « + »), un seul
 * tour de phrase : « Ajouter un camion », « Ajouter une personne »… Dans l'en-tête d'une section :
 * à droite du titre sur ordinateur, pleine largeur sous le titre sur téléphone.
 */
import type { ComponentProps } from "react";
import { BrandOutlineButton } from "@/components/app/brand-button";
import { cn } from "@/lib/utils";

export function AjouterButton({ className, children, ...props }: Omit<ComponentProps<typeof BrandOutlineButton>, "leadingIcon" | "children"> & { children: string }) {
  return (
    <BrandOutlineButton className={cn("w-full sm:w-auto", className)} {...props}>
      {children}
    </BrandOutlineButton>
  );
}
