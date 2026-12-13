import {
  lazy,
  Suspense,
  useSyncExternalStore,
  useState,
  type ComponentType,
  type LazyExoticComponent,
} from "react";
import { HashRouter, Navigate, Route, Routes, useParams } from "react-router";
import { PdfViewer } from "@/features/pdf/pdf-viewer";
import { QuickCreateHost } from "@/features/today/quick-create-host";
import { demoScreenParam } from "@/lib/demo";
import {
  routeAccueil,
  getRoute,
  isRouteId,
  routeForDemoScreen,
  REDIRECTIONS,
  type RouteId,
} from "./routes";
import { canSwitchMode, useProfile, useSession } from "./session";
import { AppShell } from "./shell/app-shell";
import { LoadingState } from "@/components/app/page-state";
import { readDernieresPages, readStoredMode } from "./view-mode";

/** Écran chargé à la demande (un morceau de code par écran). */
const screen = <K extends string>(
  load: () => Promise<Record<K, ComponentType>>,
  name: K,
): LazyExoticComponent<ComponentType> =>
  lazy(async () => ({ default: (await load())[name] }));

/** Écrans reconstruits, chargés à la demande (les autres routes gardent la page provisoire). */
const SCREENS: Partial<Record<RouteId, LazyExoticComponent<ComponentType>>> = {
  reglages: screen(
    () => import("@/features/settings/settings-page"),
    "SettingsPage",
  ),
  "mes-lv": screen(() => import("@/features/mes-lv/mes-lv-page"), "MesLvPage"),
  today: screen(() => import("@/features/today/today-page"), "TodayPage"),
  "mes-documents": screen(
    () => import("@/features/documents/documents-page"),
    "DocumentsPage",
  ),
  // Bureau (Manu 09/12/2026) : Lettres, Clients, Entreprise (pages à sections).
  lv: screen(() => import("@/features/bureau/lettres-bureau"), "LettresBureauPage"),
  clients: screen(() => import("@/features/bureau/pages-bureau"), "ClientsBureauPage"),
  entreprise: screen(() => import("@/features/bureau/pages-bureau"), "EntrepriseBureauPage"),
};

// Hôtes globaux et écrans hors session : chargés à la demande eux aussi.
const SignatureFlow = screen(
  () => import("@/features/signature/signature-flow"),
  "SignatureFlow",
);
const PasskeyEnrollOffer = screen(
  () => import("@/features/auth/passkey-enroll"),
  "PasskeyEnrollOffer",
);
const LoginScreen = screen(
  () => import("@/features/auth/login-screen"),
  "LoginScreen",
);
const UnauthorizedScreen = screen(
  () => import("@/features/auth/unauthorized-screen"),
  "UnauthorizedScreen",
);
// Rien de connu sur ce téléphone et pas de réseau (13/12/2026) : un message, jamais un chargement sans fin.
const HorsReseauScreen = screen(() => import("@/features/auth/config-error-screen"), "HorsReseauScreen");
const ConfigErrorScreen = screen(
  () => import("@/features/auth/config-error-screen"),
  "ConfigErrorScreen",
);

const ConditionsPage = screen(() => import("@/features/legal/legal-pages"), "ConditionsPage");
const ConfidentialitePage = screen(() => import("@/features/legal/legal-pages"), "ConfidentialitePage");

/** Page annexe demandée par le hash (#/conditions, #/confidentialite), lisible sans connexion. */
function useLegalPage(): "conditions" | "confidentialite" | null {
  const hash = useSyncExternalStore(
    (cb) => {
      window.addEventListener("hashchange", cb);
      return () => window.removeEventListener("hashchange", cb);
    },
    () => window.location.hash,
  );
  const id = hash.replace(/^#\/?/, "").replace(/\/$/, "");
  return id === "conditions" || id === "confidentialite" ? id : null;
}

function SessionLoading({ label }: { label: string }) {
  return (
    <main id="main" className="mx-auto max-w-md px-6 py-24">
      <LoadingState label={label} rows={2} />
    </main>
  );
}

function ScreenLoading() {
  return (
    <div className="px-4 py-6 md:px-8">
      <LoadingState label="Chargement de l'écran…" rows={3} />
    </div>
  );
}

/** Accueil : mode mémorisé (chauffeur par défaut), puis dernière page visitée dans ce mode
 *  (Bon la première fois côté chauffeur, Tableau de bord côté bureau). */
function HomeRedirect() {
  const profile = useProfile();
  const mode = canSwitchMode(profile) ? readStoredMode() : "chauffeur";
  return <Navigate to={`/${routeAccueil(mode, readDernieresPages(), profile?.roles ?? [])}`} replace />;
}

function RouteById() {
  const { routeId = "" } = useParams();
  const profile = useProfile();
  // Ancienne adresse « Documents des chauffeurs » (front/ beta.38.1) : admin du bureau -> Chauffeurs, sinon Mes documents.
  if (routeId === "documents-chauffeurs") {
    const roles = profile?.roles ?? [];
    return <Navigate to={roles.includes("admin") && roles.includes("bureau") ? "/entreprise/equipe" : "/mes-documents"} replace />;
  }
  // Anciennes adresses du bureau (Tableau de bord, Planning, Projets, Sites…) : vers leur nouvelle place.
  if (routeId in REDIRECTIONS) {
    if (!profile?.roles.includes("bureau")) return <HomeRedirect />;
    return <Navigate to={`/${REDIRECTIONS[routeId]}`} replace />;
  }
  if (!isRouteId(routeId)) return <HomeRedirect />;
  // Écrans bureau : rôle bureau exigé (sinon retour à l'accueil, comme front/).
  if (getRoute(routeId).scope === "bureau" && !profile?.roles.includes("bureau")) return <HomeRedirect />;
  const Screen = SCREENS[routeId];
  return Screen ? (
    <Suspense fallback={<ScreenLoading />}>
      <Screen key={routeId} />
    </Suspense>
  ) : (
    // Toute route a son écran ; l'ancienne page générique « Rien pour le moment » est retirée.
    <HomeRedirect />
  );
}

/** `?demo=1&screen=…` (captures, noms d'écrans de front/) : pose le hash de
 *  l'écran demandé avant le montage du routeur, si aucun hash n'est donné. */
function applyDemoScreen(): void {
  const screen = demoScreenParam();
  const route = screen ? routeForDemoScreen(screen) : null;
  if (route && !window.location.hash) {
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${window.location.search}#/${route}`,
    );
  }
}

/** Routage en #/… (mêmes adresses que front/ : #/today, #/mes-lv…). */
export function AppRouter() {
  const { status } = useSession();
  useState(applyDemoScreen); // une seule fois, avant le premier rendu du routeur
  const legal = useLegalPage();
  if (legal) {
    const Page = legal === "conditions" ? ConditionsPage : ConfidentialitePage;
    return (
      <Suspense fallback={<SessionLoading label="Chargement…" />}>
        <Page />
      </Suspense>
    );
  }
  if (status === "loading")
    return <SessionLoading label="Ouverture de la session…" />;
  if (status === "hors-ligne")
    return (
      <Suspense fallback={<SessionLoading label="Chargement…" />}>
        <HorsReseauScreen />
      </Suspense>
    );
  if (status !== "ready") {
    const Screen =
      status === "config-error"
        ? ConfigErrorScreen
        : status === "signed-out"
          ? LoginScreen
          : UnauthorizedScreen;
    return (
      <Suspense fallback={<SessionLoading label="Chargement…" />}>
        <Screen />
      </Suspense>
    );
  }
  return (
    <HashRouter>
      <Suspense fallback={null}>
        <PasskeyEnrollOffer />
        <SignatureFlow />
      </Suspense>
      <PdfViewer />
      <QuickCreateHost />
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<HomeRedirect />} />
          <Route path=":routeId" element={<RouteById />} />
          {/* Section d'une page du bureau (#/clients/articles) : lien direct et retour arrière. */}
          <Route path=":routeId/:section" element={<RouteById />} />
          <Route path="*" element={<HomeRedirect />} />
        </Route>
      </Routes>
    </HashRouter>
  );
}
