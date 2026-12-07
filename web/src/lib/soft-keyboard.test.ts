import { describe, expect, it } from "vitest";
import { clavierOuvert, CLAVIER_SEUIL, isEditableOutsideDialog } from "./soft-keyboard";

describe("clavier logiciel : barres du bas masquées", () => {
  const base = { mobile: true, champ: true, retrecissement: 0, vuOuvert: false };
  it("focus dans un champ sur mobile : masquées tout de suite (avant le redimensionnement)", () => {
    expect(clavierOuvert(base)).toBe(true);
    expect(clavierOuvert({ ...base, retrecissement: 300, vuOuvert: true })).toBe(true);
  });
  it("jamais sur ordinateur, jamais sans champ", () => {
    expect(clavierOuvert({ ...base, mobile: false, retrecissement: 300, vuOuvert: true })).toBe(false);
    expect(clavierOuvert({ ...base, champ: false, retrecissement: 300 })).toBe(false);
  });
  it("clavier refermé alors que le focus reste : barres de retour", () => {
    expect(clavierOuvert({ ...base, vuOuvert: true, retrecissement: CLAVIER_SEUIL - 1 })).toBe(false);
  });
  it("champs éditables : texte, nombre, liste, zone de texte ; pas les cases, boutons, ni dans un tiroir", () => {
    document.body.innerHTML = `
      <input id="t" /><input id="n" type="number" /><select id="s"></select><textarea id="a"></textarea>
      <input id="c" type="checkbox" /><button id="b"></button><input id="d" disabled /><input id="r" readonly />
      <div role="dialog"><input id="dlg" /></div>`;
    const ok = (id: string) => isEditableOutsideDialog(document.getElementById(id));
    expect(["t", "n", "s", "a"].map(ok)).toEqual([true, true, true, true]);
    expect(["c", "b", "d", "r", "dlg"].map(ok)).toEqual([false, false, false, false, false]);
    expect(isEditableOutsideDialog(null)).toBe(false);
  });
});
