import { Etiquette } from "@/components/app/etiquette";
/**
 * Ligne de lettre (carte) : case de sélection si signable, zone qui ouvre la
 * lettre, statut. Actions Signer / PDF / Annuler (décision Manu 08/12/2026,
 * comme la bêta) :
 * - téléphone : glisser la ligne vers la gauche (SwipeRow), plus de « ⋮ » ni de
 *   menu flottant ; les mêmes actions restent sur la page de la lettre ;
 * - ordinateur : petites icônes révélées au survol ou au focus.
 */
import { FileDown, PenLine, Trash2 } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { HoverActions, SwipeRow, type RowAction } from "@/components/app/swipe-row";
import { swipeActionsFor, type SwipeActionKey } from "@/lib/logic/swipe-actions";
import { lvBadge } from "@/lib/logic/status-labels";
import { formatDateFr } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { LettreVoiture } from "@/lib/api/types";

export { SWIPE_ACTION_WIDTH, SWIPE_OPEN_RATIO } from "@/components/app/swipe-row";

// Manu 09/12/2026 : « Annuler la lettre » = poubelle (la lettre garde son numéro, reste dans « Annulées »).
const ICONS = { signer: PenLine, pdf: FileDown, annuler: Trash2 } as const;
const LABELS = { signer: "Signer", pdf: "PDF", annuler: "Annuler" } as const;
const ARIA = { signer: "Signer", pdf: "Exporter en PDF", annuler: "Annuler la lettre" } as const;
const TONES = { signer: "marque", pdf: "neutre", annuler: "danger" } as const;

/**
 * Statut d'une lettre en simple texte gris italique, sans couleur ni cadre
 * (Manu 06/12/2026, « épure au max »), sur les cartes ET dans le tableau. Rien
 * sur un brouillon : le titre le dit déjà (« Brouillon du JJ/MM - client »).
 */
export function LvStatusText({ lv, className }: { lv: Parameters<typeof lvBadge>[0] & { annulation_motif?: string | null }; className?: string }) {
  const badge = lvBadge(lv);
  if (badge.cls === "brouillon" && lv.statut !== "annulee") return null;
  // Étiquette d'état unique (09/12/2026), ton neutre : gris, sans pastille.
  // Annulée : le texte du motif s'il existe, rien sinon (Manu 09/12/2026).
  if (lv.statut === "annulee") return <Etiquette className={className}>Annulée{lv.annulation_motif ? ` : ${lv.annulation_motif}` : ""}</Etiquette>;
  return <Etiquette className={cn("whitespace-nowrap", className)}>{badge.label}</Etiquette>;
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
  /** Indice du geste (première ligne de la liste, tant qu'aucun glisser n'a réussi). */
  hint?: boolean;
}

export function LvRow({ lv, title, lines, signable, aCompleter, selected, onSelect, onOpen, onAction, swipeEnabled, isOpen, onSwipeOpenChange, hint }: LvRowProps) {
  // Ordre Manu 09/12/2026 : poubelle (annuler), PDF, signer au bord droit.
  // Lettre annulée : consultable seulement (aucune action, comme l'ancien onglet « Annulées »).
  const actions: RowAction[] = lv.statut === "annulee" ? [] : [...swipeActionsFor({ statut: lv.statut }, { signable })].reverse().map((a) => ({
    key: a.key,
    label: LABELS[a.key],
    ariaLabel: `${ARIA[a.key]} ${lv.numero ?? ""}`.trim(),
    icon: ICONS[a.key],
    tone: TONES[a.key],
  }));
  const act = (k: string) => onAction(k as SwipeActionKey);

  return (
    <SwipeRow actions={actions} onAction={act} enabled={swipeEnabled} isOpen={isOpen} onOpenChange={onSwipeOpenChange} hint={hint}>
      {({ consumeDrag }) => (
        <div className={cn("flex items-center gap-3 px-3 py-3 md:px-4", selected && "bg-brand-subtle")} data-selected={selected || undefined}>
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
              if (consumeDrag()) return;
              if (isOpen) return onSwipeOpenChange(false);
              onOpen();
            }}
            className="flex min-h-12 min-w-0 flex-1 flex-col items-start justify-center gap-1 rounded-md text-left outline-none focus-visible:ring-1 focus-visible:ring-[color:var(--focus-ring)]"
          >
            {lines ? (
              <>
                <span className="flex w-full min-w-0 items-center gap-2">
                  <span className="truncate font-medium">{title}</span>
                  <span className="ml-auto shrink-0 text-sm text-muted-foreground tabular-nums">{formatDateFr(lv.date_etablissement)}</span>
                </span>
                <span className="flex w-full min-w-0 items-start gap-2">
                  {lines[0] && <span className="line-clamp-2 min-w-0 flex-1 text-sm break-words">{lines[0]}</span>}
                  <LvStatusText lv={lv} className="ml-auto shrink-0" />
                  {aCompleter && <Etiquette className="shrink-0 whitespace-nowrap">à compléter</Etiquette>}
                </span>
                {lines[1] && <span className="w-full truncate text-sm text-muted-foreground">{lines[1]}</span>}
              </>
            ) : (
              <>
                <span className="w-full truncate font-medium">{title}</span>
                <span className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                  {formatDateFr(lv.date_etablissement)}
                  <LvStatusText lv={lv} />
                  {aCompleter && <Etiquette>· à compléter</Etiquette>}
                </span>
              </>
            )}
          </button>
          <HoverActions actions={actions} onAction={act} />
        </div>
      )}
    </SwipeRow>
  );
}

/**
 * Arrête la propagation d'un pointerdown SEULEMENT s'il vient du DOM de l'élément (case à
 * cocher) : un toucher venu d'un portail (confirmation, fenêtre) doit toujours atteindre le
 * document (bug des menus du 08/12/2026).
 */
export function stopFromOwnDom(e: { currentTarget: Element; target: EventTarget | null; stopPropagation: () => void }) {
  if (e.target instanceof Node && e.currentTarget.contains(e.target)) e.stopPropagation();
}
