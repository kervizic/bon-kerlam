import { MotionConfig } from "motion/react";
import type { ReactNode } from "react";

/**
 * Fournisseurs racine. `reducedMotion="user"` : toutes les animations motion
 * (dont les composants @fluid) respectent le réglage « réduire les animations »
 * du système (transformations et mises en page coupées, fondus conservés).
 */
export function AppProviders({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
