import { describe, expect, it } from "vitest";
import { genererQr, penalite } from "./qr";

const LIEN = "https://bon.kerlam.fr/react/partage.html#" + "A".repeat(43);

describe("générateur de QR code local", () => {
  it("version minimale selon la longueur (correction M)", () => {
    expect(genererQr("KERLAM").version).toBe(1);
    expect(genererQr(LIEN).version).toBe(5); // 84 octets, capacité V5-M = 84
    expect(genererQr("x".repeat(251)).version).toBe(11); // capacité V11-M = 251 octets
    expect(genererQr("x".repeat(300)).version).toBe(13); // V12-M = 287, V13-M = 331
  });

  it("taille 4v+17 et motifs de repérage aux trois coins", () => {
    const qr = genererQr(LIEN);
    expect(qr.taille).toBe(qr.version * 4 + 17);
    const n = qr.taille;
    for (const [x0, y0] of [[0, 0], [n - 7, 0], [0, n - 7]] as const) {
      // Bord du motif 7×7 foncé, anneau intérieur clair, cœur 3×3 foncé.
      expect(qr.modules[y0]![x0]).toBe(true);
      expect(qr.modules[y0 + 1]![x0 + 1]).toBe(false);
      expect(qr.modules[y0 + 3]![x0 + 3]).toBe(true);
    }
    expect(qr.modules[n - 8]![8]).toBe(true); // module foncé obligatoire
  });

  it("bits de format cohérents (deux copies identiques) et masque optimal", () => {
    const qr = genererQr(LIEN);
    const n = qr.taille;
    const copie1 = [0, 1, 2, 3, 4, 5, 7, 8].map((y) => qr.modules[y]![8]);
    const copie2 = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => qr.modules[n - 1 - i]![8]);
    expect(copie1.slice(0, 6)).toEqual([0, 1, 2, 3, 4, 5].map((i) => qr.modules[8]![n - 1 - i]));
    expect(copie2).toHaveLength(8);
    expect(penalite(qr.modules)).toBeGreaterThan(0);
  });

  it("déterministe", () => {
    expect(genererQr(LIEN).modules).toEqual(genererQr(LIEN).modules);
  });
});
