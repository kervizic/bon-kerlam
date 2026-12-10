/**
 * Note d'un quadrilatère candidat (essai du scanner, Manu 10/12/2026 : « Le calibrage auto a du
 * mal », « carte plastifié »). Scanic propose UN quadrilatère par passe ; plusieurs passes
 * (image brute, lissée, seuils variés) donnent plusieurs candidats, départagés ici :
 * - APPUI SUR LES BORDS : chaque côté doit longer un vrai contour de l'image (gradient fort,
 *   mesuré sur le milieu du côté : les coins arrondis d'une carte n'en ont pas) ;
 * - FORMAT : rapport proche d'une carte (85,6 × 54 mm = 1,586) ou d'une feuille A4 (1,414) ;
 * - TAILLE plausible ; côtés opposés cohérents (pas de quadrilatère écrasé).
 * Tout est calculé sur une image de travail réduite (gris + gradient), en JavaScript pur.
 */
import { aireQuad, quadValide, type Pt } from "./scanner-essai";

export const RAPPORT_CARTE = 85.6 / 54;
export const RAPPORT_A4 = Math.SQRT2;

export interface CarteGradient {
  w: number;
  h: number;
  /** Norme du gradient (Sobel) par pixel. */
  mag: Float32Array;
  /** Seuil « contour net » (quantile élevé des normes). */
  seuil: number;
  /** Image RGBA (lissée) : vérifie qu'un bord SÉPARE deux couleurs (pas un simple trait). */
  rgba?: Uint8ClampedArray;
}

/** Écart de couleur minimal entre les deux côtés d'un bord (à 5 px de part et d'autre). */
export const MARCHE_MIN = 18;

/** Gris (luminance) d'une image RGBA. */
export function gris(data: Uint8ClampedArray, w: number, h: number): Float32Array {
  const g = new Float32Array(w * h);
  for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = 0.299 * data[j]! + 0.587 * data[j + 1]! + 0.114 * data[j + 2]!;
  return g;
}

/** Norme du gradient de Sobel et seuil adaptatif (90e centile, plancher 20). */
export function gradient(g: Float32Array, w: number, h: number): CarteGradient {
  const mag = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const gx = g[i - w + 1]! + 2 * g[i + 1]! + g[i + w + 1]! - g[i - w - 1]! - 2 * g[i - 1]! - g[i + w - 1]!;
      const gy = g[i + w - 1]! + 2 * g[i + w]! + g[i + w + 1]! - g[i - w - 1]! - 2 * g[i - w]! - g[i - w + 1]!;
      mag[i] = Math.hypot(gx, gy);
    }
  const ech: number[] = [];
  for (let i = 0; i < mag.length; i += 97) ech.push(mag[i]!);
  ech.sort((a, b) => a - b);
  const seuil = Math.max(20, ech[Math.floor(ech.length * 0.9)] ?? 20);
  return { w, h, mag, seuil };
}

/** Part du milieu d'un côté (12 % à 88 %) appuyée sur un contour net (±2 px en travers). */
export function appuiCote(c: CarteGradient, p: Pt, q: Pt, n = 48): number {
  const L = Math.hypot(q.x - p.x, q.y - p.y);
  if (L < 4) return 0;
  const nx = -(q.y - p.y) / L, ny = (q.x - p.x) / L;
  let ok = 0;
  for (let k = 0; k < n; k++) {
    const t = 0.12 + (0.76 * k) / (n - 1);
    const x0 = p.x + (q.x - p.x) * t, y0 = p.y + (q.y - p.y) * t;
    let m = 0;
    for (let d = -2; d <= 2; d++) {
      const x = Math.round(x0 + nx * d), y = Math.round(y0 + ny * d);
      if (x < 1 || y < 1 || x >= c.w - 1 || y >= c.h - 1) continue;
      m = Math.max(m, c.mag[y * c.w + x]!);
    }
    if (m < c.seuil) continue;
    if (c.rgba) {
      // Bord d'une carte = changement de couleur ; un trait fin du fond a la même couleur des deux côtés.
      const xa = Math.round(x0 + nx * 5), ya = Math.round(y0 + ny * 5), xb = Math.round(x0 - nx * 5), yb = Math.round(y0 - ny * 5);
      if (xa < 0 || ya < 0 || xb < 0 || yb < 0 || xa >= c.w || xb >= c.w || ya >= c.h || yb >= c.h) continue;
      const ia = (ya * c.w + xa) * 4, ib = (yb * c.w + xb) * 4;
      const dc = Math.hypot(c.rgba[ia]! - c.rgba[ib]!, c.rgba[ia + 1]! - c.rgba[ib + 1]!, c.rgba[ia + 2]! - c.rgba[ib + 2]!);
      if (dc < MARCHE_MIN) continue;
    }
    ok++;
  }
  return ok / n;
}

/**
 * Rapport largeur / hauteur (≥ 1) estimé malgré la perspective : le côté le plus long de chaque
 * paire (le plus proche de l'objectif) est le moins raccourci.
 */
export function rapportQuad(q: Pt[]): number {
  const d = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
  const larg = Math.max(d(q[0]!, q[1]!), d(q[3]!, q[2]!));
  const haut = Math.max(d(q[0]!, q[3]!), d(q[1]!, q[2]!));
  const r = larg / Math.max(1e-6, haut);
  return r >= 1 ? r : 1 / r;
}

/** Déformation de perspective : 0 pour un rectangle, plus quand les côtés opposés diffèrent. */
export function deformation(q: Pt[]): number {
  const d = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
  const r1 = d(q[0]!, q[1]!) / Math.max(1e-6, d(q[3]!, q[2]!)), r2 = d(q[0]!, q[3]!) / Math.max(1e-6, d(q[1]!, q[2]!));
  return Math.max(r1, 1 / r1, r2, 1 / r2) - 1;
}

/** Proximité d'un format connu (1 = carte exacte ; A4 un peu moins ; autre format : 0,4).
 *  Tolérance élargie quand la photo est prise en biais. */
export function noteFormat(r: number, deform = 0): number {
  const bosse = (cible: number, l: number) => Math.exp(-(((r - cible) / (l + 0.5 * deform)) ** 2));
  return Math.max(0.4, bosse(RAPPORT_CARTE, 0.12), 0.85 * bosse(RAPPORT_A4, 0.1));
}

export interface Note {
  total: number;
  appui: number;
  format: number;
}

/** Note globale (0 à 1) d'un candidat, coins dans le repère de l'image de travail. */
export function noter(c: CarteGradient, q: Pt[], points = 48): Note {
  const zero = { total: 0, appui: 0, format: 0 };
  if (!quadValide(q)) return zero;
  const part = aireQuad(q) / (c.w * c.h);
  if (part < 0.05 || part > 0.98) return zero;
  const d = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
  const ecrase = Math.max(d(q[0]!, q[1]!) / d(q[3]!, q[2]!), d(q[3]!, q[2]!) / d(q[0]!, q[1]!), d(q[0]!, q[3]!) / d(q[1]!, q[2]!), d(q[1]!, q[2]!) / d(q[0]!, q[3]!));
  if (ecrase > 2.2) return zero;
  const appuis = [0, 1, 2, 3].map((i) => appuiCote(c, q[i]!, q[(i + 1) % 4]!, points));
  const moy = appuis.reduce((s, a) => s + a, 0) / 4;
  // Un côté peut être en partie caché (doigt) : il pèse, sans tout annuler.
  const appui = moy * Math.min(1, 0.4 + Math.min(...appuis));
  const format = noteFormat(rapportQuad(q), deformation(q));
  // Le format DÉPARTAGE (poids 0,2) : un document d'un autre format reste bien noté.
  return { total: appui * (0.8 + 0.2 * format), appui, format };
}

/** Coins rentrés vers le centre (doute : juste à l'intérieur du document probable). */
export function rentrer(q: Pt[], part = 0.02): Pt[] {
  const cx = q.reduce((s, p) => s + p.x, 0) / 4, cy = q.reduce((s, p) => s + p.y, 0) / 4;
  return q.map((p) => ({ x: p.x + (cx - p.x) * part, y: p.y + (cy - p.y) * part }));
}

/**
 * Gradient COULEUR : pour chaque pixel, le canal (R, V ou B) le plus contrasté. Une carte se
 * détache souvent du fond par sa teinte plus que par sa luminosité. Renvoie aussi gx, gy.
 */
export function gradientCouleur(rgba: Uint8ClampedArray, w: number, h: number, centile = 0.88): CarteGradient & { gx: Float32Array; gy: Float32Array } {
  const mag = new Float32Array(w * h), gx = new Float32Array(w * h), gy = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      let best = 0, bx = 0, by = 0;
      for (let k = 0; k < 3; k++) {
        const v = (j: number) => rgba[j * 4 + k]!;
        const sx = v(i - w + 1) + 2 * v(i + 1) + v(i + w + 1) - v(i - w - 1) - 2 * v(i - 1) - v(i + w - 1);
        const sy = v(i + w - 1) + 2 * v(i + w) + v(i + w + 1) - v(i - w - 1) - 2 * v(i - w) - v(i - w + 1);
        const m = sx * sx + sy * sy;
        if (m > best) {
          best = m;
          bx = sx;
          by = sy;
        }
      }
      mag[i] = Math.sqrt(best);
      gx[i] = bx;
      gy[i] = by;
    }
  const ech: number[] = [];
  for (let i = 0; i < mag.length; i += 97) ech.push(mag[i]!);
  ech.sort((a, b) => a - b);
  return { w, h, mag, gx, gy, seuil: Math.max(20, ech[Math.floor(ech.length * centile)] ?? 20) };
}

/** Lissage (flou boîte 2 passes, rayon r) d'une image RGBA : efface le fouillis fin du fond. */
export function lisser(data: Uint8ClampedArray, w: number, h: number, r = 2): Uint8ClampedArray<ArrayBuffer> {
  const tmp = new Uint8ClampedArray(data.length);
  const out = new Uint8ClampedArray(new ArrayBuffer(data.length));
  const passe = (src: Uint8ClampedArray, dst: Uint8ClampedArray, horiz: boolean) => {
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        let s0 = 0, s1 = 0, s2 = 0, n = 0;
        for (let k = -r; k <= r; k++) {
          const xx = horiz ? x + k : x, yy = horiz ? y : y + k;
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          const j = (yy * w + xx) * 4;
          s0 += src[j]!;
          s1 += src[j + 1]!;
          s2 += src[j + 2]!;
          n++;
        }
        const i = (y * w + x) * 4;
        dst[i] = s0 / n;
        dst[i + 1] = s1 / n;
        dst[i + 2] = s2 / n;
        dst[i + 3] = 255;
      }
  };
  passe(data, tmp, true);
  passe(tmp, out, false);
  return out;
}

