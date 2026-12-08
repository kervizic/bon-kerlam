/**
 * Ligne de lettre (carte) : case de sélection si signable, zone qui ouvre la
 * lettre, badge de statut. Actions Signer / PDF / Annuler :
 * - tactile : glisser la ligne vers la gauche (motion, seuil 40 %, retour
 *   élastique 0,35, aucune action automatique, une ligne ouverte à la fois,
 *   pas de geste depuis la case) + menu « Actions » ;
 * - ordinateur : petites icônes révélées au survol ou au focus.
 */
import { animate, motion, useMotionValue } from "motion/react";
import { EllipsisVertical, FileDown, PenLine, Ban } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DropdownContent, DropdownMenu, DropdownTrigger } from "@/components/ui/dropdown";
import { MenuItem } from "@/components/ui/menu-item";
import { swipeActionsFor, type SwipeActionKey } from "@/lib/logic/swipe-actions";
import { lvBadge } from "@/lib/logic/status-labels";
import { formatDateFr } from "@/lib/format";
import { spring } from "@/lib/springs";
import { cn } from "@/lib/utils";
import type { LettreVoiture } from "@/lib/api/types";

/** front/ swipe-actions.js : 84 px par action, ouverture au-delà de 40 %. */
export const SWIPE_ACTION_WIDTH = 84;
export const SWIPE_OPEN_RATIO = 0.4;

const ICONS = { signer: PenLine, pdf: FileDown, annuler: Ban } as const;
const LABELS = { signer: "Signer", pdf: "PDF", annuler: "Annuler" } as const;

/**
 * Statut d'une lettre en simple texte gris italique, sans couleur ni cadre
 * (Manu 06/12/2026, « épure au max »), sur les cartes ET dans le tableau. Rien
 * sur un brouillon : le titre le dit déjà (« Brouillon du JJ/MM - client »).
 */
export function LvStatusText({ lv, className }: { lv: Parameters<typeof lvBadge>[0]; className?: string }) {
  const badge = lvBadge(lv);
  if (badge.cls === "brouillon") return null;
  return <span className={cn("text-sm whitespace-nowrap text-muted-foreground italic", className)}>{badge.label}</span>;
}

interface LvRowProps {
  lv: LettreVoiture;
  title: string;
  /** Vue Bureau (mobile) : lignes « client » (2 lignes max) et « chauffeur · camion » ; date à côté du n°. */
  lines?: [string, string];
  signable: boolean;
  /** Il manque un champ obligatoire pour signer : « à compléter » (gris, discret). */
  aCompleter?: boolean;
  selected: boolean;
  onSelect?: (checked: boolean) => void;
  onOpen: () => void;
  onAction: (key: SwipeActionKey) => void;
  swipeEnabled: boolean;
  isOpen: boolean;
  onSwipeOpenChange: (open: boolean) => void;
}

export function LvRow({ lv, title, lines, signable, aCompleter, selected, onSelect, onOpen, onAction, swipeEnabled, isOpen, onSwipeOpenChange }: LvRowProps) {
  const actions = swipeActionsFor({ statut: lv.statut }, { signable });
  const panel = actions.length * SWIPE_ACTION_WIDTH;
  const x = useMotionValue(0);
  // Un glissement ne doit pas ouvrir la lettre au relâchement (clic émis après le geste).
  const dragged = useRef(false);
  // Menu « ⋮ » : fermé aussi au défilement (toucher qui glisse, molette).
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => {
    if (!menuOpen) return;
    const close = () => setMenuOpen(false);
    window.addEventListener("touchmove", close, { passive: true });
    window.addEventListener("wheel", close, { passive: true });
    window.addEventListener("scroll", close, { passive: true, capture: true });
    return () => {
      window.removeEventListener("touchmove", close);
      window.removeEventListener("wheel", close);
      window.removeEventListener("scroll", close, { capture: true });
    };
  }, [menuOpen]);

  useEffect(() => {
    const c = animate(x, isOpen ? -panel : 0, spring.moderate);
    return () => c.stop();
  }, [isOpen, panel, x]);

  return (
    <li className="group relative overflow-hidden rounded-xl border bg-card" data-selected={selected || undefined}>
      {swipeEnabled && (
        <div className="absolute inset-y-0 right-0 flex" aria-hidden={!isOpen}>
          {actions.map((a) => {
            const Icon = ICONS[a.key];
            return (
              <button
                key={a.key}
                type="button"
                tabIndex={isOpen ? 0 : -1}
                style={{ width: SWIPE_ACTION_WIDTH }}
                className={cn(
                  "flex flex-col items-center justify-center gap-1 text-sm font-medium",
                  a.key === "annuler" ? "bg-status-expired-bg text-status-expired" : a.key === "signer" ? "bg-brand text-brand-foreground" : "bg-muted text-foreground",
                )}
                onClick={() => {
                  onSwipeOpenChange(false);
                  onAction(a.key);
                }}
              >
                <Icon className="size-5" aria-hidden="true" />
                {LABELS[a.key]}
              </button>
            );
          })}
        </div>
      )}
      <motion.div
        className={cn("relative flex items-center gap-3 bg-card px-3 py-3 md:px-4", selected && "bg-brand-subtle")}
        style={{ x }}
        drag={swipeEnabled ? "x" : false}
        dragDirectionLock
        dragConstraints={{ left: -panel, right: 0 }}
        dragElastic={0.35}
        dragMomentum={false}
        onDragStart={() => {
          dragged.current = true;
        }}
        onDragEnd={(_, info) => {
          const opened = -x.get() > panel * SWIPE_OPEN_RATIO;
          onSwipeOpenChange(opened && info.offset.x < 0 ? true : opened);
          if (!opened) void animate(x, 0, spring.moderate);
        }}
      >
        {signable && onSelect ? (
          // Pas de glissement depuis la case : un toucher = sélection.
          <span className="flex shrink-0 items-center p-1" onPointerDown={stopFromOwnDom}>
            <Checkbox checked={selected} onCheckedChange={onSelect} aria-label={`Sélectionner ${lv.numero ?? "la lettre"}`} />
          </span>
        ) : (
          <span className="w-6 shrink-0" aria-hidden="true" />
        )}
        <button
          type="button"
          onClick={() => {
            if (dragged.current) {
              dragged.current = false;
              return;
            }
            onOpen();
          }} className="flex min-w-0 flex-1 flex-col items-start gap-1 text-left outline-none focus-visible:ring-1 focus-visible:ring-[color:var(--focus-ring)] rounded-md">
          {lines ? (
            <>
              <span className="flex w-full min-w-0 items-center gap-2">
                <span className="truncate font-medium">{title}</span>
                <span className="ml-auto shrink-0 text-sm text-muted-foreground tabular-nums">{formatDateFr(lv.date_etablissement)}</span>
              </span>
              <span className="flex w-full min-w-0 items-start gap-2">
                {lines[0] && <span className="line-clamp-2 min-w-0 flex-1 text-sm break-words">{lines[0]}</span>}
                <LvStatusText lv={lv} className="ml-auto shrink-0" />
                {aCompleter && <span className="shrink-0 text-sm whitespace-nowrap text-muted-foreground italic">à compléter</span>}
              </span>
              {lines[1] && <span className="w-full truncate text-sm text-muted-foreground">{lines[1]}</span>}
            </>
          ) : (
            <>
              <span className="w-full truncate font-medium">{title}</span>
              <span className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                {formatDateFr(lv.date_etablissement)}
                <LvStatusText lv={lv} />
                {aCompleter && <span className="italic">· à compléter</span>}
              </span>
            </>
          )}
        </button>
        {/* Ordinateur : icônes au survol / focus. */}
        <span className="hidden items-center gap-1 opacity-0 transition-opacity duration-80 group-hover:opacity-100 group-focus-within:opacity-100 pointer-fine:flex">
          {actions.map((a) => {
            const Icon = ICONS[a.key];
            return (
              <Button
                key={a.key}
                variant="ghost"
                size="icon"
                aria-label={`${LABELS[a.key]} ${lv.numero ?? ""}`.trim()}
                className={a.key === "annuler" ? "text-destructive" : undefined}
                onClick={() => onAction(a.key)}
              >
                <Icon />
              </Button>
            );
          })}
        </span>
        {/* Tactile : menu d'actions (accessible, en plus du glissement).
            BUG 08/12/2026 (Manu, iPhone : menu qui ne se ferme plus, onglets morts) : l'ancien
            stopPropagation stoppait AUSSI les touchers du calque de fermeture du menu (portail,
            descendant React de cette ligne) : le menu ne voyait jamais le toucher extérieur.
            On ne protège plus le glisser que pour le bouton « ⋮ » lui-même. */}
        <span className="pointer-fine:hidden" onPointerDown={stopFromOwnDom}>
          <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
            <DropdownTrigger
              render={
                <Button variant="ghost" size="icon" aria-label={`Actions ${lv.numero ?? "de la lettre"}`}>
                  <EllipsisVertical />
                </Button>
              }
            />
            <DropdownContent align="end">
              {actions.map((a, i) => (
                <MenuItem
                  key={a.key}
                  index={i}
                  icon={ICONS[a.key]}
                  label={a.key === "annuler" ? "Annuler la lettre" : a.key === "pdf" ? "Exporter en PDF" : "Signer"}
                  destructive={a.key === "annuler"}
                  onSelect={() => onAction(a.key)}
                />
              ))}
            </DropdownContent>
          </DropdownMenu>
        </span>
      </motion.div>
    </li>
  );
}

/**
 * Arrête la propagation d'un pointerdown SEULEMENT s'il vient du DOM de l'élément (bouton « ⋮ »,
 * case) : un toucher venu d'un portail (menu, calque de fermeture) doit atteindre le document,
 * sinon le menu ne détecte plus le toucher extérieur et reste ouvert par-dessus la page.
 */
export function stopFromOwnDom(e: { currentTarget: Element; target: EventTarget | null; stopPropagation: () => void }) {
  if (e.target instanceof Node && e.currentTarget.contains(e.target)) e.stopPropagation();
}
