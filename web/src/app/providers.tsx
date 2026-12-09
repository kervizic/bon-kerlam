import { QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { MotionConfig } from "motion/react";
import { createQueryClient } from "@/lib/api/queries";
import { Toaster } from "@/components/ui/sonner";
import { useTheme } from "@/lib/theme";
import { SessionProvider, useSession } from "./session";
import { hydraterVues, memoriserVues } from "@/lib/offline/vue-memorisee";
import { isDemoMode } from "@/lib/demo";
import { useEffect, useState, type ReactNode } from "react";
import { AppUpdatePrompt } from "@/components/app/app-update-prompt";
import { ConfirmHost } from "@/components/app/confirm";

function ThemedToaster() {
  const { resolved } = useTheme();
  return <Toaster theme={resolved === "sombre" ? "dark" : "light"} position="top-center" />;
}

/**
 * Dernière vue connue (lib/offline/vue-memorisee) : réinjectée AVANT le rendu des écrans
 * (pas de squelette si l'appareil a déjà une vue), puis mémorisée à chaque succès réseau.
 * Démo : seulement avec `&vue=1` (tests), pour ne pas mêler les jeux de données.
 */
function VueMemorisee({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const { status, email } = useSession();
  const actif = status === "ready" && !!email && (!isDemoMode() || new URLSearchParams(window.location.search).has("vue"));
  // Ajustement pendant le rendu (motif React) : réinjection une fois par compte, avant les écrans.
  const [hydrate, setHydrate] = useState<string | null>(null);
  if (actif && hydrate !== email) {
    hydraterVues(qc, email!);
    setHydrate(email);
  }
  useEffect(() => (actif ? memoriserVues(qc, email!) : undefined), [actif, qc, email]);
  return children;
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
          <VueMemorisee>{children}</VueMemorisee>
          <ThemedToaster />
          <ConfirmHost />
          <AppUpdatePrompt />
        </SessionProvider>
      </QueryClientProvider>
    </MotionConfig>
  );
}
