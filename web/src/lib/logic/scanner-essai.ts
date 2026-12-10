/**
 * Logique pure de l'écran de cadrage (essai Scanic, Manu 10/12/2026) : coins, pivot, zoom,
 * loupe. Coins dans l'ordre haut gauche, haut droit, bas droit, bas gauche (pixels de l'image).
 */
export interface Pt {
  x: number;
  y: number;
}
export interface Vue {
  /** Échelle écran / image et décalage (px écran) de l'image dans la zone. */
  k: number;
  ox: number;
  oy: number;
}

export const NOMS_COINS = ["haut gauche", "haut droit", "bas droit", "bas gauche"] as const;

/** Coins posés aux bords de l'image (détection ratée ou trop lente). */
export const coinsBords = (w: number, h: number): Pt[] => [
  { x: 0, y: 0 },
  { x: w, y: 0 },
  { x: w, y: h },
  { x: 0, y: h },
];

/** Coins de Scanic -> tableau ordonné ; null si incomplet. */
export function coinsDepuisScanic(c: { topLeft?: Pt; topRight?: Pt; bottomRight?: Pt; bottomLeft?: Pt } | null | undefined): Pt[] | null {
  if (!c?.topLeft || !c.topRight || !c.bottomRight || !c.bottomLeft) return null;
  const pts = [c.topLeft, c.topRight, c.bottomRight, c.bottomLeft];
  return pts.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)) ? pts.map((p) => ({ x: p.x, y: p.y })) : null;
}

export const versScanic = (c: Pt[]) => ({ topLeft: c[0]!, topRight: c[1]!, bottomRight: c[2]!, bottomLeft: c[3]! });

export const borner = (p: Pt, w: number, h: number): Pt => ({ x: Math.max(0, Math.min(w, p.x)), y: Math.max(0, Math.min(h, p.y)) });

/**
 * Pivot de 90° dans le sens horaire d'une image w × h : un point (x, y) va en (h - y, x) ; le
 * nouveau « haut gauche » est l'ancien « bas gauche » (ordre des coins conservé).
 */
export function pivoterCoins(c: Pt[], h: number): Pt[] {
  const r = c.map((p) => ({ x: h - p.y, y: p.x }));
  return [r[3]!, r[0]!, r[1]!, r[2]!];
}

/** Vue qui fait tenir l'image dans la zone (marge en px autour). */
export function vueAjustee(w: number, h: number, zoneW: number, zoneH: number, marge = 24): Vue {
  const k = Math.max(0.0001, Math.min((zoneW - 2 * marge) / w, (zoneH - 2 * marge) / h));
  return { k, ox: (zoneW - w * k) / 2, oy: (zoneH - h * k) / 2 };
}

export const versEcran = (p: Pt, v: Vue): Pt => ({ x: v.ox + p.x * v.k, y: v.oy + p.y * v.k });
export const versImage = (p: Pt, v: Vue): Pt => ({ x: (p.x - v.ox) / v.k, y: (p.y - v.oy) / v.k });

/**
 * Zoom à deux doigts : le point de l'image sous le milieu des doigts reste sous ce milieu.
 * `facteur` = nouvel écart / ancien écart ; échelle bornée entre `min` (vue ajustée) et 8 fois.
 */
export function zoomer(v: Vue, centre: Pt, facteur: number, min: number, max = min * 8): Vue {
  const k = Math.max(min, Math.min(max, v.k * facteur));
  const img = versImage(centre, v);
  return { k, ox: centre.x - img.x * k, oy: centre.y - img.y * k };
}

export const deplacer = (v: Vue, dx: number, dy: number): Vue => ({ ...v, ox: v.ox + dx, oy: v.oy + dy });

/** Place de la loupe (diamètre d) au-dessus du doigt, ou dessous près du haut ; dans la zone. */
export function placeLoupe(doigt: Pt, d: number, zoneW: number, ecart = 40): Pt {
  const y = doigt.y - ecart - d >= 0 ? doigt.y - ecart - d : doigt.y + ecart;
  const x = Math.max(0, Math.min(zoneW - d, doigt.x - d / 2));
  return { x, y };
}

/** Quadrilatère utilisable (convexe, aire non nulle) : sinon le redressement est refusé. */
export function quadValide(c: Pt[]): boolean {
  if (c.length !== 4) return false;
  let signe = 0;
  for (let i = 0; i < 4; i++) {
    const a = c[i]!;
    const b = c[(i + 1) % 4]!;
    const d = c[(i + 2) % 4]!;
    const z = (b.x - a.x) * (d.y - b.y) - (b.y - a.y) * (d.x - b.x);
    if (Math.abs(z) < 1e-6) return false;
    const s = Math.sign(z);
    if (signe === 0) signe = s;
    else if (s !== signe) return false;
  }
  return true;
}

/** Aire d'un quadrilatère (formule du lacet), en pixels². */
export function aireQuad(c: Pt[]): number {
  let a = 0;
  for (let i = 0; i < c.length; i++) {
    const p = c[i]!, q = c[(i + 1) % c.length]!;
    a += p.x * q.y - q.x * p.y;
  }
  return Math.abs(a) / 2;
}
