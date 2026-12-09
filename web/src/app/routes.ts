/**
 * Routes de l'application : mêmes identifiants que front/ (#/today, #/mes-lv…),
 * donc mêmes liens de démo et mêmes favoris. Logique Chauffeur / Bureau reprise
 * de front/assets/app.js (ROUTES, SHARED_ROUTES, CHAUFFEUR_ROUTES,
 * defaultRouteForMode, maybeSwitchModeForRoute, openDemoScreen).
 */
import type { LucideIcon } from "lucide-react";
import {
  Building2,
  CalendarDays,
  ClipboardList,
  Container,
  FolderKanban,
  IdCard,
  LayoutDashboard,
  List,
  MapPin,
  NotebookPen,
  Package,
  Settings,
  UserRound,
  Users,
  Wrench,
} from "lucide-react";

export type ViewMode = "chauffeur" | "bureau";
export type RouteScope = ViewMode | "shared";

export interface AppRoute {
  id: string;
  label: string;
  /** Libellé court pour la barre du bas (mobile). */
  shortLabel?: string;
  icon: LucideIcon;
  scope: RouteScope;
}

export const ROUTES = [
  // Manu 08/12/2026 : « Aujourd'hui » trompait quand la date du bon n'est pas celle du
  // jour -> la page s'appelle « Bon » ; « Mes lettres » devient « Liste ».
  // Icônes choisies par Manu (08/12/2026) : notebook-pen (le camion est pris par « Chauffeur »).
  { id: "today", label: "Bon", icon: NotebookPen, scope: "chauffeur" },
  { id: "mes-lv", label: "Liste", icon: List, scope: "chauffeur" },
  { id: "dashboard", label: "Tableau de bord", shortLabel: "Tableau", icon: LayoutDashboard, scope: "bureau" },
  { id: "lv", label: "Lettres de voiture", shortLabel: "Lettres", icon: ClipboardList, scope: "bureau" },
  { id: "planning", label: "Planning", icon: CalendarDays, scope: "bureau" },
  { id: "projets", label: "Projets", icon: FolderKanban, scope: "bureau" },
  { id: "clients", label: "Clients", icon: Building2, scope: "bureau" },
  { id: "sites", label: "Sites", icon: MapPin, scope: "bureau" },
  { id: "camions", label: "Camions", icon: Container, scope: "bureau" },
  { id: "chauffeurs", label: "Chauffeurs", icon: UserRound, scope: "bureau" },
  { id: "articles", label: "Articles", icon: Package, scope: "bureau" },
  { id: "prestations", label: "Prestations", icon: Wrench, scope: "bureau" },
  { id: "utilisateurs", label: "Utilisateurs", icon: Users, scope: "bureau" },
  // id-card : une carte, « ça coupe avec les bons » (Manu).
  { id: "mes-documents", label: "Documents", icon: IdCard, scope: "shared" },
  { id: "reglages", label: "Réglages", icon: Settings, scope: "shared" },
] as const satisfies ReadonlyArray<AppRoute>;

export type RouteId = (typeof ROUTES)[number]["id"];

const BY_ID = new Map<string, AppRoute>(ROUTES.map((r) => [r.id, r]));

export function isRouteId(id: string): id is RouteId {
  return BY_ID.has(id);
}

export function getRoute(id: RouteId): AppRoute {
  return BY_ID.get(id)!;
}

/** Entrées du menu (latéral ou « Plus ») pour un mode : ses routes puis les communes. */
export function routesForMode(mode: ViewMode): AppRoute[] {
  return ROUTES.filter((r) => r.scope === mode || r.scope === "shared");
}

/**
 * Barre du bas (mobile). Chauffeur (Manu 08/12/2026) : 4 onglets, plus de « … » :
 * tout ce que contenait ce menu est dans la barre (Bon, Liste, Documents,
 * Réglages) et la déconnexion dans Réglages. Bureau : 3 raccourcis + « Plus »
 * (le menu reste utile : 12 sections).
 */
export const BOTTOM_BAR: Record<ViewMode, RouteId[]> = {
  chauffeur: ["today", "mes-lv", "mes-documents", "reglages"],
  bureau: ["dashboard", "lv", "planning"],
};

/** Le mode a-t-il un onglet « Plus » (menu complet) dans la barre du bas ? */
export const BOTTOM_BAR_MORE: Record<ViewMode, boolean> = { chauffeur: false, bureau: true };

/** Accueil : chauffeur = liste des lettres non signées ; bureau = tableau de bord. */
export function defaultRouteForMode(mode: ViewMode): RouteId {
  return mode === "bureau" ? "dashboard" : "mes-lv";
}

/**
 * Page d'ouverture (Manu 09/12/2026 : « On ouvre sur bon la première fois puis là où on
 * était pour les suivantes ») : dernière page visitée dans ce mode, mémorisée sur
 * l'appareil, si elle existe, appartient à ce mode et est permise ; sinon Bon (chauffeur)
 * ou Tableau de bord (bureau, inchangé). Seul l'onglet est mémorisé, jamais une lettre.
 */
export const ACCUEIL_PAR_DEFAUT: Record<ViewMode, RouteId> = { chauffeur: "today", bureau: "dashboard" };

export type DernieresPages = Partial<Record<ViewMode, string>>;

/** Lecture tolérante de la valeur mémorisée (illisible -> rien). */
export function lireDernieresPages(brut: string | null): DernieresPages {
  try {
    const v = JSON.parse(brut ?? "null") as unknown;
    if (!v || typeof v !== "object" || Array.isArray(v)) return {};
    const o = v as Record<string, unknown>;
    const out: DernieresPages = {};
    for (const m of ["chauffeur", "bureau"] as const) if (typeof o[m] === "string") out[m] = o[m] as string;
    return out;
  } catch {
    return {};
  }
}

export function routeAccueil(mode: ViewMode, memo: DernieresPages, roles: readonly string[]): RouteId {
  const r = memo[mode];
  if (r && isRouteId(r)) {
    const scope = getRoute(r).scope;
    const permis = scope !== "bureau" || roles.includes("bureau");
    if (permis && (scope === "shared" || scope === mode)) return r;
  }
  return ACCUEIL_PAR_DEFAUT[mode];
}

/**
 * Mode à afficher pour une route donnée (cohérence navigation / contenu) : une
 * route chauffeur bascule en Chauffeur, une route bureau en Bureau, une route
 * commune garde le mode courant. Sans droit de bascule : toujours Chauffeur.
 */
export function modeForRoute(route: RouteId, current: ViewMode, canSwitch: boolean): ViewMode {
  if (!canSwitch) return "chauffeur";
  const scope = getRoute(route).scope;
  return scope === "shared" ? current : scope;
}

/** `?demo=1&screen=…` : noms d'écrans de front/ (captures CI) -> route. */
export const DEMO_SCREENS: Record<string, RouteId> = {
  aujourdhui: "today",
  tour: "today",
  "site-picker": "today",
  "mes-lv": "mes-lv",
  "tableau-de-bord": "dashboard",
  chauffeurs: "chauffeurs",
  planning: "planning",
  projets: "projets",
  clients: "clients",
  sites: "sites",
  camions: "camions",
  articles: "articles",
  prestations: "prestations",
  utilisateurs: "utilisateurs",
  reglages: "reglages",
  "mes-documents": "mes-documents",
};

export function routeForDemoScreen(screen: string): RouteId | null {
  if (screen in DEMO_SCREENS) return DEMO_SCREENS[screen]!;
  return isRouteId(screen) ? screen : null;
}
