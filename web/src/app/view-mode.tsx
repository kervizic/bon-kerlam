/**
 * Vue Chauffeur | Bureau. Défaut « chauffeur » pour tous au premier lancement,
 * dernier mode mémorisé sur l'appareil ; la route affichée fait foi (une route
 * bureau bascule en Bureau, etc.). Repris de front/assets/app.js.
 */
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router";
import { readStorage, writeStorage } from "@/lib/safe-storage";
import { STORAGE } from "@/lib/storage-keys";
import { defaultRouteForMode, isRouteId, lireDernieresPages, modeForRoute, type DernieresPages, type ViewMode } from "./routes";
import { canSwitchMode, useProfile } from "./session";

/** Dernières pages visitées (par vue), lecture protégée. */
export function readDernieresPages(): DernieresPages {
  return lireDernieresPages(readStorage(STORAGE.local.dernieresPages));
}

export function readStoredMode(): ViewMode {
  const m = readStorage(STORAGE.local.viewMode);
  return m === "bureau" ? "bureau" : "chauffeur";
}

interface ViewModeValue {
  mode: ViewMode;
  canSwitch: boolean;
  /** Change de vue et ouvre l'accueil de ce mode. */
  switchMode: (mode: ViewMode) => void;
}

const ViewModeContext = createContext<ViewModeValue | null>(null);

export function ViewModeProvider({ children }: { children: ReactNode }) {
  const profile = useProfile();
  const canSwitch = canSwitchMode(profile);
  const [stored, setStored] = useState<ViewMode>(() => (canSwitch ? readStoredMode() : "chauffeur"));
  const location = useLocation();
  const navigate = useNavigate();
  // Premier segment : #/clients/articles = page « clients » (la section ne compte pas).
  const routeId = location.pathname.replace(/^\//, "").split("/")[0] ?? "";

  // La route affichée impose le mode (calculé au rendu, sans effet en cascade).
  const mode: ViewMode = isRouteId(routeId)
    ? modeForRoute(routeId, canSwitch ? stored : "chauffeur", canSwitch)
    : canSwitch
      ? stored
      : "chauffeur";

  // Mémorise le mode imposé par la route (ajustement pendant le rendu, motif
  // recommandé par React plutôt qu'un effet en cascade).
  if (canSwitch && mode !== stored) setStored(mode);

  useEffect(() => {
    if (canSwitch) writeStorage(STORAGE.local.viewMode, mode);
  }, [canSwitch, mode]);

  // Mémorise l'onglet visité dans la vue courante (page d'ouverture suivante).
  useEffect(() => {
    if (!isRouteId(routeId)) return;
    const memo = readDernieresPages();
    if (memo[mode] === routeId) return;
    writeStorage(STORAGE.local.dernieresPages, JSON.stringify({ ...memo, [mode]: routeId }));
  }, [mode, routeId]);

  const switchMode = (next: ViewMode) => {
    const target: ViewMode = canSwitch ? next : "chauffeur";
    setStored(target);
    void navigate(`/${defaultRouteForMode(target)}`);
  };

  const value: ViewModeValue = { mode, canSwitch, switchMode };
  return <ViewModeContext.Provider value={value}>{children}</ViewModeContext.Provider>;
}

export function useViewMode(): ViewModeValue {
  const ctx = useContext(ViewModeContext);
  if (!ctx) throw new Error("useViewMode doit être utilisé dans <ViewModeProvider>");
  return ctx;
}
