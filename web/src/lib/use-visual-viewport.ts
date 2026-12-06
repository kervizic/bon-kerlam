import { useEffect, useState } from "react";

export interface VisibleArea {
  /** Hauteur de la zone visible (clavier iOS déduit). */
  height: number;
  /** Hauteur masquée en bas de la fenêtre (clavier), en px. */
  bottomInset: number;
}

/**
 * Zone réellement visible (window.visualViewport) : sur iPhone, le clavier
 * réduit la zone visible sans réduire la fenêtre ; un élément `fixed` en bas
 * passe alors dessous. Null sans visualViewport (ou fermé).
 */
export function useVisibleArea(active: boolean): VisibleArea | null {
  const [area, setArea] = useState<VisibleArea | null>(null);
  useEffect(() => {
    const vv = typeof window !== "undefined" ? window.visualViewport : null;
    if (!active || !vv) return;
    const update = () =>
      setArea({ height: vv.height, bottomInset: Math.max(0, window.innerHeight - vv.height - vv.offsetTop) });
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, [active]);
  return active ? area : null;
}
