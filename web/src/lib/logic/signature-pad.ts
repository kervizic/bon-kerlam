/* signature-pad.ts — géométrie PURE du cadre de signature (beta.33.2), testable sans
 * DOM/canvas. L'export convertit le tracé en NOIR, recadré sur le dessin puis remis
 * au ratio 2:1 exact ; le rendu à l'écran garde la couleur du thème (dans app.js).
 * Port TypeScript de front/assets/signature-pad.js (logique identique).
 *
 * NON PORTÉ (comportement non encore arbitré par Manu) : le cadre de signature
 * interactif lui-même (capture des gestes, dessin canvas, rendu à la couleur du
 * thème, export PNG), qui vit dans front/assets/app.js et non dans ce module. */

export interface Point {
  x: number;
  y: number;
}

export interface BBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface ExportLayoutOptions {
  margin?: number;
  outW?: number;
  ratio?: number;
}

export interface ExportLayout {
  outW: number;
  outH: number;
  scale: number;
  cx: number;
  cy: number;
  /** point x CSS -> pixel sortie (absent si bbox null). */
  tx?: (x: number) => number;
  /** point y CSS -> pixel sortie (absent si bbox null). */
  ty?: (y: number) => number;
}

/** Boîte englobante de tous les points des tracés, ou null si vide. */
export function strokesBBox(
  strokes: readonly (readonly Point[] | null | undefined)[] | null | undefined,
): BBox | null {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity, any = false;
  for (const s of strokes || []) {
    for (const p of s || []) {
      any = true;
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
  }
  return any ? { minX, minY, maxX, maxY } : null;
}

/** Facteur d'échelle « contain » pour loger (cw × ch) dans (outW × outH). */
export function fitContain(cw: number, ch: number, outW: number, outH: number): number {
  if (cw <= 0 || ch <= 0) return 1;
  return Math.min(outW / cw, outH / ch);
}

/** Paramètres d'export : recadrage (bbox + marge) rééchelonné et centré dans un
 * canevas de ratio `ratio:1` (2:1). Renvoie la transformation point -> pixel de sortie. */
export function exportLayout(
  bbox: BBox | null | undefined,
  { margin = 24, outW = 1200, ratio = 2 }: ExportLayoutOptions = {},
): ExportLayout {
  const outH = Math.round(outW / ratio);
  if (!bbox) return { outW, outH, scale: 1, cx: 0, cy: 0 };
  const cw = (bbox.maxX - bbox.minX) + margin * 2;
  const ch = (bbox.maxY - bbox.minY) + margin * 2;
  const scale = fitContain(cw, ch, outW, outH);
  return {
    outW, outH, scale,
    cx: (bbox.minX + bbox.maxX) / 2,
    cy: (bbox.minY + bbox.maxY) / 2,
    // point (x,y) CSS -> pixel sortie
    tx: (x) => (x - (bbox.minX + bbox.maxX) / 2) * scale + outW / 2,
    ty: (y) => (y - (bbox.minY + bbox.maxY) / 2) * scale + outH / 2,
  };
}
