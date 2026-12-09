/**
 * Mode démo (`?demo=1`), repris de front/assets/data.js : jeu de données fictif,
 * aucun appel réseau. Sert aux captures et aux tests. Paramètres optionnels :
 * - `screen=<écran>` ouvre directement un écran (noms de front/, cf. DEMO_SCREENS) ;
 * - `theme=clair|sombre` force le thème sans toucher à la préférence enregistrée ;
 * - `etat=chargement|vide|erreur` (nouveau, démo uniquement) force l'état des pages
 *   de la coquille pour vérifier les états standard.
 */
import type { ThemePreference } from "./theme";

function params(): URLSearchParams {
  return new URLSearchParams(typeof window === "undefined" ? "" : window.location.search);
}

/**
 * Démo interne (Manu 06/12/2026 : « supprime la démo ») : disponible SEULEMENT
 * dans le build de test (`vite build --mode demo`, Vitest). Dans le build de
 * production, VITE_DEMO vaut "" : `?demo=1` est ignoré et le module de fausses
 * données est remplacé par un module vide (vite.config.ts).
 */
export const DEMO_AVAILABLE: boolean = import.meta.env.VITE_DEMO === "1";

export function isDemoMode(): boolean {
  return DEMO_AVAILABLE && params().get("demo") === "1";
}

export function demoScreenParam(): string | null {
  return isDemoMode() ? params().get("screen") || null : null;
}

export function demoThemeParam(): Exclude<ThemePreference, "auto"> | null {
  if (!isDemoMode()) return null;
  const t = params().get("theme");
  return t === "clair" || t === "sombre" ? t : null;
}

export type DemoPageState = "chargement" | "vide" | "erreur";

export function demoPageStateParam(): DemoPageState | null {
  if (!isDemoMode()) return null;
  const s = params().get("etat");
  return s === "chargement" || s === "vide" || s === "erreur" ? s : null;
}

/** Démo uniquement : `&lent=MS` retarde chaque accès aux données (captures « pendant le chargement »). */
export function demoLatenceParam(): number {
  if (!isDemoMode()) return 0;
  const n = Number(params().get("lent") ?? 0);
  return Number.isFinite(n) && n > 0 ? Math.min(n, 30_000) : 0;
}
