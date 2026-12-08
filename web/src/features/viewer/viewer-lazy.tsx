// Repris tel quel de kertec.fr (app/src/features/viewer, 08/12/2026).
/*
 * Visionneuse chargée À LA DEMANDE (paquet initial inchangé) : rien n'est téléchargé avant la
 * première ouverture ; ensuite elle reste montée (animation de fermeture, retour du focus).
 */
import { lazy, Suspense, useEffect, useState } from "react";
import type { ViewerProps } from "./viewer-types";

const load = () => import("./viewer");
const Viewer = lazy(() => load().then((m) => ({ default: m.Viewer })));

export function LazyViewer(props: ViewerProps) {
  const [used, setUsed] = useState(props.open);
  // Préchargé au repos (après l'affichage de l'écran) : première ouverture immédiate
  useEffect(() => {
    const ric = (window as Window & { requestIdleCallback?: (cb: () => void) => number }).requestIdleCallback;
    const id = ric ? ric(() => void load()) : window.setTimeout(() => void load(), 1500);
    return () => { if (!ric) window.clearTimeout(id); };
  }, []);
  if (props.open && !used) setUsed(true);
  if (!used) return null;
  return <Suspense fallback={null}><Viewer {...props} /></Suspense>;
}
