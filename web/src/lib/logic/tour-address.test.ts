// @vitest-environment node
/* tour-address.test.ts — logique du sélecteur d'adresse de chantier (beta.28). */
import { describe, expect, it } from "vitest";
import type { CompletionItem } from "./tour-address";
import {
  normAddr, matchesTokens, recentChantiers, buildCompletion,
  swapPatch, addressPatch, sitePatch, endpointLabel, endpointLatLon, coordsForText,
} from "./tour-address";

describe("tour-address", () => {
  it("coordsForText : garde le GPS si identique ou modif mineure, l'efface sinon", () => {
    const sources = [{ adresse: "18 rue du Chantier, 77400 Lagny-sur-Marne", lat: 48.87, lon: 2.70 }];
    // identique (casse/espaces) -> garde
    expect(coordsForText("18 Rue du Chantier, 77400 Lagny-sur-Marne", sources)).toStrictEqual({ lat: 48.87, lon: 2.70 });
    // modif mineure (même numéro + code postal, rue corrigée) -> garde
    expect(coordsForText("18 rue des Chantiers 77400 Lagny", sources)).toStrictEqual({ lat: 48.87, lon: 2.70 });
    // autre numéro -> efface
    expect(coordsForText("42 rue du Chantier, 77400 Lagny", sources)).toBe(null);
    // autre ville (code postal différent) -> efface
    expect(coordsForText("18 rue du Chantier, 75011 Paris", sources)).toBe(null);
    // texte vide -> null
    expect(coordsForText("", sources)).toBe(null);
    // source sans coords -> null
    expect(coordsForText("x", [{ adresse: "x" }])).toBe(null);
  });

  it("normAddr : accents, casse, ponctuation", () => {
    expect(normAddr("12 Rue de l'Église, 77400 Lagny")).toBe("12 rue de l eglise 77400 lagny");
    expect(normAddr(null)).toBe("");
  });

  it("matchesTokens : tolérant, ordre libre des mots", () => {
    const a = "12 rue des Peupliers, 77400 Lagny";
    expect(matchesTokens(a, "lagny peupliers")).toBe(true); // ordre inversé
    expect(matchesTokens(a, "12 peupliers")).toBe(true);
    expect(matchesTokens(a, "LAGNY")).toBe(true);           // casse
    expect(matchesTokens(a, "marseille")).toBe(false);
    expect(matchesTokens(a, "")).toBe(true);                // vide = tout passe
  });

  const USAGES = [
    { adresse: "Chantier A, Lagny", lat: 1, lon: 1, client_id: 10, derniere: "2026-11-17T10:00:00Z" },
    { adresse: "chantier a, lagny", lat: 1, lon: 1, client_id: 10, derniere: "2026-11-10T10:00:00Z" }, // doublon (casse)
    { adresse: "Chantier B, Meaux", lat: 2, lon: 2, client_id: 10, derniere: "2026-09-01T10:00:00Z" }, // >30j (hors "récents")
    { adresse: "Chantier C, Paris", lat: 3, lon: 3, client_id: 20, derniere: "2026-11-16T10:00:00Z" }, // autre client
  ];
  const NOW = Date.parse("2026-11-18T00:00:00Z");

  it("recentChantiers : client, 30j, dédup, tri, max", () => {
    const r = recentChantiers(USAGES, 10, NOW, { days: 30, max: 5 });
    expect(r.map((u) => u.adresse)).toStrictEqual(["Chantier A, Lagny"]); // B >30j exclu, doublon fusionné, C autre client
    // max respecté
    const many = Array.from({ length: 8 }, (_, i) => ({ adresse: `Ch ${i}`, client_id: 10, derniere: `2026-11-1${i % 9}T10:00:00Z` }));
    expect(recentChantiers(many, 10, NOW, { max: 5 }).length).toBe(5);
  });

  it("buildCompletion : ordre client -> autres -> sites -> BAN, dédoublonné", () => {
    const sites = [{ id: 1, nom: "Cemex Ivry", adresse: "Quai Ivry" }];
    const ban = [{ label: "Chantier D, Lyon", lat: 4, lon: 4 }];
    const r = buildCompletion({
      query: "chantier", usages: USAGES, clientId: 10, sites,
      siteLabel: (s) => s.nom, banResults: ban,
    });
    // 'chantier' matche A+B (client, A dédoublonné), C (autre), pas le site (Cemex), + BAN D.
    // Pas de filtre 30j ici (complétion = toutes dates).
    expect(r.map((x) => x.kind)).toStrictEqual(["client", "client", "autre", "ban"]);
    expect(r[0].adresse).toBe("Chantier A, Lagny");
    expect((r[2] as Extract<CompletionItem, { client_id: unknown }>).client_id).toBe(20);
    expect(r[3].adresse).toBe("Chantier D, Lyon");
  });

  it("buildCompletion : projets du client avec adresse en tête (beta.30)", () => {
    const projets = [
      { id: 1, nom: "Chantier Mairie", adresse: "Place de la Mairie, 77400 Lagny", lat: 1, lon: 2 },
      { id: 2, nom: "Projet sans adresse", adresse: null },
    ];
    const r = buildCompletion({
      query: "mairie", usages: USAGES, clientId: 10, sites: [], siteLabel: (s) => s.nom,
      banResults: [], projets,
    });
    expect(r[0].kind).toBe("projet");
    expect((r[0] as Extract<CompletionItem, { kind: "projet" }>).projet.id).toBe(1);
    expect(r[0].adresse).toBe("Place de la Mairie, 77400 Lagny");
    // le projet sans adresse n'apparaît pas dans la complétion d'adresse
    expect(!r.some((x) => x.kind === "projet" && x.projet && x.projet.id === 2)).toBeTruthy();
  });

  it("buildCompletion : les sites matchent et ne doublonnent pas la BAN", () => {
    const sites = [{ id: 1, nom: "Cemex Ivry", adresse: "Quai Ivry" }];
    const ban = [{ label: "Quai Ivry", lat: 4, lon: 4 }]; // même libellé qu'un site
    const r = buildCompletion({ query: "ivry", usages: [], clientId: 10, sites, siteLabel: (s) => s.nom, banResults: ban });
    expect(r.length).toBe(1); // le site d'abord, la BAN dédoublonnée (même norm)
    expect(r[0].kind).toBe("site");
  });

  it("swapPatch : inverse chargement et livraison (site + adresse)", () => {
    const tour = { site_chargement_id: 5, chargement_adresse: null, chargement_lat: null, chargement_lon: null,
      site_dechargement_id: null, dechargement_adresse: "Chantier X", dechargement_lat: 9, dechargement_lon: 8 };
    const p = swapPatch(tour);
    expect(p.site_chargement_id).toBe(null);
    expect(p.chargement_adresse).toBe("Chantier X");
    expect(p.chargement_lat).toBe(9);
    expect(p.site_dechargement_id).toBe(5);
    expect(p.dechargement_adresse).toBe(null);
  });

  it("addressPatch / sitePatch : effacent l'autre représentation", () => {
    const a = addressPatch("chargement", { adresse: "Rue Y", lat: 1, lon: 2 });
    expect(a.site_chargement_id).toBe(null);
    expect(a.chargement_adresse).toBe("Rue Y");
    const s = sitePatch("dechargement", "7");
    expect(s.site_dechargement_id).toBe(7);
    expect(s.dechargement_adresse).toBe(null);
    expect(s.dechargement_lat).toBe(null);
  });

  it("endpointLabel : adresse prioritaire, sinon site, sinon placeholder", () => {
    expect(endpointLabel({ chargement_adresse: "Chantier Z" }, "chargement", () => "SITE", "—")).toBe("Chantier Z");
    expect(endpointLabel({ site_chargement_id: 3 }, "chargement", (id) => "Cemex " + id, "—")).toBe("Cemex 3");
    expect(endpointLabel({}, "chargement", () => null, "Choisir…")).toBe("Choisir…");
  });

  it("endpointLatLon : adresse puis site", () => {
    expect(endpointLatLon({ dechargement_lat: 1, dechargement_lon: 2 }, "dechargement", null)).toStrictEqual({ lat: 1, lon: 2 });
    expect(endpointLatLon({ site_dechargement_id: 4 }, "dechargement", (_id) => ({ lat: 5, lon: 6 }))).toStrictEqual({ lat: 5, lon: 6 });
    expect(endpointLatLon({}, "chargement", () => null)).toBe(null);
  });
});
