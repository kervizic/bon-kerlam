/**
 * Vue Chauffeur | Bureau. Défaut « chauffeur » pour tous au premier lancement,
 * dernier mode mémorisé sur l'appareil ; la route affichée fait foi (une route
 * bureau bascule en Bureau, etc.). Repris de front/assets/app.js.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router";
import { readStorage, writeStorage } from "@/lib/safe-storage";
import { STORAGE } from "@/lib/storage-keys";
import { defaultRouteForMode, isRouteId, modeForRoute, type ViewMode } from "./routes";
import { canSwitchMode, useProfile } from "./session";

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
  const routeId = location.pathname.replace(/^\//, "");

  // La route affichée impose le mode (calculé au rendu, sans effet en cascade).
  const mode: ViewMode = isRouteId(routeId)
    ? modeForRoute(routeId, canSwitch ? stored : "chauffeur", canSwitch)
    : canSwitch
      ? stored
      : "chauffeur";

  useEffect(() => {
    if (!canSwitch || mode === stored) return;
    setStored(mode);
  }, [canSwitch, mode, stored]);

  useEffect(() => {
    if (canSwitch) writeStorage(STORAGE.local.viewMode, mode);
  }, [canSwitch, mode]);

  const switchMode = useCallback(
    (next: ViewMode) => {
      const target = canSwitch ? next : "chauffeur";
      setStored(target);
      navigate(`/${defaultRouteForMode(target)}`);
    },
    [canSwitch, navigate],
  );

  const value = useMemo(() => ({ mode, canSwitch, switchMode }), [mode, canSwitch, switchMode]);
  return <ViewModeContext.Provider value={value}>{children}</ViewModeContext.Provider>;
}

export function useViewMode(): ViewModeValue {
  const ctx = useContext(ViewModeContext);
  if (!ctx) throw new Error("useViewMode doit être utilisé dans <ViewModeProvider>");
  return ctx;
}
