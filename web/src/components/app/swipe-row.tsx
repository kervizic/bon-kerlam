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
 * Ordre (Manu 09/12/2026) : de gauche à droite, l'action destructive d'abord, l'action
 * principale au bord droit, sous le pouce. Icônes seules, sans texte (nom accessible).
 * Indice du geste : voir lib/swipe-hint.ts.
 */
import { animate, motion, useMotionValue, useReducedMotion } from "motion/react";
import type { LucideIcon } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { spring } from "@/lib/springs";
import { cn } from "@/lib/utils";
import { glisserDejaReussi, noterGlisserReussi, saisieEnCours } from "@/lib/swipe-hint";

/** Icônes seules (Manu 09/12/2026) : 64 px par action, cible ≥ 48 px. */
export const SWIPE_ACTION_WIDTH = 64;
export const SWIPE_OPEN_RATIO = 0.4;

export interface RowAction {
  key: string;
  /** Libellé court (titre au survol sur ordinateur) ; JAMAIS affiché dans le glisser. */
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
  /** Ligne qui joue l'indice du geste (première ligne de la liste). */
  hint?: boolean;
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
  const [hintPlayed, setHintPlayed] = useState(false);

  useEffect(() => {
    const c = animate(x, isOpen ? -panel : 0, spring.moderate);
    return () => c.stop();
  }, [isOpen, panel, x]);

  // Indice : sursaut à chaque ouverture de la liste tant qu'aucun glisser n'a réussi
  // (lib/swipe-hint.ts) ; jamais en mouvement réduit, pendant une saisie ou un défilement.
  // Sous automate, seulement si le test le demande (la ligne bougerait sous le doigt simulé).
  useEffect(() => {
    const automate = navigator.webdriver && !(window as { __indiceGlisser?: boolean }).__indiceGlisser;
    if (!hint || !enabled || reduce || automate || glisserDejaReussi()) return;
    let annule = false;
    const annuler = () => {
      annule = true;
    };
    window.addEventListener("scroll", annuler, { passive: true, capture: true });
    window.addEventListener("touchmove", annuler, { passive: true });
    const t = setTimeout(async () => {
      window.removeEventListener("scroll", annuler, { capture: true });
      window.removeEventListener("touchmove", annuler);
      if (annule || saisieEnCours() || x.get() !== 0) return;
      setHintPlayed(true);
      await animate(x, -Math.min(panel, 56), spring.moderate);
      await new Promise((r) => setTimeout(r, 500));
      if (x.get() < 0 && x.get() > -panel) await animate(x, 0, spring.moderate);
    }, 700);
    return () => {
      clearTimeout(t);
      window.removeEventListener("scroll", annuler, { capture: true });
      window.removeEventListener("touchmove", annuler);
    };
    // Une fois par montage de la ligne désignée (= ouverture de la liste).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hint, enabled]);

  const run = (key: string) => {
    onOpenChange(false);
    onAction(key);
  };

  return (
    <li className={cn("group relative overflow-hidden rounded-xl border bg-card", className)} data-ouvert={isOpen || undefined} data-indice-joue={hintPlayed || undefined}>
      {enabled && (
        <div className="absolute inset-y-0 right-0 flex" aria-hidden="true">
          {actions.map((a) => (
            <button
              key={a.key}
              type="button"
              tabIndex={-1}
              data-action={a.key}
              aria-label={a.ariaLabel}
              title={a.label}
              style={{ width: SWIPE_ACTION_WIDTH }}
              className={cn("flex items-center justify-center", TONE[a.tone ?? "neutre"])}
              onClick={() => run(a.key)}
            >
              {/* Icône seule, plus grande puisqu'il n'y a plus de texte (Manu 09/12/2026). */}
              <a.icon className="size-7" aria-hidden="true" />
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
          if (opened && info.offset.x < 0) noterGlisserReussi();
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
