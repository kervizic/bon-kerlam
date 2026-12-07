// @vitest-environment node

import { describe, expect, it } from "vitest";
import { swipeActionsFor } from "./swipe-actions";

describe("swipe-actions", () => {
  it("lettre signable non signée : Signer + PDF + Annuler, annulation en dernier", () => {
    const a = swipeActionsFor({ statut: "en_cours", numero: "KER-1" }, { signable: true });
    expect(a.map((x) => x.key)).toStrictEqual(["signer", "pdf", "annuler"]);
    expect(a[a.length - 1].key).toBe("annuler");
    expect(a[a.length - 1].danger).toBe(true);
  });

  it("lettre en cours signable : Signer + PDF + Annuler", () => {
    const a = swipeActionsFor({ statut: "preparee", numero: null }, { signable: true });
    expect(a.map((x) => x.key)).toStrictEqual(["signer", "pdf", "annuler"]);
  });

  it("lettre signée : pas de Signer, pas d'Annuler (PDF seul)", () => {
    const a = swipeActionsFor({ statut: "signee", numero: "KER-2" }, { signable: false });
    expect(a.map((x) => x.key)).toStrictEqual(["pdf"]);
  });

  it("lettre non signable (ex. envoyée) : pas de Signer, mais Annuler possible", () => {
    const a = swipeActionsFor({ statut: "envoyee", numero: "KER-3" }, { signable: false });
    expect(a.map((x) => x.key)).toStrictEqual(["pdf", "annuler"]);
  });
});
