import { Ellipsis } from "lucide-react";
import { useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { Tabs, TabsItem } from "@/components/ui/tabs";
import { ONGLETS_SANS_PASTILLE, ONGLETS_TAILLES } from "@/lib/tabs-style";
import { cn } from "@/lib/utils";
import { MoreDrawer } from "./more-drawer";
import { BOTTOM_BAR, BOTTOM_BAR_MORE, getRoute } from "../routes";
import { useViewMode } from "../view-mode";

/**
 * Barre du bas (mobile, < 768 px), modèle de Manu (rétabli le 08/12/2026, nuit,
 * après la variante « libellé sous chaque icône » non demandée) : onglets @fluid,
 * onglet ACTIF = icône + libellé sur la même ligne, en orange, semi-gras, sans
 * pastille ; onglets INACTIFS = icône seule, grise (nom accessible conservé).
 * Tailles partagées avec la bascule Chauffeur / Bureau (ONGLETS_TAILLES) : icône
 * 24 px, libellé 16 px. Chauffeur : Bon, Liste, Documents, Réglages ; bureau :
 * 3 raccourcis + « Plus » (menu complet).
 */
export function BottomBar() {
  const { mode } = useViewMode();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [moreOpen, setMoreOpen] = useState(false);
  const items = BOTTOM_BAR[mode];
  const withMore = BOTTOM_BAR_MORE[mode];
  const current = pathname.replace(/^\//, "");
  const found = items.findIndex((id) => id === current);
  const moreIndex = items.length;

  return (
    // Barre ACTIVE même sous un panneau du bas (Manu 09/12/2026 : « Le menu doit rester
    // cliquable ! ») : la modale du panneau rend la page inerte (aria-hidden sur tout ce qui
    // n'est pas aria-live, pointer-events none sur body). aria-live="off" (aucune annonce) la
    // garde lisible aux lecteurs d'écran, pointer-events-auto la garde touchable.
    <nav
      aria-label="Navigation rapide"
      aria-live="off"
      className={cn(
        "pointer-events-auto fixed inset-x-0 bottom-0 z-[var(--z-sticky,30)] border-t bg-surface-3 px-2 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] md:hidden in-data-[clavier=ouvert]:hidden",
        ONGLETS_SANS_PASTILLE,
        ONGLETS_TAILLES,
      )}
    >
      <Tabs
        activeLabel
        aria-label="Sections"
        className="w-full justify-between"
        selectedIndex={found === -1 ? (withMore ? moreIndex : -1) : found}
        onSelect={(i) => {
          const id = items[i];
          if (id) void navigate(`/${id}`);
        }}
      >
        {items.map((id, i) => {
          const r = getRoute(id);
          return <TabsItem key={id} index={i} icon={r.icon} label={r.shortLabel ?? r.label} />;
        })}
        {/* onClick (et non onSelect) : « Plus » reste sélectionné sur les sections
            du menu, un 2e appui doit quand même rouvrir le menu. */}
        {withMore && <TabsItem index={moreIndex} icon={Ellipsis} label="Plus" aria-haspopup="dialog" onClick={() => setMoreOpen(true)} />}
      </Tabs>
      {withMore && <MoreDrawer open={moreOpen} onOpenChange={setMoreOpen} />}
    </nav>
  );
}
