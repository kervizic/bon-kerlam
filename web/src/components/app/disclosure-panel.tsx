/**
 * Panneau repliable composé (pas d'Accordion @fluid installé : il tirerait une
 * dépendance). Règles reprises de l'Accordion @fluid :
 * - hauteur animée vers une valeur MESURÉE en px (jamais « auto ») ;
 * - ouverture : ressort spring.fast sans rebond ; fermeture : tween de sortie
 *   court ; l'opacité précède la hauteur (le contenu se dissout, pas tranché) ;
 * - « réduire les animations » : durée 0 ; un contenu qui change de taille sous
 *   un panneau ouvert suit sans animation ;
 * - replié : reste monté mais passe en `hidden` APRÈS la sortie (hors de
 *   l'arbre d'accessibilité et du parcours au clavier) ;
 * - ouvert et posé : débordement visible (anneaux de focus non rognés).
 */
import { motion, useReducedMotion } from "motion/react";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { spring } from "@/lib/springs";

export function DisclosurePanel({ id, open, children, className }: { id: string; open: boolean; children: ReactNode; className?: string }) {
  const reduce = useReducedMotion();
  const inner = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number | null>(null);
  const [hidden, setHidden] = useState(!open);
  const [settled, setSettled] = useState(open);
  const [lastOpen, setLastOpen] = useState(open);
  // Bascule : on rend le contenu visible avant d'animer (mesure possible).
  if (lastOpen !== open) {
    setLastOpen(open);
    setSettled(false);
    if (open) setHidden(false);
  }

  useLayoutEffect(() => {
    const el = inner.current;
    if (!el) return;
    const measure = () => setHeight(el.offsetHeight);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [hidden]);

  const toggling = !settled;
  const transition = reduce
    ? { duration: 0 }
    : !toggling
      ? { duration: 0 } // contenu qui change de taille : suit sans ressort
      : open
        ? { height: { type: spring.fast.type, duration: spring.fast.duration, bounce: 0 }, opacity: { duration: 0.06 } }
        : { height: spring.fast.exit, opacity: { duration: 0.04 } };

  return (
    <motion.div
      id={id}
      hidden={hidden}
      initial={false}
      animate={open ? { height: height ?? "auto", opacity: 1 } : { height: 0, opacity: 0 }}
      transition={transition}
      onAnimationComplete={() => {
        setSettled(true);
        if (!open) setHidden(true);
      }}
      style={{ overflow: open && settled ? "visible" : "hidden" }}
      className={className}
    >
      <div ref={inner}>{children}</div>
    </motion.div>
  );
}
