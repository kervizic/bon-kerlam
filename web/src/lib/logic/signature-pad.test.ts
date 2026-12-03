// @vitest-environment node
/* signature-pad.test.ts — géométrie de l'export de signature (beta.33.2). */
import { describe, expect, it } from "vitest";
import { exportLayout, fitContain, strokesBBox } from "./signature-pad";

describe("signature-pad", () => {
  it("strokesBBox : englobe tous les points, null si vide", () => {
    expect(strokesBBox([])).toBe(null);
    expect(strokesBBox([[]])).toBe(null);
    const b = strokesBBox([[{ x: 10, y: 20 }, { x: 50, y: 5 }], [{ x: 30, y: 90 }]]);
    expect(b).toStrictEqual({ minX: 10, minY: 5, maxX: 50, maxY: 90 });
  });

  it("fitContain : échelle « contain »", () => {
    expect(fitContain(100, 100, 200, 100)).toBe(1); // limité par la hauteur
    expect(fitContain(400, 100, 200, 100)).toBe(0.5); // limité par la largeur
    expect(fitContain(0, 10, 200, 100)).toBe(1); // garde-fou division par zéro
  });

  it("exportLayout : sortie au ratio 2:1 exact, tracé centré", () => {
    const b = { minX: 100, minY: 100, maxX: 300, maxY: 150 }; // 200 x 50
    const lay = exportLayout(b, { margin: 0, outW: 1200, ratio: 2 });
    const tx = lay.tx as (x: number) => number;
    const ty = lay.ty as (y: number) => number;
    expect(lay.outW).toBe(1200);
    expect(lay.outH).toBe(600); // 2:1 exact
    expect(lay.outW / lay.outH).toBe(2);
    // Le centre du tracé tombe au centre de la sortie.
    expect(Math.abs(tx(200) - 600) < 1e-6).toBe(true); // cx=200 -> outW/2
    expect(Math.abs(ty(125) - 300) < 1e-6).toBe(true); // cy=125 -> outH/2
    // contain : 200 de large tient dans 1200 -> scale limité par... 1200/200=6, 600/50=12 -> 6
    expect(lay.scale).toBe(6);
    // Les extrémités restent dans la sortie.
    expect(tx(100) >= 0 && tx(300) <= 1200).toBe(true);
  });

  it("exportLayout : bbox null -> sortie 2:1 neutre", () => {
    const lay = exportLayout(null, { outW: 1200, ratio: 2 });
    expect(lay.outW).toBe(1200);
    expect(lay.outH).toBe(600);
  });
});
