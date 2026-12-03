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

export function isDemoMode(): boolean {
  return params().get("demo") === "1";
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
