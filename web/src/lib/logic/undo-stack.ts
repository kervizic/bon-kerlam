/* undo-stack.ts — pile d'annulation PURE (annuler seulement, PAS de « refaire »).
 * Port TypeScript de front/assets/undo-stack.js (logique identique).
 *
 * Règles (cf. retours Manu) :
 *  - le bouton « Annuler » n'est visible QUE si la pile n'est pas vide
 *    (`isEmpty` -> le shell masque le bouton via `onChange`) ;
 *  - `reset()` quand on quitte le formulaire (changement d'écran/onglet) ;
 *  - aucune notion de redo.
 *
 * Module pur (aucun DOM) : testable sous Node.
 */
export type UndoFn = () => unknown;

export class UndoStack {
  private _items: UndoFn[];
  private _onChange: () => void;

  constructor(onChange?: unknown) {
    this._items = [];
    this._onChange = typeof onChange === "function" ? (onChange as () => void) : () => {};
  }

  get size(): number {
    return this._items.length;
  }

  get isEmpty(): boolean {
    return this._items.length === 0;
  }

  /** Empile une action d'annulation (fonction, éventuellement async). */
  push(undoFn: UndoFn): void {
    this._items.push(undoFn);
    this._onChange();
  }

  /** Dépile et exécute la dernière action. Retourne false si la pile était vide. */
  async undo(): Promise<boolean> {
    const fn = this._items.pop();
    this._onChange();
    if (!fn) return false;
    await fn();
    return true;
  }

  /** Vide la pile (sortie de formulaire). */
  reset(): void {
    if (this._items.length === 0) {
      this._onChange();
      return;
    }
    this._items.length = 0;
    this._onChange();
  }
}
