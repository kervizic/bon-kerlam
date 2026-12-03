/**
 * Source de mise à jour réelle (production) : enregistre le service worker
 * (portée /react/, registerType « prompt ») et expose « nouvelle version prête ».
 * Isolé ici car `virtual:pwa-register/react` n'existe qu'au build Vite.
 */
import { useRegisterSW } from "virtual:pwa-register/react";
import type { AppUpdateSource } from "@/components/app/app-update-prompt";

export function usePwaUpdateSource(): AppUpdateSource {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({ immediate: true });
  return { needRefresh, applyUpdate: () => updateServiceWorker(true) };
}
