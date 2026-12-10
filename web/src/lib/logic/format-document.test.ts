import { describe, expect, it } from "vitest";
import { FORMATS, formatDuType, rapportReel, tailleSortie, type Pt } from "./format-document";
import { ordonner } from "./scanner-lignes";

/** Rectangle l × h (mm) incliné de `bascule`° vers l'arrière et tourné de `rot`° dans l'image,
 *  vu par un appareil de focale f (px) ; coins haut gauche, haut droit, bas droit, bas gauche. */
function vue(l: number, h: number, bascule: number, rot = 0, W = 3000, H = 4000, f = 3200): Pt[] {
  const t = (bascule * Math.PI) / 180, r = (rot * Math.PI) / 180, k = 25;
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => {
    const X0 = (sx! * l * k) / 2, Y0 = (sy! * h * k) / 2;
    const Y = Y0 * Math.cos(t), Z = 9000 + Y0 * Math.sin(t);
    const x = (f * X0) / Z, y = (f * Y) / Z;
    return { x: W / 2 + x * Math.cos(r) - y * Math.sin(r), y: H / 2 + x * Math.sin(r) + y * Math.cos(r) };
  });
}
const vueF = (l: number, h: number, b: number, f: number) => vue(l, h, b, 0, 3000, 4000, f);
const rapport = (s: { width: number; height: number }) => s.width / s.height;
const proche = (a: number, b: number, tol = 0.01) => Math.abs(a / b - 1) <= tol;

describe("format imposé par le type (Manu 10/12/2026)", () => {
  it("liste fermée : permis, carte conducteur, carte CQC = carte ; CACES = A4 ou bande ; AIPR, autre, documents partagés = A4", () => {
    expect(formatDuType("permis")).toBe("carte");
    expect(formatDuType("carte_conducteur")).toBe("carte");
    expect(formatDuType("fco_fimo")).toBe("carte");
    expect(formatDuType("caces")).toBe("caces");
    expect(formatDuType("aipr")).toBe("a4");
    expect(formatDuType("autre")).toBe("a4");
    expect(formatDuType(null)).toBe("a4");
    expect(formatDuType("partage")).toBe("a4");
    expect(FORMATS.carte).toBeCloseTo(85.6 / 54, 4);
    expect(FORMATS.a4).toBeCloseTo(297 / 210, 4);
    expect(FORMATS.bande).toBeCloseTo(210 / 99, 4);
  });

  it("le rapport réel se retrouve malgré la perspective (là où les côtés vus se trompent)", () => {
    for (const b of [0, 20, 35, 50]) {
      const q = vue(85.6, 54, b);
      expect(proche(rapportReel(q, 3000, 4000), 85.6 / 54, 0.04), `bascule ${b}°`).toBe(true);
    }
  });

  for (const [type, l, h, attendu] of [
    ["permis", 85.6, 54, 85.6 / 54],
    ["carte_conducteur", 85.6, 54, 85.6 / 54],
    ["fco_fimo", 85.6, 54, 85.6 / 54],
    ["aipr", 210, 297, 210 / 297],
    ["autre", 297, 210, 297 / 210],
    ["caces", 210, 297, 210 / 297],
    ["caces", 210, 99, 210 / 99],
  ] as const)
    it(`${type} ${l}×${h} : sortie aux proportions exactes du format, à plat et en biais`, () => {
      for (const b of [0, 25, 45]) {
        const s = tailleSortie(formatDuType(type), vue(l, h, b), 3000, 4000);
        expect(proche(rapport(s), attendu), `bascule ${b}° : ${s.width}×${s.height}`).toBe(true);
        expect(Math.max(s.width, s.height)).toBeLessThanOrEqual(2000);
      }
    });

  it("photo tournée d'un quart de tour (« Pivoter » non fait) : la carte sort debout, le pivot la remet à plat", () => {
    // Coins dans l'ORDRE DE L'IMAGE (haut gauche d'abord), comme les rend le détecteur.
    const deboutQ = ordonner(vue(85.6, 54, 25, 90));
    const s = tailleSortie("carte", deboutQ, 3000, 4000);
    expect(proche(rapport(s), 54 / 85.6), `${s.width}×${s.height}`).toBe(true);
    // « Pivoter » : image et coins tournés d'un quart de tour (règle de l'écran de cadrage).
    const pivot = ordonner(deboutQ.map((p) => ({ x: 4000 - p.y, y: p.x })));
    const s2 = tailleSortie("carte", pivot, 4000, 3000);
    expect(proche(rapport(s2), 85.6 / 54), `${s2.width}×${s2.height}`).toBe(true);
  });

  it("CACES : A4 et bande d'un tiers d'A4 départagés, même en biais ; jamais de bande en 4", () => {
    for (const b of [0, 30, 45]) {
      expect(proche(rapport(tailleSortie("caces", vue(210, 99, b), 3000, 4000)), 210 / 99)).toBe(true);
      expect(proche(rapport(tailleSortie("caces", vue(297, 210, b), 3000, 4000)), 297 / 210)).toBe(true);
      // Bande en 4 (210 × 74) : jamais produite, arrondie à la bande en 3.
      expect(proche(rapport(tailleSortie("caces", vue(210, 74, b), 3000, 4000)), 210 / 99)).toBe(true);
    }
  });

  it("CACES : départage robuste à la focale réelle de l'appareil (0,5 à 0,85 diagonale), jusqu'à 45° de biais", () => {
    for (const f of [2400, 3000, 3600, 4200])
      for (const b of [0, 30, 45]) {
        const a4 = tailleSortie("caces", vueF(297, 210, b, f), 3000, 4000);
        const bande = tailleSortie("caces", vueF(210, 99, b, f), 3000, 4000);
        expect(proche(rapport(a4), 297 / 210), `A4 f=${f} ${b}°`).toBe(true);
        expect(proche(rapport(bande), 210 / 99), `bande f=${f} ${b}°`).toBe(true);
      }
  });
});
