/**
 * Enregistrement du service worker (production uniquement), portée /react/.
 * registerType « prompt » : la nouvelle version attend ; l'invite de mise à jour
 * (bannière + rechargement au moment calme, cf. front/assets/app-version.js)
 * sera branchée à l'étape 2 via `onNeedRefresh`.
 */
import { registerSW } from "virtual:pwa-register";

export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  registerSW({ immediate: true });
}
