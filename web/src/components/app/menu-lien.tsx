/**
 * LIEN DE MENU de la barre du haut (ordinateur, Manu 09/12/2026) : icône + libellé, 48 px ; menu
 * actif en orange semi-gras (même code couleur que la barre du bas et que la bascule de vue).
 */
import type { LucideIcon } from "lucide-react";
import { NavLink } from "react-router";
import { cn } from "@/lib/utils";

export function MenuLien({ to, icon: Icone, actif, children }: { to: string; icon: LucideIcon; actif: boolean; children: string }) {
  return (
    <NavLink
      to={to}
      aria-current={actif ? "page" : undefined}
      className={cn(
        "flex min-h-12 items-center gap-2 rounded-lg px-3 text-[length:var(--fs-body)] outline-none hover:bg-hover focus-visible:ring-1 focus-visible:ring-[color:var(--focus-ring)]",
        actif ? "font-semibold text-[color:var(--brand-outline)]" : "font-medium text-muted-foreground hover:text-foreground",
      )}
    >
      <Icone className="size-5 shrink-0" aria-hidden="true" />
      {children}
    </NavLink>
  );
}
