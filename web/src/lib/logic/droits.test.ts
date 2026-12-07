import { describe, expect, it } from "vitest";
import { peutModifier } from "./droits";

describe("peutModifier (migration 0018)", () => {
  it("bureau : tout", () => expect(peutModifier({ created_by: "autre@x.fr" }, { roles: ["bureau"], email: "moi@x.fr" })).toBe(true));
  it("chauffeur : seulement ce qu'il a créé", () => {
    expect(peutModifier({ created_by: "Moi@X.fr" }, { roles: ["chauffeur"], email: "moi@x.fr" })).toBe(true);
    expect(peutModifier({ created_by: "autre@x.fr" }, { roles: ["chauffeur"], email: "moi@x.fr" })).toBe(false);
    expect(peutModifier({ created_by: null }, { roles: ["chauffeur"], email: "moi@x.fr" })).toBe(false);
  });
  it("sans profil : rien", () => expect(peutModifier({ created_by: "moi@x.fr" }, null)).toBe(false));
});
