import { describe, expect, it } from "vitest";
import { resumeFiltre } from "./multi-filtre";

const OPTIONS = [
  { id: "a-signer", label: "À signer" },
  { id: "signees", label: "Signées" },
  { id: "annulees", label: "Annulées" },
] as const;

describe("filtre à choix multiples : libellé du champ fermé", () => {
  it("dans l'ordre de la liste, « Toutes » si tout est coché", () => {
    expect(resumeFiltre(OPTIONS, ["a-signer"])).toBe("À signer");
    expect(resumeFiltre(OPTIONS, ["signees", "a-signer"])).toBe("À signer, Signées");
    expect(resumeFiltre(OPTIONS, ["annulees", "signees", "a-signer"])).toBe("Toutes");
    expect(resumeFiltre(OPTIONS, ["annulees"])).toBe("Annulées");
  });
});
