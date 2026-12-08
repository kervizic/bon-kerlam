/**
 * Une seule manière d'« ajouter » (Manu 08/12/2026, passe impeccable) : texte et
 * « + » orange du bouton « Signer » (--brand-outline, ≥ 4,5:1 sur fond clair et
 * sombre), sans contour ni fond au repos, fond très léger seulement à l'appui,
 * zone tactile 48 px. Jamais un bouton principal. Composition du Button @fluid.
 */
import { Plus } from "lucide-react";
import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const ADD_TEXT_CLASS = cn(
  "min-h-12 px-3 font-medium text-[color:var(--brand-outline)]",
  "hover:bg-transparent hover:text-[color:var(--brand-outline)] active:bg-[color-mix(in_oklab,var(--brand-outline)_10%,transparent)]",
  "[&_svg]:text-[color:var(--brand-outline)]",
);

export function AddTextButton({ className, ...props }: Omit<ComponentProps<typeof Button>, "variant" | "leadingIcon">) {
  return <Button {...props} variant="ghost" leadingIcon={Plus} className={cn(ADD_TEXT_CLASS, className)} />;
}
