import { MotionConfig } from "motion/react";
import type { ReactNode } from "react";
import { Toaster } from "@/components/ui/sonner";
import { useTheme } from "@/lib/theme";
import { SessionProvider } from "./session";

function ThemedToaster() {
  const { resolved } = useTheme();
  return <Toaster theme={resolved === "sombre" ? "dark" : "light"} position="top-center" />;
}

/**
 * Fournisseurs racine. `reducedMotion="user"` : toutes les animations motion
 * (dont les composants @fluid) respectent le réglage « réduire les animations »
 * du système (transformations et mises en page coupées, fondus conservés).
 */
export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <SessionProvider>
        {children}
        <ThemedToaster />
      </SessionProvider>
    </MotionConfig>
  );
}
