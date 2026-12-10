import { useLocation } from "react-router";
import { Logo } from "@/components/app/logo";
import { MenuLien } from "@/components/app/menu-lien";
import { ONGLETS_SANS_PASTILLE, ONGLETS_TAILLES } from "@/lib/tabs-style";
import { routesForMode } from "../routes";
import { useViewMode } from "../view-mode";
import { ModeSwitch } from "./mode-switch";

/**
 * En-tête. Ordinateur (Manu 09/12/2026) : logo et menus en haut à GAUCHE, bascule Chauffeur /
 * Bureau en haut à DROITE, en vue chauffeur comme en vue bureau. Téléphone (inchangé) : logo à
 * gauche, bascule à droite ; les menus sont dans la barre du bas.
 */
export function TopBar() {
  const { mode } = useViewMode();
  const { pathname } = useLocation();
  const courant = pathname.replace(/^\//, "").split("/")[0];
  return (
    <header className="sticky top-0 z-[var(--z-sticky,30)] flex h-[calc(3.5rem+env(safe-area-inset-top))] shrink-0 items-center gap-2 border-b bg-surface-3 px-3 pt-[env(safe-area-inset-top)] md:gap-6 md:px-6">
      <Logo className="text-2xl" />
      <nav aria-label={mode === "bureau" ? "Menus bureau" : "Menus chauffeur"} className="hidden md:block">
        <ul className="flex items-center gap-1">
          {routesForMode(mode).map((r) => {
            return (
              <li key={r.id}>
                <MenuLien to={`/${r.id}`} icon={r.icon} actif={courant === r.id}>
                  {r.label}
                </MenuLien>
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="ml-auto flex items-center gap-2">
        {/* Bascule Chauffeur / Bureau en haut à droite (téléphone et ordinateur). Manu + impeccable
            08/12/2026 : plus de pastille grise, même fond que la barre ; vue active = icône + libellé
            orange, l'autre = icône grise. */}
        <ModeSwitch className={`${ONGLETS_SANS_PASTILLE} ${ONGLETS_TAILLES}`} />
      </div>
    </header>
  );
}
