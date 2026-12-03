// @vitest-environment node
/* Tests de la pile d'annulation. */
import { describe, expect, it } from "vitest";
import { UndoStack } from "./undo-stack";

describe("undo-stack", () => {
  it("vide au départ : bouton masqué", () => {
    let visibleChanges = 0;
    const s = new UndoStack(() => { visibleChanges++; });
    void visibleChanges;
    expect(s.isEmpty).toBe(true);
    expect(s.size).toBe(0);
  });

  it("apparaît après une modification, disparaît quand la pile est vide", async () => {
    const states: boolean[] = [];
    const s: UndoStack = new UndoStack(() => states.push(s.isEmpty));
    // eslint-disable-next-line no-useless-assignment -- test repris tel quel de front/
    let value = "a";
    s.push(() => { value = "a"; }); // 1re modif
    expect(s.isEmpty).toBe(false); // bouton visible
    value = "b";
    await s.undo(); // annule -> value revient à "a"
    expect(value).toBe("a");
    expect(s.isEmpty).toBe(true); // bouton masqué de nouveau
    // onChange appelé à chaque push/undo, avec le bon état
    expect(states).toStrictEqual([false, true]);
  });

  it("LIFO : annule dans l'ordre inverse", async () => {
    const log: string[] = [];
    const s = new UndoStack();
    s.push(() => log.push("undo1"));
    s.push(() => log.push("undo2"));
    await s.undo();
    await s.undo();
    expect(log).toStrictEqual(["undo2", "undo1"]);
    expect(s.isEmpty).toBe(true);
  });

  it("reset vide la pile (sortie de formulaire)", async () => {
    const s = new UndoStack();
    s.push(() => {});
    s.push(() => {});
    expect(s.size).toBe(2);
    s.reset();
    expect(s.isEmpty).toBe(true);
    // plus rien à annuler après reset
    const ran = await s.undo();
    expect(ran).toBe(false);
  });

  it("pas de refaire : aucune API redo", () => {
    const s = new UndoStack();
    expect("redo" in s).toBe(false);
    expect(typeof (s as unknown as Record<string, unknown>).redo).toBe("undefined");
  });

  it("undo sur pile vide ne lève pas et retourne false", async () => {
    const s = new UndoStack();
    expect(await s.undo()).toBe(false);
  });

  it("actions d'annulation asynchrones attendues", async () => {
    const s = new UndoStack();
    let done = false;
    s.push(async () => { await Promise.resolve(); done = true; });
    await s.undo();
    expect(done).toBe(true);
  });
});
