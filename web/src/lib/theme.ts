/**
 * Thème Auto / Clair / Sombre. Mêmes valeurs que front/ (« auto », « clair »,
 * « sombre ») et même mécanisme : « Auto » = aucun attribut sur <html>, le CSS
 * suit prefers-color-scheme ; « clair » / « sombre » = <html data-theme="…">.
 * La préférence est mémorisée sur l'appareil (localStorage, clé STORAGE.local.theme).
 */
import { useSyncExternalStore } from "react";
import { demoThemeParam } from "./demo";
import { readStorage, writeStorage } from "./safe-storage";
import { STORAGE } from "./storage-keys";

export type ThemePreference = "auto" | "clair" | "sombre";
export type ResolvedTheme = "clair" | "sombre";

export const THEME_OPTIONS: ReadonlyArray<{ value: ThemePreference; label: string }> = [
  { value: "auto", label: "Auto (système)" },
  { value: "clair", label: "Clair" },
  { value: "sombre", label: "Sombre" },
];

export function parseThemePreference(raw: string | null | undefined): ThemePreference {
  return raw === "clair" || raw === "sombre" ? raw : "auto";
}

export function resolveTheme(pref: ThemePreference, systemDark: boolean): ResolvedTheme {
  if (pref === "auto") return systemDark ? "sombre" : "clair";
  return pref;
}

const DARK_QUERY = "(prefers-color-scheme: dark)";
const listeners = new Set<() => void>();

/** Préférence forcée par `?demo=1&theme=…` (captures) : non mémorisée. */
let override: ThemePreference | null = null;

export function getThemePreference(): ThemePreference {
  return override ?? parseThemePreference(readStorage(STORAGE.local.theme));
}

function systemPrefersDark(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia(DARK_QUERY).matches
    : false;
}

/** Couleur de la barre d'état par thème : celle du bandeau (--surface-3). */
export const THEME_COLOR: Record<ResolvedTheme, string> = { clair: "#ffffff", sombre: "#292928" };

export function applyThemeToDocument(pref: ThemePreference, root = document.documentElement): void {
  if (pref === "auto") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", pref);
  // Thème forcé dans l'appli : les deux balises theme-color (clair / sombre selon le
  // système) prennent la couleur du thème choisi, sinon chacune garde la sienne.
  for (const m of Array.from(root.ownerDocument.querySelectorAll<HTMLMetaElement>("meta[name=theme-color][data-theme-color]"))) {
    const own = m.dataset.themeColor === "sombre" ? "sombre" : "clair";
    m.content = THEME_COLOR[pref === "auto" ? own : pref];
  }
}

export function setThemePreference(pref: ThemePreference): void {
  override = null;
  writeStorage(STORAGE.local.theme, pref === "auto" ? null : pref);
  applyThemeToDocument(pref);
  listeners.forEach((l) => l());
}

/** À appeler une fois au démarrage, avant le premier rendu. */
export function initTheme(): void {
  override = demoThemeParam();
  applyThemeToDocument(getThemePreference());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const mql = typeof window.matchMedia === "function" ? window.matchMedia(DARK_QUERY) : null;
  mql?.addEventListener("change", listener);
  // Autre onglet de l'appli qui change le thème.
  const onStorage = (e: StorageEvent) => {
    if (e.key !== STORAGE.local.theme) return;
    applyThemeToDocument(getThemePreference());
    listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    mql?.removeEventListener("change", listener);
    window.removeEventListener("storage", onStorage);
  };
}

function snapshot(): string {
  const pref = getThemePreference();
  return `${pref}:${resolveTheme(pref, systemPrefersDark())}`;
}

export function useTheme(): {
  preference: ThemePreference;
  resolved: ResolvedTheme;
  setPreference: (pref: ThemePreference) => void;
} {
  const snap = useSyncExternalStore(subscribe, snapshot, () => "auto:clair");
  const [preference, resolved] = snap.split(":") as [ThemePreference, ResolvedTheme];
  return { preference, resolved, setPreference: setThemePreference };
}

export { themeBootScript } from "./theme-boot";
