// @vitest-environment node
/* lv-visibility.test.ts — vue chauffeur : chacun ne voit que SES lettres (beta.26).
 * Cas clé : un compte bureau basculé en vue chauffeur ne voit PAS la lettre d'un
 * autre ; en vue bureau, il la voit. */
import { describe, expect, it } from "vitest";
import { filterLettresForView, ownsLettre } from "./lv-visibility";

const ROWS = [
  { id: 1, numero: "KER-1", owner_email: "guillaume@kerlam.fr" },
  { id: 2, numero: "KER-2", owner_email: "Manu@Kervizic.fr" }, // casse mixte
  { id: 3, numero: "KER-3", owner_email: "jb@kerlam.fr" },
  { id: 4, numero: "KER-4", owner_email: null }, // sans propriétaire
];

describe("lv-visibility", () => {
  it("ownsLettre : comparaison insensible à la casse et aux espaces", () => {
    expect(ownsLettre({ owner_email: "Manu@Kervizic.fr" }, "manu@kervizic.fr")).toBe(true);
    expect(ownsLettre({ owner_email: " guillaume@kerlam.fr " }, "GUILLAUME@kerlam.fr")).toBe(true);
    expect(ownsLettre({ owner_email: "jb@kerlam.fr" }, "manu@kervizic.fr")).toBe(false);
    expect(ownsLettre({ owner_email: null }, "manu@kervizic.fr")).toBe(false);
    expect(ownsLettre({ owner_email: "jb@kerlam.fr" }, "")).toBe(false);
  });

  it("vue chauffeur : un compte bureau ne voit QUE ses lettres", () => {
    // Guillaume (bureau+chauffeur) basculé en vue chauffeur.
    const r = filterLettresForView(ROWS, { mode: "chauffeur", email: "guillaume@kerlam.fr" });
    expect(r.map((l) => l.id)).toStrictEqual([1]);
  });

  it("vue chauffeur : la lettre d'autrui est masquée", () => {
    const r = filterLettresForView(ROWS, { mode: "chauffeur", email: "manu@kervizic.fr" });
    expect(r.map((l) => l.id)).toStrictEqual([2]); // sa propre lettre (casse différente)
    expect(!r.some((l) => l.id === 1), "ne doit pas voir la lettre de Guillaume").toBe(true);
  });

  it("vue bureau : toutes les lettres restent visibles", () => {
    const r = filterLettresForView(ROWS, { mode: "bureau", email: "manu@kervizic.fr" });
    expect(r.map((l) => l.id)).toStrictEqual([1, 2, 3, 4]);
  });

  it("vue chauffeur sans e-mail connu : fail-closed (rien)", () => {
    expect(filterLettresForView(ROWS, { mode: "chauffeur", email: "" })).toStrictEqual([]);
    expect(filterLettresForView(ROWS, { mode: "chauffeur" })).toStrictEqual([]);
  });

  it("entrée non-tableau : jamais d'exception", () => {
    expect(filterLettresForView(null, { mode: "chauffeur", email: "x@y.fr" })).toStrictEqual([]);
    expect(filterLettresForView(undefined, { mode: "bureau" })).toStrictEqual([]);
  });
});
