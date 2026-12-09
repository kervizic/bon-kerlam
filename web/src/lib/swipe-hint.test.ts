import { afterEach, describe, expect, it } from "vitest";
import { CLE_GLISSER_REUSSI, glisserDejaReussi, noterGlisserReussi, saisieEnCours } from "./swipe-hint";

describe("indice du glisser", () => {
  afterEach(() => localStorage.clear());

  it("rejoué tant qu'aucun glisser n'a réussi, plus jamais ensuite", () => {
    expect(glisserDejaReussi()).toBe(false);
    noterGlisserReussi();
    expect(localStorage.getItem(CLE_GLISSER_REUSSI)).toBe("1");
    expect(glisserDejaReussi()).toBe(true);
  });

  it("saisie en cours : champ focalisé", () => {
    const input = document.createElement("input");
    document.body.append(input);
    input.focus();
    expect(saisieEnCours()).toBe(true);
    input.remove();
    expect(saisieEnCours()).toBe(false);
  });
});
