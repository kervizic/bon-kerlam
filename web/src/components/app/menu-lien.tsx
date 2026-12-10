/**
 * LIEN DE MENU de la barre du haut (ordinateur). Charte (Manu 10/12/2026 : « On affiche les logo
 * de tout et le texte du menu ouvert ? ») : même règle que la barre du bas et la bascule de vue.
 * - menu inactif : icône seule, grise, 24 px, cible de 48 px ; nom au survol (title) et pour les
 *   lecteurs d'écran ;
 * - menu ouvert : icône + libellé sur la même ligne, en orange.
 */
import type { LucideIcon } from "lucide-react";
import { NavLink } from "react-router";
import { cn } from "@/lib/utils";

export function MenuLien({ to, icon: Icone, actif, children }: { to: string; icon: LucideIcon; actif: boolean; children: string }) {
  return (
    <NavLink
      to={to}
      aria-current={actif ? "page" : undefined}
      title={actif ? undefined : children}
      className={cn(
        "flex min-h-12 min-w-12 items-center justify-center gap-2 rounded-lg text-[length:var(--fs-body)] outline-none hover:bg-hover focus-visible:ring-1 focus-visible:ring-[color:var(--focus-ring)]",
        actif ? "px-3 font-semibold text-[color:var(--brand-outline)]" : "text-muted-foreground hover:text-foreground",
      )}
    >
      <Icone className="size-6 shrink-0" aria-hidden="true" />
      <span className={actif ? undefined : "sr-only"}>{children}</span>
    </NavLink>
  );
}
