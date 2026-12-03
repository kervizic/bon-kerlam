import { useState } from "react";
import { HashRouter, Navigate, Route, Routes, useParams } from "react-router";
import { RoutePage } from "@/features/placeholder/route-page";
import { demoScreenParam } from "@/lib/demo";
import { defaultRouteForMode, isRouteId, routeForDemoScreen } from "./routes";
import { canSwitchMode, useProfile } from "./session";
import { AppShell } from "./shell/app-shell";
import { SignedOut } from "./signed-out";
import { readStoredMode } from "./view-mode";

/** Accueil selon le mode mémorisé (chauffeur par défaut). */
function HomeRedirect() {
  const profile = useProfile();
  const mode = canSwitchMode(profile) ? readStoredMode() : "chauffeur";
  return <Navigate to={`/${defaultRouteForMode(mode)}`} replace />;
}

function RouteById() {
  const { routeId = "" } = useParams();
  if (!isRouteId(routeId)) return <HomeRedirect />;
  return <RoutePage key={routeId} routeId={routeId} />;
}

/** `?demo=1&screen=…` (captures, noms d'écrans de front/) : pose le hash de
 *  l'écran demandé avant le montage du routeur, si aucun hash n'est donné. */
function applyDemoScreen(): void {
  const screen = demoScreenParam();
  const route = screen ? routeForDemoScreen(screen) : null;
  if (route && !window.location.hash) {
    window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}#/${route}`);
  }
}

/** Routage en #/… (mêmes adresses que front/ : #/today, #/mes-lv…). */
export function AppRouter() {
  const profile = useProfile();
  useState(applyDemoScreen); // une seule fois, avant le premier rendu du routeur
  if (!profile) return <SignedOut />;
  return (
    <HashRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<HomeRedirect />} />
          <Route path=":routeId" element={<RouteById />} />
          <Route path="*" element={<HomeRedirect />} />
        </Route>
      </Routes>
    </HashRouter>
  );
}
