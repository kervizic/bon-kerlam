/**
 * Routes de l'application : mêmes identifiants que front/ (#/today, #/mes-lv…),
 * donc mêmes liens de démo et mêmes favoris. Logique Chauffeur / Bureau reprise
 * de front/assets/app.js (ROUTES, SHARED_ROUTES, CHAUFFEUR_ROUTES,
 * defaultRouteForMode, maybeSwitchModeForRoute, openDemoScreen).
 */
import type { LucideIcon } from "lucide-react";
import { Briefcase, Building2, ClipboardList, IdCard, List, NotebookPen, Settings } from "lucide-react";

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
  // Bureau (Manu 09/12/2026) : quatre menus, Lettres · Clients · Entreprise · Réglages. Les anciens
  // écrans (Tableau de bord, Planning, Projets, Sites, Camions, Chauffeurs, Articles, Prestations,
  // Utilisateurs) sont des sections de ces pages ou retirés : voir REDIRECTIONS.
  { id: "lv", label: "Lettres", icon: ClipboardList, scope: "bureau" },
  { id: "clients", label: "Clients", icon: Building2, scope: "bureau" },
  { id: "entreprise", label: "Entreprise", icon: Briefcase, scope: "bureau" },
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

/**
 * Menus par vue (barre du haut sur ordinateur, barre du bas sur téléphone). Bureau (Manu
 * 09/12/2026) : Lettres · Clients · Entreprise · Réglages. « Documents » (documents personnels)
 * reste dans la vue chauffeur ; son adresse reste ouverte au bureau.
 */
export const MENUS: Record<ViewMode, RouteId[]> = {
  chauffeur: ["today", "mes-lv", "mes-documents", "reglages"],
  bureau: ["lv", "clients", "entreprise", "reglages"],
};

/** Entrées du menu pour un mode. */
export function routesForMode(mode: ViewMode): AppRoute[] {
  return MENUS[mode].map((id) => getRoute(id));
}

/** Barre du bas (téléphone) : les mêmes menus, plus d'onglet « Plus ». */
export const BOTTOM_BAR: Record<ViewMode, RouteId[]> = MENUS;

/** Plus aucun mode n'a d'onglet « Plus » (le menu du bureau tient dans la barre). */
export const BOTTOM_BAR_MORE: Record<ViewMode, boolean> = { chauffeur: false, bureau: false };

/**
 * Anciennes adresses du bureau (favoris, liens) -> nouvelle place. Tableau de bord et Planning sont
 * retirés (Manu 09/12/2026) : vers Lettres. Rien n'est supprimé en base.
 */
export const REDIRECTIONS: Readonly<Record<string, string>> = {
  dashboard: "lv",
  planning: "lv",
  projets: "clients/sites-chantiers",
  sites: "clients/sites-chantiers",
  articles: "clients/articles",
  prestations: "clients/prestations",
  camions: "entreprise/camions",
  chauffeurs: "entreprise/equipe",
  utilisateurs: "entreprise/equipe",
};

/** Accueil : chauffeur = liste des lettres non signées ; bureau = Lettres. */
export function defaultRouteForMode(mode: ViewMode): RouteId {
  return mode === "bureau" ? "lv" : "mes-lv";
}

/**
 * Page d'ouverture (Manu 09/12/2026 : « On ouvre sur bon la première fois puis là où on
 * était pour les suivantes ») : dernière page visitée dans ce mode, mémorisée sur
 * l'appareil, si elle existe, appartient à ce mode et est permise ; sinon Bon (chauffeur)
 * ou Lettres (bureau). Seul l'onglet est mémorisé, jamais une lettre.
 */
export const ACCUEIL_PAR_DEFAUT: Record<ViewMode, RouteId> = { chauffeur: "today", bureau: "lv" };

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
export const DEMO_SCREENS: Record<string, string> = {
  aujourdhui: "today",
  tour: "today",
  "site-picker": "today",
  "mes-lv": "mes-lv",
  "tableau-de-bord": "lv",
  planning: "lv",
  lettres: "lv",
  clients: "clients",
  entreprise: "entreprise",
  chauffeurs: "entreprise/equipe",
  utilisateurs: "entreprise/equipe",
  camions: "entreprise/camions",
  projets: "clients/sites-chantiers",
  sites: "clients/sites-chantiers",
  articles: "clients/articles",
  prestations: "clients/prestations",
  reglages: "reglages",
  "mes-documents": "mes-documents",
};

export function routeForDemoScreen(screen: string): string | null {
  if (screen in DEMO_SCREENS) return DEMO_SCREENS[screen]!;
  if (screen in REDIRECTIONS) return REDIRECTIONS[screen]!;
  return isRouteId(screen) ? screen : null;
}
