/**
 * BOUTON SECONDAIRE (brique unique, uniformisation visible du 09/12/2026) : même forme
 * que le bouton principal (contour, 48 px, texte 16 semi-moyen), en gris : contour
 * 1 px --border, texte couleur du texte. Le gris plein (« secondary » du registre)
 * ressemblait à un bouton désactivé ; il n'est plus utilisé dans les écrans.
 */
import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function SecondaryButton({ className, ...props }: Omit<ComponentProps<typeof Button>, "variant">) {
  return <Button {...props} variant="tertiary" className={cn("btn-secondaire min-h-12 font-medium [&_svg]:!size-5", className)} />;
}
