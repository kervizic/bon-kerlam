/**
 * ACTION EN ICÔNE (brique unique, Manu 09/12/2026) : icône seule à la taille de
 * référence (24 px, cf. tokens.css), cible 48 px, nom accessible = libellé (aussi en
 * info-bulle). Tons : neutre (gris), marque (orange, ex. partager), danger (rouge :
 * poubelle = annuler / supprimer). Modifier ce fichier modifie toutes les icônes
 * d'action de l'appli (hors visionneuse, qui a les siennes).
 */
import type { LucideIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const TON = { neutre: undefined, marque: "text-[color:var(--brand-outline)]", danger: "text-destructive" } as const;

export type IconActionProps = Omit<ComponentProps<typeof Button>, "variant" | "size" | "children" | "aria-label" | "title"> & {
  icon?: LucideIcon;
  /** Nom accessible et info-bulle. */
  label: string;
  tone?: keyof typeof TON;
  /** Avec asChild : l'élément rendu (ex. lien d'itinéraire), icône comprise. */
  children?: ReactNode;
};

export function IconAction({ icon: Icon, label, tone = "neutre", className, children, ...props }: IconActionProps) {
  return (
    <Button {...props} variant="ghost" size="icon" aria-label={label} title={label} className={cn(TON[tone], className)}>
      {children ?? (Icon ? <Icon /> : null)}
    </Button>
  );
}
