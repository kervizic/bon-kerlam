/**
 * ACTION EN TEXTE (brique unique, Manu + skill impeccable 09/12/2026) : « + Ajouter un
 * tour », « Replier », « Modifier », « Détails », « Inverser », « Changer de type »…
 * Texte orange du bouton « Signer » (--brand-outline, ≥ 4,5:1 clair et sombre), sans
 * contour ni fond au repos, fond très léger à l'appui, cible 48 px. Variante « danger »
 * (rouge) pour les actions destructives en texte (« Retirer le verso », « Arrêter »).
 * Modifier ce fichier modifie toutes les actions en texte de l'appli.
 */
import type { LucideIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const BASE = "min-h-12 px-3 font-medium";
const TON = {
  action: cn(
    "text-[color:var(--brand-outline)] hover:bg-transparent hover:text-[color:var(--brand-outline)]",
    "active:bg-[color-mix(in_oklab,var(--brand-outline)_10%,transparent)] [&_svg]:text-[color:var(--brand-outline)]",
  ),
  danger: "text-destructive hover:bg-transparent hover:text-destructive active:bg-destructive/10 [&_svg]:text-destructive",
} as const;

export type TextActionProps = Omit<ComponentProps<typeof Button>, "variant" | "leadingIcon" | "trailingIcon"> & {
  /** Icône devant le texte (ex. « + »). */
  icon?: LucideIcon;
  /** Icône après le texte (ex. chevron de « Replier »). */
  trailingIcon?: LucideIcon;
  tone?: keyof typeof TON;
};

export function TextAction({ icon, trailingIcon, tone = "action", className, ...props }: TextActionProps) {
  return <Button {...props} variant="ghost" leadingIcon={icon} trailingIcon={trailingIcon} className={cn(BASE, TON[tone], className)} />;
}
