// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  BOTTOM_BAR,
  BOTTOM_BAR_MORE,
  defaultRouteForMode,
  REDIRECTIONS,
  modeForRoute,
  ROUTES,
  routeForDemoScreen,
  routesForMode,
  lireDernieresPages,
  routeAccueil,
} from "./routes";

describe("routes (parité front/)", () => {
  it("routes : chauffeur inchangé ; bureau réduit à Lettres, Clients, Entreprise (Manu 09/12/2026)", () => {
    expect(ROUTES.map((r) => r.id).sort()).toEqual(["today", "mes-lv", "lv", "clients", "entreprise", "mes-documents", "reglages"].sort());
  });

  it("aucune ancienne entrée du bureau perdue : chacune redirige vers sa nouvelle place", () => {
    const anciennes = ["dashboard", "planning", "projets", "sites", "camions", "chauffeurs", "articles", "prestations", "utilisateurs"];
    for (const a of anciennes) expect(REDIRECTIONS[a], a).toBeTruthy();
    expect(REDIRECTIONS).toMatchObject({
      dashboard: "lv", planning: "lv",
      projets: "clients/sites-chantiers", sites: "clients/sites-chantiers",
      articles: "clients/articles", prestations: "clients/prestations",
      camions: "entreprise/camions", chauffeurs: "entreprise/equipe", utilisateurs: "entreprise/equipe",
    });
  });

  it("accueil par mode", () => {
    expect(defaultRouteForMode("chauffeur")).toBe("mes-lv");
    expect(defaultRouteForMode("bureau")).toBe("lv");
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

  it("menus : chauffeur inchangé ; bureau Lettres, Clients, Entreprise, Réglages", () => {
    expect(routesForMode("chauffeur").map((r) => r.id)).toEqual(["today", "mes-lv", "mes-documents", "reglages"]);
    expect(routesForMode("bureau").map((r) => r.id)).toEqual(["lv", "clients", "entreprise", "reglages"]);
    expect(routesForMode("bureau").map((r) => r.label)).toEqual(["Lettres", "Clients", "Entreprise", "Réglages"]);
    expect(BOTTOM_BAR.bureau).toEqual(["lv", "clients", "entreprise", "reglages"]);
    expect(BOTTOM_BAR_MORE).toEqual({ chauffeur: false, bureau: false }); // plus de « Plus »
  });

  it("barre du bas : uniquement des routes visibles dans le mode", () => {
    for (const mode of ["chauffeur", "bureau"] as const) {
      const ids = routesForMode(mode).map((r) => r.id);
      for (const id of BOTTOM_BAR[mode]) expect(ids).toContain(id);
    }
  });

  it("écrans de démo de front/ (screen=…)", () => {
    expect(routeForDemoScreen("aujourdhui")).toBe("today");
    expect(routeForDemoScreen("tableau-de-bord")).toBe("lv");
    expect(routeForDemoScreen("camions")).toBe("entreprise/camions");
    expect(routeForDemoScreen("site-picker")).toBe("today");
    expect(routeForDemoScreen("clients")).toBe("clients");
    expect(routeForDemoScreen("inconnu")).toBeNull();
  });
});

describe("page d'ouverture (Manu 09/12/2026)", () => {
  it("rien de mémorisé : Bon côté chauffeur, Lettres côté bureau", () => {
    expect(routeAccueil("chauffeur", {}, ["chauffeur"])).toBe("today");
    expect(routeAccueil("bureau", {}, ["bureau"])).toBe("lv");
  });
  it("dernière page de la vue, si valide et permise", () => {
    expect(routeAccueil("chauffeur", { chauffeur: "mes-documents" }, ["chauffeur"])).toBe("mes-documents");
    expect(routeAccueil("bureau", { bureau: "entreprise" }, ["bureau"])).toBe("entreprise");
    expect(routeAccueil("bureau", { bureau: "planning" }, ["bureau"])).toBe("lv"); // ancienne page retirée
    expect(routeAccueil("chauffeur", { chauffeur: "clients" }, ["chauffeur", "bureau"])).toBe("today"); // page d'une autre vue
    expect(routeAccueil("bureau", { bureau: "clients" }, ["chauffeur"])).toBe("lv"); // non permise
    expect(routeAccueil("chauffeur", { chauffeur: "nimporte-quoi" }, ["chauffeur"])).toBe("today");
  });
  it("lecture tolérante", () => {
    expect(lireDernieresPages(null)).toEqual({});
    expect(lireDernieresPages("pas du json")).toEqual({});
    expect(lireDernieresPages("[1,2]")).toEqual({});
    expect(lireDernieresPages('{"chauffeur":"mes-lv","bureau":3}')).toEqual({ chauffeur: "mes-lv" });
  });
});
