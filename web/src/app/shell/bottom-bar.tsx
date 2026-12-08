import { Ellipsis, type LucideIcon } from "lucide-react";
import { useState, type ComponentPropsWithoutRef } from "react";
import { Link, useLocation } from "react-router";
import { MoreDrawer } from "./more-drawer";
import { BOTTOM_BAR, BOTTOM_BAR_MORE, getRoute } from "../routes";
import { useViewMode } from "../view-mode";
import { cn } from "@/lib/utils";

/**
 * Barre du bas (mobile, < 768 px). Retouches Manu + impeccable du 08/12/2026 :
 * - libellé SOUS chaque icône (pas seulement l'actif) : avec 4 onglets il y a la
 *   place, et une icône seule (liste, roue dentée) se devine mal ;
 * - libellés à 14 px (rôle « caption », plancher du texte secondaire), icônes
 *   24 px ; pas 16 : la barre est un repère, pas du texte à lire, elle doit
 *   rester plus calme que le contenu ;
 * - pas de pastille : actif = icône + libellé orange (--brand-outline) ET
 *   semi-gras (second repère, pas la couleur seule) ; inactif = gris lisible.
 * Liens de navigation (aria-current), et non onglets : chaque entrée change de page.
 * Chauffeur : Bon, Liste, Documents, Réglages. Bureau : 3 raccourcis + « Plus ».
 */
export function BottomBar() {
  const { mode } = useViewMode();
  const { pathname } = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);
  const items = BOTTOM_BAR[mode];
  const withMore = BOTTOM_BAR_MORE[mode];
  const current = pathname.replace(/^\//, "");
  const inBar = items.some((id) => id === current);

  return (
    <nav
      aria-label="Navigation rapide"
      className="fixed inset-x-0 bottom-0 z-[var(--z-sticky,30)] border-t bg-surface-3 px-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] md:hidden in-data-[clavier=ouvert]:hidden"
    >
      <ul className="flex">
        {items.map((id) => {
          const r = getRoute(id);
          return (
            <li key={id} className="min-w-0 flex-1">
              <BarItem to={`/${id}`} icon={r.icon} label={r.shortLabel ?? r.label} active={current === id} />
            </li>
          );
        })}
        {withMore && (
          <li className="min-w-0 flex-1">
            {/* Actif sur les sections du menu ; un 2e appui rouvre quand même le menu. */}
            <BarItem as="button" icon={Ellipsis} label="Plus" active={!inBar} aria-haspopup="dialog" onClick={() => setMoreOpen(true)} />
          </li>
        )}
      </ul>
      {withMore && <MoreDrawer open={moreOpen} onOpenChange={setMoreOpen} />}
    </nav>
  );
}

const ITEM =
  "flex min-h-14 w-full flex-col items-center justify-center gap-0.5 rounded-lg px-1 pt-1.5 pb-1 outline-none transition-colors [-webkit-tap-highlight-color:transparent] focus-visible:ring-2 focus-visible:ring-[color:var(--focus-ring)]";

type BarItemProps = { icon: LucideIcon; label: string; active: boolean } & (
  | ({ as?: "link"; to: string } & Omit<ComponentPropsWithoutRef<typeof Link>, "to" | "className">)
  | ({ as: "button" } & Omit<ComponentPropsWithoutRef<"button">, "className">)
);

function BarItem(props: BarItemProps) {
  const { icon: Icon, label, active } = props;
  const look = cn(ITEM, active ? "font-semibold text-[color:var(--brand-outline)]" : "text-muted-foreground");
  const content = (
    <>
      <Icon className="size-6 shrink-0" strokeWidth={active ? 2.25 : 1.75} aria-hidden="true" />
      <span className="max-w-full truncate text-[length:var(--fs-caption,14px)] leading-[18px]">{label}</span>
    </>
  );
  if (props.as === "button") {
    const { as: _as, icon: _i, label: _l, active: _a, ...rest } = props;
    return (
      <button type="button" {...rest} className={look}>
        {content}
      </button>
    );
  }
  const { as: _as, icon: _i, label: _l, active: _a, to, ...rest } = props;
  return (
    <Link to={to} {...rest} aria-current={active ? "page" : undefined} className={look}>
      {content}
    </Link>
  );
}
