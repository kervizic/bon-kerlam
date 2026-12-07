// @vitest-environment node
import { describe, expect, it } from "vitest";
import { STATUT_LV_LABELS, lvBadge, statutLabel } from "./status-labels";

// Toutes les valeurs de l'enum bon.statut_lv (+ en_attente_signature).
const ENUM = [
  "preparee", "en_cours", "cloturee", "a_signer",
  "envoyee", "en_attente_signature", "signee", "facturee", "annulee",
];

describe("status-labels", () => {
  it("chaque statut a un libellé français sans underscore ni code brut", () => {
    for (const code of ENUM) {
      const label = statutLabel(code);
      expect(label, `libellé manquant pour ${code}`).toBeTruthy();
      expect(label, `libellé brut pour ${code}`).not.toBe(code);
      expect(!/_/.test(label), `underscore dans le libellé de ${code}: ${label}`).toBe(true);
      expect(/[A-ZÀ-Ö]/.test(label[0]), `libellé non capitalisé pour ${code}: ${label}`).toBe(true);
    }
  });

  it("statutLabel : garde-fous", () => {
    expect(statutLabel("")).toBe("");
    expect(statutLabel(null)).toBe("");
    expect(statutLabel(undefined)).toBe("");
  });

  it("exemples attendus", () => {
    expect(statutLabel("a_signer")).toBe("À signer");
    expect(statutLabel("en_cours")).toBe("En cours");
    expect(statutLabel("preparee")).toBe("Préparée");
    expect(statutLabel("signee")).toBe("Signée");
    expect(statutLabel("en_attente_signature")).toBe("En attente de signature");
  });

  it("la table couvre exactement l'enum (pas d'oubli)", () => {
    for (const code of ENUM) expect(code in STATUT_LV_LABELS, `absent de la table: ${code}`).toBe(true);
  });

  it("lvBadge : une lettre SANS numéro (bon local, hors ligne) affiche « Numéro à venir », jamais « Clôturée »", () => {
    // Quel que soit le statut en base (y compris 'cloturee' posé à tort), un
    // bon sans numéro (0039 : seulement hors ligne) affiche « Numéro à venir ».
    for (const statut of ["en_cours", "preparee", "cloturee", "a_signer"]) {
      const b = lvBadge({ numero: null, statut });
      expect(b.label, `statut ${statut}`).toBe("Numéro à venir");
      expect(b.cls).toBe("brouillon");
    }
    expect(lvBadge({ numero: "", statut: "cloturee" }).label).toBe("Numéro à venir");
    expect(lvBadge(null).label).toBe("Numéro à venir");
  });

  it("lvBadge : une lettre numérotée garde son statut", () => {
    expect(lvBadge({ numero: "KER-03000", statut: "en_cours" })).toStrictEqual({
      label: "En cours", cls: "en_cours",
    });
    expect(lvBadge({ numero: "KER-03000", statut: "signee" })).toStrictEqual({
      label: "Signée", cls: "signee",
    });
  });
});
