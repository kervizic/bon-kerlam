import { describe, expect, it } from "vitest";
import { doublonRaisons, fusionReady } from "./fusion";

const base = { id_a: 1, nom_a: "A", id_b: 2, nom_b: "B", score_nom: 0, meme_adresse: false };

describe("doublonRaisons : raisons réelles du rapprochement (vues serveur 0022)", () => {
  it("même adresse et noms proches", () => {
    expect(doublonRaisons({ ...base, meme_adresse: true, score_nom: 0.62 }).raisons).toEqual(["même adresse", "noms proches (ressemblance 62 %)"]);
  });
  it("GPS sous 120 m : raison ; au-delà : simple contexte", () => {
    expect(doublonRaisons({ ...base, distance_m: 42.4 }).raisons).toEqual(["à 42 m l'un de l'autre (GPS)"]);
    expect(doublonRaisons({ ...base, distance_m: 0 }).raisons).toEqual(["même position GPS"]);
    const loin = doublonRaisons({ ...base, score_nom: 0.5, distance_m: 3400 });
    expect(loin.raisons).toEqual(["noms proches (ressemblance 50 %)"]);
    expect(loin.contexte).toBe("Distance GPS : 3,4 km.");
  });
  it("même SIREN (clients) ; noms sous le seuil non cités", () => {
    expect(doublonRaisons({ ...base, meme_siren: true, score_nom: 0.3 }).raisons).toEqual(["même SIREN"]);
  });
  it("aucune raison connue : liste vide (l'interface le dit)", () => {
    expect(doublonRaisons(base)).toEqual({ raisons: [], contexte: null });
  });
});

describe("fusionReady", () => {
  it("deux fiches et une gardée cochée", () => {
    expect(fusionReady(new Set(["1", "2"]), "1")).toBe(true);
    expect(fusionReady(new Set(["1"]), "1")).toBe(false);
  });
});
