/**
 * État d'installation partagé (port de front/assets/install.js) : invite native
 * (beforeinstallprompt) capturée une seule fois pour toute l'appli, mode
 * installé (standalone / appinstalled), et guide du cas détecté.
 */
import { useSyncExternalStore } from "react";
import { buildGuide, detectEnv, type InstallGuide } from "@/lib/logic/install-detect";

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice?: Promise<unknown>;
}

let deferred: BeforeInstallPromptEvent | null = null;
let installed = false;
let version = 0;
const listeners = new Set<() => void>();
const emit = () => {
  version += 1;
  for (const l of listeners) l();
};

export function isStandalone(): boolean {
  return (
    (typeof window.matchMedia === "function" && window.matchMedia("(display-mode: standalone)").matches) ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as BeforeInstallPromptEvent;
    emit();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    installed = true;
    emit();
  });
}

export function currentGuide(): InstallGuide {
  return buildGuide(
    detectEnv(navigator.userAgent || "", {
      maxTouchPoints: navigator.maxTouchPoints || 0,
      standalone: isStandalone(),
      hasPrompt: deferred !== null,
    }),
  );
}

/** Déclenche l'invite native (consommée une seule fois). false si absente. */
export async function promptInstall(): Promise<boolean> {
  const p = deferred;
  if (!p) return false;
  deferred = null;
  emit();
  await p.prompt();
  try {
    await p.userChoice;
  } catch {
    // invite fermée
  }
  emit();
  return true;
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** Guide courant + « déjà installée », recalculés à chaque événement. */
export function useInstall(): { installed: boolean; guide: InstallGuide } {
  useSyncExternalStore(subscribe, () => version);
  return { installed: installed || isStandalone(), guide: currentGuide() };
}
