import { Ellipsis } from "lucide-react";
import { useState } from "react";
import { MoreDrawer } from "./more-drawer";
import { useLocation, useNavigate } from "react-router";
import { Tabs, TabsItem } from "@/components/ui/tabs";
import { BOTTOM_BAR, getRoute } from "../routes";
import { useViewMode } from "../view-mode";
import { cn } from "@/lib/utils";

/**
 * Barre du bas (mobile, < 768 px) - PROVISOIRE : simple composant d'onglets @fluid
 * en attendant l'arbitrage de Manu sur la barre du bas définitive (sans équivalent
 * standard). 3 raccourcis du mode + « Plus » qui ouvre le menu complet (tiroir).
 */
export function BottomBar() {
  const { mode } = useViewMode();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [moreOpen, setMoreOpen] = useState(false);
  const items = BOTTOM_BAR[mode];
  const current = pathname.replace(/^\//, "");
  const found = items.findIndex((id) => id === current);
  const moreIndex = items.length;

  return (
    <nav
      aria-label="Navigation rapide"
      className={cn(
        "fixed inset-x-0 bottom-0 z-[var(--z-sticky,30)] border-t bg-surface-3 px-2 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] md:hidden in-data-[clavier=ouvert]:hidden",
        // Impeccable (Manu 08/12/2026) : plus de pastille derrière l'onglet actif,
        // même fond que la barre ; actif = icône + libellé orange (--brand-outline),
        // libellé visible en semi-gras (second repère, pas la couleur seule) ;
        // libellés à 12 px (rôle « micro » de l'échelle).
        "[--fs-body:var(--fs-micro,12px)] [--lh-body:var(--lh-micro,16px)]",
        "[&_.bg-active]:!bg-transparent",
        "[&_[role=tab][aria-selected=true]_*]:!text-[color:var(--brand-outline)]",
      )}
    >
      <Tabs
        activeLabel
        className="w-full justify-between"
        selectedIndex={found === -1 ? moreIndex : found}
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
        <TabsItem index={moreIndex} icon={Ellipsis} label="Plus" aria-haspopup="dialog" onClick={() => setMoreOpen(true)} />
      </Tabs>
      <MoreDrawer open={moreOpen} onOpenChange={setMoreOpen} />
    </nav>
  );
}
