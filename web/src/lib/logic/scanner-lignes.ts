/**
 * Candidats par DROITES (essai du scanner, cartes plastifiées, Manu 10/12/2026). Sur un fond
 * encombré, Scanic ne propose pas toujours le contour de la carte ; ici, en JavaScript pur :
 * contours nets (gradient, maxima locaux) -> transformée de Hough orientée -> droites fortes ->
 * quadrilatères formés de deux paires de droites presque parallèles (30° d'écart au plus) et à peu près
 * perpendiculaires entre elles. Les candidats sont ensuite notés par `scanner-note.ts`.
 */
import type { Pt } from "./scanner-essai";

export interface Droite {
  /** Angle de la normale (degrés, 0 à 179) et distance à l'origine (px). */
  theta: number;
  rho: number;
  votes: number;
}

/** Gradients horizontaux et verticaux (Sobel). */
export function sobel(g: Float32Array, w: number, h: number): { gx: Float32Array; gy: Float32Array } {
  const gx = new Float32Array(w * h), gy = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      gx[i] = g[i - w + 1]! + 2 * g[i + 1]! + g[i + w + 1]! - g[i - w - 1]! - 2 * g[i - 1]! - g[i + w - 1]!;
      gy[i] = g[i + w - 1]! + 2 * g[i + w]! + g[i + w + 1]! - g[i - w - 1]! - 2 * g[i - w]! - g[i - w + 1]!;
    }
  return { gx, gy };
}

/** Droites fortes de l'image : Hough orientée par le gradient (vote à ±2° de la normale). */
export function droites(mag: Float32Array, gx: Float32Array, gy: Float32Array, w: number, h: number, seuil: number, nb = 28): Droite[] {
  const D = Math.ceil(Math.hypot(w, h));
  const PAS = 2;
  const nr = Math.ceil((2 * D) / PAS) + 1;
  const acc = new Uint16Array(180 * nr);
  const cos = new Float32Array(180), sin = new Float32Array(180);
  for (let t = 0; t < 180; t++) {
    cos[t] = Math.cos((t * Math.PI) / 180);
    sin[t] = Math.sin((t * Math.PI) / 180);
  }
  for (let y = 2; y < h - 2; y++)
    for (let x = 2; x < w - 2; x++) {
      const i = y * w + x;
      const m = mag[i]!;
      if (m < seuil) continue;
      // Maximum local dans la direction du gradient (contour fin).
      const ux = gx[i]! / m, uy = gy[i]! / m;
      const a = mag[Math.round(y + uy) * w + Math.round(x + ux)]!, b = mag[Math.round(y - uy) * w + Math.round(x - ux)]!;
      if (m < a || m < b) continue;
      let phi = Math.round((Math.atan2(uy, ux) * 180) / Math.PI);
      phi = ((phi % 180) + 180) % 180;
      for (let d = -2; d <= 2; d++) {
        const t = (phi + d + 180) % 180;
        const r = Math.round((x * cos[t]! + y * sin[t]! + D) / PAS);
        acc[t * nr + r]++;
      }
    }
  // Pics, avec suppression des voisins (±3°, ±8 px).
  const pics: Droite[] = [];
  const pris = new Uint8Array(acc.length);
  const ordre = Array.from(acc.keys()).filter((k) => acc[k]! >= 25).sort((p, q) => acc[q]! - acc[p]!);
  for (const k of ordre) {
    if (pris[k]) continue;
    const t = Math.floor(k / nr), r = k % nr;
    pics.push({ theta: t, rho: r * PAS - D, votes: acc[k]! });
    for (let dt = -3; dt <= 3; dt++)
      for (let dr = -4; dr <= 4; dr++) {
        const tt = (t + dt + 180) % 180, rr = r + dr;
        if (rr >= 0 && rr < nr) pris[tt * nr + rr] = 1;
      }
    if (pics.length >= nb) break;
  }
  return pics;
}

/** Écart angulaire entre deux directions de droites (0 à 90°). */
export const ecartAngle = (a: number, b: number) => {
  const d = Math.abs(a - b) % 180;
  return Math.min(d, 180 - d);
};

/** Intersection de deux droites (null si presque parallèles). */
export function intersection(a: Droite, b: Droite): Pt | null {
  const ta = (a.theta * Math.PI) / 180, tb = (b.theta * Math.PI) / 180;
  const det = Math.cos(ta) * Math.sin(tb) - Math.sin(ta) * Math.cos(tb);
  if (Math.abs(det) < 1e-3) return null;
  return { x: (a.rho * Math.sin(tb) - b.rho * Math.sin(ta)) / det, y: (b.rho * Math.cos(ta) - a.rho * Math.cos(tb)) / det };
}

/** Ordre haut gauche, haut droit, bas droit, bas gauche (sens horaire). */
export function ordonner(p: Pt[]): Pt[] {
  const cx = p.reduce((s, q) => s + q.x, 0) / 4, cy = p.reduce((s, q) => s + q.y, 0) / 4;
  const tri = [...p].sort((a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx));
  let k = 0;
  for (let i = 1; i < 4; i++) if (tri[i]!.x + tri[i]!.y < tri[k]!.x + tri[k]!.y) k = i;
  return [0, 1, 2, 3].map((i) => tri[(k + i) % 4]!);
}

/** Quadrilatères candidats : deux paires de droites presque parallèles, à peu près perpendiculaires. */
export function quadsDepuisDroites(ds: Droite[], w: number, h: number, ecartMin = 40): Pt[][] {
  const paires: [Droite, Droite][] = [];
  for (let i = 0; i < ds.length; i++)
    for (let j = i + 1; j < ds.length; j++) {
      const a = ds[i]!, b = ds[j]!;
      if (ecartAngle(a.theta, b.theta) > 30) continue; // perspective forte : côtés jusqu'à 30° d'écart
      // Normales opposées (ex. 2° et 178°) : la distance est |ρa + ρb|, sinon |ρa - ρb|.
      const dist = Math.abs(a.theta - b.theta) > 90 ? Math.abs(a.rho + b.rho) : Math.abs(a.rho - b.rho);
      if (dist < ecartMin) continue;
      paires.push([a, b]);
    }
  const quads: Pt[][] = [];
  const marge = 0.08;
  for (let i = 0; i < paires.length; i++)
    for (let j = i + 1; j < paires.length; j++) {
      const [a, b] = paires[i]!, [c, d] = paires[j]!;
      const ang = ecartAngle(a.theta, c.theta);
      if (ang < 55) continue;
      const pts = [intersection(a, c), intersection(a, d), intersection(b, c), intersection(b, d)];
      if (pts.some((p) => !p || p.x < -marge * w || p.y < -marge * h || p.x > (1 + marge) * w || p.y > (1 + marge) * h)) continue;
      quads.push(ordonner(pts as Pt[]));
    }
  return quads;
}
