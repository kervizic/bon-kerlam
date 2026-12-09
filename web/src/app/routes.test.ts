// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  BOTTOM_BAR,
  defaultRouteForMode,
  modeForRoute,
  ROUTES,
  routeForDemoScreen,
  routesForMode,
  lireDernieresPages,
  routeAccueil,
} from "./routes";

describe("routes (parité front/)", () => {
  it("mêmes 15 routes que front/assets/app.js", () => {
    expect(ROUTES.map((r) => r.id).sort()).toEqual(
      [
        "dashboard", "today", "mes-lv", "reglages", "lv", "planning", "projets", "clients",
        "sites", "camions", "chauffeurs", "articles", "prestations", "utilisateurs", "mes-documents",
      ].sort(),
    );
  });

  it("accueil par mode", () => {
    expect(defaultRouteForMode("chauffeur")).toBe("mes-lv");
    expect(defaultRouteForMode("bureau")).toBe("dashboard");
  });

  it("une route bascule le mode ; les routes communes le gardent", () => {
    expect(modeForRoute("today", "bureau", true)).toBe("chauffeur");
    expect(modeForRoute("clients", "chauffeur", true)).toBe("bureau");
    expect(modeForRoute("reglages", "bureau", true)).toBe("bureau");
    expect(modeForRoute("mes-documents", "chauffeur", true)).toBe("chauffeur");
  });

  it("sans droit bureau : toujours Chauffeur", () => {
    expect(modeForRoute("clients", "chauffeur", false)).toBe("chauffeur");
  });

  it("menus : routes du mode puis communes, sans doublon", () => {
    expect(routesForMode("chauffeur").map((r) => r.id)).toEqual(["today", "mes-lv", "mes-documents", "reglages"]);
    expect(routesForMode("bureau").map((r) => r.id)).toContain("utilisateurs");
    expect(routesForMode("bureau").map((r) => r.id)).not.toContain("today");
  });

  it("barre du bas : uniquement des routes visibles dans le mode", () => {
    for (const mode of ["chauffeur", "bureau"] as const) {
      const ids = routesForMode(mode).map((r) => r.id);
      for (const id of BOTTOM_BAR[mode]) expect(ids).toContain(id);
    }
  });

  it("écrans de démo de front/ (screen=…)", () => {
    expect(routeForDemoScreen("aujourdhui")).toBe("today");
    expect(routeForDemoScreen("tableau-de-bord")).toBe("dashboard");
    expect(routeForDemoScreen("site-picker")).toBe("today");
    expect(routeForDemoScreen("clients")).toBe("clients");
    expect(routeForDemoScreen("inconnu")).toBeNull();
  });
});

describe("page d'ouverture (Manu 09/12/2026)", () => {
  it("rien de mémorisé : Bon côté chauffeur, Tableau de bord côté bureau", () => {
    expect(routeAccueil("chauffeur", {}, ["chauffeur"])).toBe("today");
    expect(routeAccueil("bureau", {}, ["bureau"])).toBe("dashboard");
  });
  it("dernière page de la vue, si valide et permise", () => {
    expect(routeAccueil("chauffeur", { chauffeur: "mes-documents" }, ["chauffeur"])).toBe("mes-documents");
    expect(routeAccueil("bureau", { bureau: "planning" }, ["bureau"])).toBe("planning");
    expect(routeAccueil("chauffeur", { chauffeur: "planning" }, ["chauffeur", "bureau"])).toBe("today"); // page d'une autre vue
    expect(routeAccueil("bureau", { bureau: "planning" }, ["chauffeur"])).toBe("dashboard"); // non permise
    expect(routeAccueil("chauffeur", { chauffeur: "nimporte-quoi" }, ["chauffeur"])).toBe("today");
  });
  it("lecture tolérante", () => {
    expect(lireDernieresPages(null)).toEqual({});
    expect(lireDernieresPages("pas du json")).toEqual({});
    expect(lireDernieresPages("[1,2]")).toEqual({});
    expect(lireDernieresPages('{"chauffeur":"mes-lv","bureau":3}')).toEqual({ chauffeur: "mes-lv" });
  });
});
