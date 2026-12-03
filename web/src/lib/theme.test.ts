import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { mockMatchMedia } from "@/test/match-media";
import { STORAGE } from "./storage-keys";
import {
  initTheme,
  parseThemePreference,
  resolveTheme,
  setThemePreference,
  themeBootScript,
  useTheme,
} from "./theme";

function setUrl(search: string) {
  window.history.replaceState(null, "", `/react/${search}`);
}

describe("thème", () => {
  beforeEach(() => setUrl(""));

  it("valeurs identiques à front/ ; tout le reste = auto", () => {
    expect(parseThemePreference("clair")).toBe("clair");
    expect(parseThemePreference("sombre")).toBe("sombre");
    expect(parseThemePreference("dark")).toBe("auto");
    expect(parseThemePreference(null)).toBe("auto");
  });

  it("Auto suit le système", () => {
    expect(resolveTheme("auto", true)).toBe("sombre");
    expect(resolveTheme("auto", false)).toBe("clair");
    expect(resolveTheme("clair", true)).toBe("clair");
  });

  it("choix manuel : data-theme sur <html> + mémorisé ; Auto : attribut retiré", () => {
    mockMatchMedia(() => false);
    setThemePreference("sombre");
    expect(document.documentElement.getAttribute("data-theme")).toBe("sombre");
    expect(localStorage.getItem(STORAGE.local.theme)).toBe("sombre");
    setThemePreference("auto");
    expect(document.documentElement.hasAttribute("data-theme")).toBe(false);
    expect(localStorage.getItem(STORAGE.local.theme)).toBeNull();
  });

  it("useTheme se met à jour quand le système passe en sombre (Auto)", () => {
    const mm = mockMatchMedia(() => false);
    const { result } = renderHook(() => useTheme());
    expect(result.current).toMatchObject({ preference: "auto", resolved: "clair" });
    mockMatchMedia((q) => q.includes("dark"));
    // le nouveau mock remplace matchMedia ; on notifie via l'ancien abonnement
    act(() => mm.emit("(prefers-color-scheme: dark)", true));
    expect(result.current.resolved).toBe("sombre");
  });

  it("?demo=1&theme=sombre force le thème sans écraser la préférence", () => {
    mockMatchMedia(() => false);
    localStorage.setItem(STORAGE.local.theme, "clair");
    setUrl("?demo=1&theme=sombre");
    initTheme();
    expect(document.documentElement.getAttribute("data-theme")).toBe("sombre");
    expect(localStorage.getItem(STORAGE.local.theme)).toBe("clair");
  });

  it("theme=… ignoré hors mode démo", () => {
    mockMatchMedia(() => false);
    setUrl("?theme=sombre");
    initTheme();
    expect(document.documentElement.hasAttribute("data-theme")).toBe(false);
  });

  it("le script de démarrage applique la préférence enregistrée avant le rendu", () => {
    localStorage.setItem(STORAGE.local.theme, "sombre");
    new Function(themeBootScript(STORAGE.local.theme))();
    expect(document.documentElement.getAttribute("data-theme")).toBe("sombre");
    document.documentElement.removeAttribute("data-theme");
    localStorage.setItem(STORAGE.local.theme, "n'importe quoi");
    new Function(themeBootScript(STORAGE.local.theme))();
    expect(document.documentElement.hasAttribute("data-theme")).toBe(false);
    setUrl("?demo=1&theme=clair");
    new Function(themeBootScript(STORAGE.local.theme))();
    expect(document.documentElement.getAttribute("data-theme")).toBe("clair");
  });
});
