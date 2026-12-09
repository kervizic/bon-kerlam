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

// Icône plus grande que le texte (règle de Manu) : 20 px devant un texte de 16 px.
const BASE = "min-h-12 px-3 font-medium [&_svg]:!size-5";
const TON = {
  action: cn(
    "text-[color:var(--brand-outline)] hover:bg-transparent hover:text-[color:var(--brand-outline)]",
    "active:bg-[color-mix(in_oklab,var(--brand-outline)_10%,transparent)] [&_svg]:text-[color:var(--brand-outline)]",
  ),
  danger: "text-destructive hover:bg-transparent hover:text-destructive active:bg-destructive/10 [&_svg]:text-destructive",
} as const;

export type TextActionProps = Omit<ComponentProps<typeof Button>, "variant" | "leadingIcon" | "trailingIcon"> & {
  /**
   * Icône DEVANT le texte, obligatoire (Manu 09/12/2026 : « Modifier il manque l'icône
   * devant aussi ») ; une seule position pour toutes les actions en texte, chevrons de
   * « Replier / Détails » compris.
   */
  icon: LucideIcon;
  tone?: keyof typeof TON;
};

export function TextAction({ icon, tone = "action", className, ...props }: TextActionProps) {
  return <Button {...props} variant="ghost" leadingIcon={icon} className={cn(BASE, TON[tone], className)} />;
}
