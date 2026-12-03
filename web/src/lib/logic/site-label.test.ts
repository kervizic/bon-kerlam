// @vitest-environment node
/* site-label.test.ts — libellé court d'adresse : préfixe société + séparateur retirés. */
import { describe, expect, it } from "vitest";
import { stripSocietePrefix } from "./site-label";

describe("site-label", () => {
  it("retire le préfixe société ET le séparateur restant", () => {
    expect(stripSocietePrefix("Veolia – Noisy", "Veolia")).toBe("Noisy");
    expect(stripSocietePrefix("Veolia – Usine des Terres", "Veolia")).toBe("Usine des Terres");
    expect(stripSocietePrefix("Cemex Ivry béton", "Cemex")).toBe("Ivry béton");
    expect(stripSocietePrefix("RFM - Bondy", "RFM")).toBe("Bondy");
    expect(stripSocietePrefix("YPREMA: Émerainville", "YPREMA")).toBe("Émerainville");
  });

  it("un nom sans préfixe reste inchangé", () => {
    expect(stripSocietePrefix("Dépôt Démo Claye", "Veolia")).toBe("Dépôt Démo Claye");
    expect(stripSocietePrefix("Dépôt Démo Claye", null)).toBe("Dépôt Démo Claye");
    // ne coupe pas un mot qui commence par le nom de société sans séparateur
    expect(stripSocietePrefix("Veoliax Site", "Veolia")).toBe("Veoliax Site");
  });
});
