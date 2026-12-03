import { QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "motion/react";
import { useState, type ReactNode } from "react";
import { createQueryClient } from "@/lib/api/queries";
import { Toaster } from "@/components/ui/sonner";
import { useTheme } from "@/lib/theme";
import { SessionProvider } from "./session";
import { AppUpdatePrompt } from "@/components/app/app-update-prompt";
import { ConfirmHost } from "@/components/app/confirm";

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
  const [queryClient] = useState(createQueryClient);
  return (
    <MotionConfig reducedMotion="user">
      <QueryClientProvider client={queryClient}>
        <SessionProvider>
          {children}
          <ThemedToaster />
          <ConfirmHost />
          <AppUpdatePrompt />
        </SessionProvider>
      </QueryClientProvider>
    </MotionConfig>
  );
}
