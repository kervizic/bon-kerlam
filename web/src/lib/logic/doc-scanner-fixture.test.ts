// @vitest-environment node
import { describe, expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { decodePng } from "@/test/png";
import { detectCorners } from "./doc-scanner";

describe("détection automatique sur la photo en biais (tests/e2e/fixtures/document.png)", () => {
  it("le cadre suit le document (front/ renvoie null sur cette image)", () => {
    const img = decodePng(fileURLToPath(new URL("../../../tests/e2e/fixtures/document.png", import.meta.url)));
    const q = detectCorners(img);
    expect(q).not.toBeNull();
    // Coins réels approximatifs : (140,70) (520,110) (492,410) (110,370).
    const real = [ { x: 140, y: 70 }, { x: 520, y: 110 }, { x: 492, y: 410 }, { x: 110, y: 370 } ];
    q!.forEach((p, i) => expect(Math.hypot(p.x - real[i]!.x, p.y - real[i]!.y)).toBeLessThan(25));
  });
});
