/**
 * Ligne à glisser (décision Manu 08/12/2026, reprise de la bêta 21 / 38.2) :
 * - TÉLÉPHONE : glisser la ligne vers la GAUCHE révèle ses actions à droite
 *   (la plus destructive en rouge, tout à droite) ; seuil 40 %, retour
 *   élastique, AUCUNE action automatique au bout du geste ; une seule ligne
 *   ouverte à la fois (état tenu par la liste) ; plus de bouton « ⋮ » ni de
 *   menu flottant ;
 * - ORDINATEUR : icônes au survol / au focus de la ligne (rendues par la ligne,
 *   cf. `HoverActions`) ;
 * - lecteurs d'écran : les mêmes actions en boutons masqués à l'œil
 *   (sr-only) : VoiceOver / TalkBack ne peuvent pas « glisser » une ligne.
 * Indice du geste : la première fois, la ligne marquée `hint` s'écarte d'un
 * cran puis revient (une fois par appareil et par liste, jamais en mouvement réduit).
 */
import { animate, motion, useMotionValue, useReducedMotion } from "motion/react";
import type { LucideIcon } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { spring } from "@/lib/springs";
import { cn } from "@/lib/utils";

export const SWIPE_ACTION_WIDTH = 84;
export const SWIPE_OPEN_RATIO = 0.4;

export interface RowAction {
  key: string;
  /** Libellé visible sous l'icône (court). */
  label: string;
  /** Nom accessible complet (« Modifier : Permis »). */
  ariaLabel: string;
  icon: LucideIcon;
  tone?: "neutre" | "marque" | "danger";
}

const TONE: Record<NonNullable<RowAction["tone"]>, string> = {
  neutre: "bg-muted text-foreground",
  marque: "bg-brand text-brand-foreground",
  danger: "bg-status-expired-bg text-status-expired",
};

interface SwipeRowProps {
  actions: RowAction[];
  onAction: (key: string) => void;
  /** Glisser actif (écran tactile). */
  enabled: boolean;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  /** Indice du geste à jouer sur cette ligne (clé localStorage), une seule fois. */
  hint?: string;
  className?: string;
  /** `consumeDrag()` : vrai (une fois) si le toucher était un glisser, à tester avant d'ouvrir. */
  children: (api: { consumeDrag: () => boolean }) => ReactNode;
}

export function SwipeRow({ actions, onAction, enabled, isOpen, onOpenChange, hint, className, children }: SwipeRowProps) {
  const panel = actions.length * SWIPE_ACTION_WIDTH;
  const x = useMotionValue(0);
  // Drapeau « ce toucher était un glisser » (objet stable, lu dans les gestionnaires seulement).
  const [drag] = useState(() => {
    const state = { dragged: false };
    return {
      mark: () => {
        state.dragged = true;
      },
      // Au doigt, aucun « click » ne suit un glisser : sans remise à zéro, le toucher
      // SUIVANT sur la ligne serait avalé. À la souris, le click part juste après le
      // relâchement (avant ce délai) et est bien ignoré.
      release: () => {
        setTimeout(() => {
          state.dragged = false;
        }, 80);
      },
      consumeDrag: () => {
        const was = state.dragged;
        state.dragged = false;
        return was;
      },
    };
  });
  const reduce = useReducedMotion();

  useEffect(() => {
    const c = animate(x, isOpen ? -panel : 0, spring.moderate);
    return () => c.stop();
  }, [isOpen, panel, x]);

  useEffect(() => {
    // Pas sous automate (tests, captures) : la ligne bougerait sous le doigt simulé.
    if (!hint || !enabled || reduce || isOpen || navigator.webdriver) return;
    const key = `kerlam.indice-glisser.${hint}`;
    try {
      if (localStorage.getItem(key)) return;
    } catch {
      return;
    }
    const t = setTimeout(async () => {
      try {
        localStorage.setItem(key, "1");
      } catch {
        /* stockage indisponible : l'indice rejouera, sans gravité */
      }
      await animate(x, -Math.min(panel, 72), spring.moderate);
      await new Promise((r) => setTimeout(r, 550));
      await animate(x, 0, spring.moderate);
    }, 700);
    return () => clearTimeout(t);
    // Une seule fois au montage de la ligne désignée.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hint, enabled]);

  const run = (key: string) => {
    onOpenChange(false);
    onAction(key);
  };

  return (
    <li className={cn("group relative overflow-hidden rounded-xl border bg-card", className)} data-ouvert={isOpen || undefined}>
      {enabled && (
        <div className="absolute inset-y-0 right-0 flex" aria-hidden="true">
          {actions.map((a) => (
            <button
              key={a.key}
              type="button"
              tabIndex={-1}
              data-action={a.key}
              style={{ width: SWIPE_ACTION_WIDTH }}
              className={cn("flex flex-col items-center justify-center gap-1 text-sm font-medium", TONE[a.tone ?? "neutre"])}
              onClick={() => run(a.key)}
            >
              <a.icon className="size-5" aria-hidden="true" />
              {a.label}
            </button>
          ))}
        </div>
      )}
      <motion.div
        className="relative bg-card"
        style={{ x }}
        drag={enabled ? "x" : false}
        dragDirectionLock
        dragConstraints={{ left: -panel, right: 0 }}
        dragElastic={0.35}
        dragMomentum={false}
        onDragStart={drag.mark}
        onDragEnd={(_, info) => {
          drag.release();
          const opened = -x.get() > panel * SWIPE_OPEN_RATIO;
          onOpenChange(opened && info.offset.x < 0 ? true : opened);
          if (!opened) void animate(x, 0, spring.moderate);
        }}
      >
        {children({ consumeDrag: drag.consumeDrag })}
      </motion.div>
      {/* Lecteurs d'écran : actions de la ligne sans geste. */}
      {enabled && (
        <span className="sr-only">
          {actions.map((a) => (
            <button key={a.key} type="button" aria-label={a.ariaLabel} onClick={() => run(a.key)}>
              {a.label}
            </button>
          ))}
        </span>
      )}
    </li>
  );
}

/** Ordinateur : icônes des actions, révélées au survol ou au focus de la ligne. */
export function HoverActions({ actions, onAction }: { actions: RowAction[]; onAction: (key: string) => void }) {
  return (
    <span className="hidden shrink-0 items-center gap-1 opacity-0 transition-opacity duration-80 group-focus-within:opacity-100 group-hover:opacity-100 pointer-fine:flex">
      {actions.map((a) => (
        <Button
          key={a.key}
          variant="ghost"
          size="icon"
          aria-label={a.ariaLabel}
          title={a.label}
          className={a.tone === "danger" ? "text-destructive" : undefined}
          onClick={() => onAction(a.key)}
        >
          <a.icon />
        </Button>
      ))}
    </span>
  );
}
