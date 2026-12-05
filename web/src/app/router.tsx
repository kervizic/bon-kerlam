import { useState } from "react";
import { HashRouter, Navigate, Route, Routes, useParams } from "react-router";
import { RoutePage } from "@/features/placeholder/route-page";
import { SettingsPage } from "@/features/settings/settings-page";
import { MesLvPage } from "@/features/mes-lv/mes-lv-page";
import { TodayPage } from "@/features/today/today-page";
import { DocumentsPage } from "@/features/documents/documents-page";
import { PdfViewer } from "@/features/pdf/pdf-viewer";
import { SignatureFlow } from "@/features/signature/signature-flow";
import { QuickCreateHost } from "@/features/today/quick-create-host";
import { demoScreenParam } from "@/lib/demo";
import { defaultRouteForMode, isRouteId, routeForDemoScreen, type RouteId } from "./routes";
import { canSwitchMode, useProfile, useSession } from "./session";
import { AppShell } from "./shell/app-shell";
import { ConfigErrorScreen } from "@/features/auth/config-error-screen";
import { LoginScreen } from "@/features/auth/login-screen";
import { PasskeyEnrollOffer } from "@/features/auth/passkey-enroll";
import { UnauthorizedScreen } from "@/features/auth/unauthorized-screen";
import { LoadingState } from "@/components/app/page-state";
import { readStoredMode } from "./view-mode";

/** Écrans reconstruits (les autres routes gardent la page provisoire). */
const SCREENS: Partial<Record<RouteId, () => React.JSX.Element>> = {
  reglages: SettingsPage,
  "mes-lv": MesLvPage,
  today: TodayPage,
  "mes-documents": DocumentsPage,
};

/** Accueil selon le mode mémorisé (chauffeur par défaut). */
function HomeRedirect() {
  const profile = useProfile();
  const mode = canSwitchMode(profile) ? readStoredMode() : "chauffeur";
  return <Navigate to={`/${defaultRouteForMode(mode)}`} replace />;
}

function RouteById() {
  const { routeId = "" } = useParams();
  if (!isRouteId(routeId)) return <HomeRedirect />;
  const Screen = SCREENS[routeId];
  return Screen ? <Screen key={routeId} /> : <RoutePage key={routeId} routeId={routeId} />;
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
  const { status } = useSession();
  useState(applyDemoScreen); // une seule fois, avant le premier rendu du routeur
  if (status === "loading")
    return (
      <main id="main" className="mx-auto max-w-md px-6 py-24">
        <LoadingState label="Ouverture de la session…" rows={2} />
      </main>
    );
  if (status === "config-error") return <ConfigErrorScreen />;
  if (status === "signed-out") return <LoginScreen />;
  if (status === "unauthorized") return <UnauthorizedScreen />;
  return (
    <HashRouter>
      <PasskeyEnrollOffer />
      <PdfViewer />
      <SignatureFlow />
      <QuickCreateHost />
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
