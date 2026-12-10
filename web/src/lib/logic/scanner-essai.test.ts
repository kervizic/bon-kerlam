import { describe, expect, it } from "vitest";
import {
  aireQuad, coinsBords, coinsDepuisScanic, placeLoupe, pivoterCoins, quadValide, versEcran, versImage, vueAjustee, zoomer,
} from "./scanner-essai";

describe("cadrage (essai du scanner)", () => {
  it("coins aux bords et coins Scanic ordonnés (haut gauche, haut droit, bas droit, bas gauche)", () => {
    expect(coinsBords(100, 50)).toEqual([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 50 }, { x: 0, y: 50 }]);
    expect(coinsDepuisScanic({ topLeft: { x: 1, y: 2 }, topRight: { x: 3, y: 4 }, bottomRight: { x: 5, y: 6 }, bottomLeft: { x: 7, y: 8 } })).toEqual([
      { x: 1, y: 2 }, { x: 3, y: 4 }, { x: 5, y: 6 }, { x: 7, y: 8 },
    ]);
    expect(coinsDepuisScanic(null)).toBeNull();
    expect(coinsDepuisScanic({ topLeft: { x: Number.NaN, y: 0 }, topRight: { x: 0, y: 0 }, bottomRight: { x: 0, y: 0 }, bottomLeft: { x: 0, y: 0 } })).toBeNull();
  });
  it("pivot de 90° : les coins suivent l'image, l'ordre reste haut gauche d'abord ; 4 pivots = retour", () => {
    const c = coinsBords(200, 100);
    const p = pivoterCoins(c, 100); // image devenue 100 × 200
    expect(p).toEqual([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 200 }, { x: 0, y: 200 }]);
    let q = [{ x: 10, y: 20 }, { x: 150, y: 15 }, { x: 160, y: 90 }, { x: 5, y: 80 }];
    const dims = [[200, 100], [100, 200]];
    for (let i = 0; i < 4; i++) q = pivoterCoins(q, dims[i % 2]![1]!);
    expect(q).toEqual([{ x: 10, y: 20 }, { x: 150, y: 15 }, { x: 160, y: 90 }, { x: 5, y: 80 }]);
  });
  it("vue ajustée, aller-retour écran / image", () => {
    const v = vueAjustee(1000, 500, 400, 400, 0);
    expect(v.k).toBeCloseTo(0.4);
    const p = { x: 250, y: 125 };
    expect(versImage(versEcran(p, v), v)).toEqual(p);
  });
  it("zoom : le point sous les doigts reste en place ; borné", () => {
    const v = vueAjustee(1000, 500, 400, 400, 0);
    const centre = { x: 200, y: 200 };
    const sous = versImage(centre, v);
    const z = zoomer(v, centre, 2, v.k);
    expect(z.k).toBeCloseTo(v.k * 2);
    const apres = versImage(centre, z);
    expect(apres.x).toBeCloseTo(sous.x);
    expect(apres.y).toBeCloseTo(sous.y);
    expect(zoomer(v, centre, 0.1, v.k).k).toBe(v.k); // jamais plus petit que l'image entière
    expect(zoomer(v, centre, 100, v.k).k).toBeCloseTo(v.k * 8);
  });
  it("loupe au-dessus du doigt, dessous près du haut, jamais hors de la zone", () => {
    expect(placeLoupe({ x: 200, y: 300 }, 120, 400)).toEqual({ x: 140, y: 140 });
    expect(placeLoupe({ x: 200, y: 50 }, 120, 400).y).toBe(90);
    expect(placeLoupe({ x: 5, y: 300 }, 120, 400).x).toBe(0);
    expect(placeLoupe({ x: 398, y: 300 }, 120, 400).x).toBe(280);
  });
  it("quadrilatère valide : convexe ; coins croisés refusés ; aire", () => {
    const ok = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }];
    expect(quadValide(ok)).toBe(true);
    expect(quadValide([ok[0]!, ok[2]!, ok[1]!, ok[3]!])).toBe(false);
    expect(aireQuad(ok)).toBe(100);
  });
});
