import { describe, expect, it } from "vitest";
import { droites, ecartAngle, intersection, ordonner, quadsDepuisDroites } from "./scanner-lignes";
import { appuiCote, deformation, gradientCouleur, lisser, noteFormat, noter, rapportQuad, rentrer, RAPPORT_CARTE } from "./scanner-note";

/** Image RGBA : fond beige, carte bleue (rectangle tourné de 10°) au centre. */
function scene(w = 400, h = 300) {
  const data = new Uint8ClampedArray(w * h * 4);
  const cx = 200, cy = 150, a = (10 * Math.PI) / 180, L = 220, H = L / RAPPORT_CARTE;
  const coins = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => {
    const x = (sx! * L) / 2, y = (sy! * H) / 2;
    return { x: cx + x * Math.cos(a) - y * Math.sin(a), y: cy + x * Math.sin(a) + y * Math.cos(a) };
  });
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const dx = x - cx, dy = y - cy;
      const u = dx * Math.cos(-a) - dy * Math.sin(-a), v = dx * Math.sin(-a) + dy * Math.cos(-a);
      const dedans = Math.abs(u) < L / 2 && Math.abs(v) < H / 2;
      const i = (y * w + x) * 4;
      data.set(dedans ? [90, 140, 190, 255] : [215, 208, 196, 255], i);
      // trait fin du fond (même couleur des deux côtés) : ne doit pas compter comme un bord
      if (!dedans && Math.abs(y - 40) < 1) data.set([60, 60, 60, 255], i);
    }
  return { data, w, h, coins };
}

describe("note des candidats (scanner essai)", () => {
  const s = scene();
  // Même lissage que la détection (rayon 2).
  const lisse = lisser(s.data, s.w, s.h, 2);
  const c = gradientCouleur(lisse, s.w, s.h);
  c.rgba = lisse;

  it("format : carte au maximum, A4 un peu moins, autre format au plancher ; perspective tolérée", () => {
    expect(noteFormat(RAPPORT_CARTE)).toBeCloseTo(1);
    expect(noteFormat(Math.SQRT2)).toBeGreaterThan(0.8);
    expect(noteFormat(3)).toBe(0.4);
    expect(noteFormat(1.8, 0.3)).toBeGreaterThan(noteFormat(1.8, 0));
  });
  it("rapport et déformation d'un quadrilatère", () => {
    const r = [{ x: 0, y: 0 }, { x: 160, y: 0 }, { x: 160, y: 100 }, { x: 0, y: 100 }];
    expect(rapportQuad(r)).toBeCloseTo(1.6);
    expect(deformation(r)).toBeCloseTo(0);
    expect(deformation([{ x: 20, y: 0 }, { x: 140, y: 0 }, { x: 160, y: 100 }, { x: 0, y: 100 }])).toBeGreaterThan(0.2);
  });
  it("la vraie carte s'appuie sur ses bords ; un trait fin du fond ne compte pas", () => {
    for (let i = 0; i < 4; i++) expect(appuiCote(c, s.coins[i]!, s.coins[(i + 1) % 4]!)).toBeGreaterThan(0.8);
    expect(appuiCote(c, { x: 10, y: 40 }, { x: 390, y: 40 })).toBeLessThan(0.2);
  });
  it("la vraie carte est mieux notée qu'un candidat décalé ou trop petit", () => {
    const vrai = noter(c, s.coins).total;
    const decale = noter(c, s.coins.map((p) => ({ x: p.x + 25, y: p.y + 15 }))).total;
    expect(vrai).toBeGreaterThan(0.8);
    expect(decale).toBeLessThan(vrai - 0.3);
    expect(noter(c, rentrer(s.coins, 0.9)).total).toBe(0); // trop petit
  });
  it("droites -> quadrilatères : la carte est parmi les candidats, à 4 px près", () => {
    const ds = droites(c.mag, c.gx, c.gy, s.w, s.h, c.seuil, 24);
    const quads = quadsDepuisDroites(ds, s.w, s.h, 40);
    const ecart = (q: { x: number; y: number }[]) => Math.max(...q.map((p, i) => Math.hypot(p.x - s.coins[i]!.x, p.y - s.coins[i]!.y)));
    expect(Math.min(...quads.map(ecart))).toBeLessThan(4);
  });
  it("outils : écart d'angle, intersection, ordre des coins, rentrer", () => {
    expect(ecartAngle(2, 178)).toBe(4);
    expect(intersection({ theta: 0, rho: 10, votes: 0 }, { theta: 90, rho: 20, votes: 0 })).toEqual({ x: 10, y: 20 });
    const o = ordonner([{ x: 10, y: 10 }, { x: 0, y: 10 }, { x: 10, y: 0 }, { x: 0, y: 0 }]);
    expect(o).toEqual([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }]);
    expect(rentrer([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }], 0.02)[0]).toEqual({ x: 1, y: 1 });
  });
});
