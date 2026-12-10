/**
 * FORMAT IMPOSÉ PAR LE TYPE de document au redressement (Manu 10/12/2026 : « j'ai l'impression que
 * ca a applati mes docs ! » ; « permis et carte ne garde que le format carte, pour les cacces et
 * autres ne garde pas le format carte, soit a4 portrait paysage soit la bande de 21 de large par 10
 * de haut » ; « jamais en 4 bandes » ; « cqc carte aipr a4 et autre A4 »).
 * Cause du défaut : la taille de sortie venait des côtés du cadre VUS en perspective (une carte
 * inclinée de 20° sortait à 1,73 au lieu de 1,586). Désormais la sortie a EXACTEMENT les proportions
 * du format du type ; la géométrie ne sert qu'à l'orientation (portrait / paysage) et, pour le
 * CACES, à choisir entre A4 et bande d'un tiers d'A4.
 */
export interface Pt {
  x: number;
  y: number;
}
export type Format = "carte" | "a4" | "caces";

/** CACES : en dessous, A4 ; au-dessus, bande d'un tiers d'A4. Mesuré sur des vues en biais
 *  (jusqu'à 55°, focale de 0,5 à 0,85 diagonale) : A4 ≤ 1,73, bande ≥ 1,81. */
export const SEUIL_CACES = 1.77;

/** Rapports (grand côté / petit côté). */
export const FORMATS = { carte: 85.6 / 54, a4: 297 / 210, bande: 210 / 99 } as const;

/** Liste fermée : permis, carte conducteur, carte CQC = carte ; CACES = A4 ou bande ; le reste
 *  (AIPR, autre, documents d'entreprise et de clients) = A4. */
export function formatDuType(type: string | null | undefined): Format {
  if (type === "permis" || type === "carte_conducteur" || type === "fco_fimo") return "carte";
  if (type === "caces") return "caces";
  return "a4";
}

type V3 = [number, number, number];
const croix = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const scal = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const d = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

/** Rapport largeur / hauteur (axe x de l'image) d'après les côtés moyens : juste de face seulement. */
function rapportCotes(q: Pt[]): number {
  return (d(q[0]!, q[1]!) + d(q[3]!, q[2]!)) / Math.max(1e-6, d(q[0]!, q[3]!) + d(q[1]!, q[2]!));
}

/**
 * Rapport largeur / hauteur RÉEL du rectangle vu en perspective (méthode de Zhang et He : focale
 * estimée à partir des 4 coins, point principal au centre de l'image). Coins : haut gauche, haut
 * droit, bas droit, bas gauche. Focale indéterminée : focale typique d'un téléphone.
 */
export function rapportReel(q: Pt[], largeurImage: number, hauteurImage: number): number {
  const cx = largeurImage / 2, cy = hauteurImage / 2;
  const h = (p: Pt): V3 => [p.x - cx, p.y - cy, 1];
  const m1 = h(q[0]!), m2 = h(q[1]!), m4 = h(q[2]!), m3 = h(q[3]!);
  const k2 = scal(croix(m1, m4), m3) / scal(croix(m2, m4), m3);
  const k3 = scal(croix(m1, m4), m2) / scal(croix(m3, m4), m2);
  const n2: V3 = [k2 * m2[0] - m1[0], k2 * m2[1] - m1[1], k2 * m2[2] - m1[2]];
  const n3: V3 = [k3 * m3[0] - m1[0], k3 * m3[1] - m1[1], k3 * m3[2] - m1[2]];
  const simple = rapportCotes(q);
  if (!Number.isFinite(k2) || !Number.isFinite(k3)) return simple;
  const diag = Math.hypot(largeurImage, hauteurImage);
  // Focale estimée par les coins ; indéterminée quand deux bords restent parallèles sur la photo
  // (document incliné sans être tourné) : focale typique d'un téléphone (grand angle standard,
  // environ 0,6 fois la diagonale de l'image).
  // Point de fuite très lointain (au-delà de 20 diagonales) pour l'une des paires de bords :
  // focale mal conditionnée, on prend la focale typique.
  const fuite = (n: V3) => (Math.abs(n[2]) * diag) / Math.max(1e-9, Math.hypot(n[0], n[1]));
  let f2 = Math.min(fuite(n2), fuite(n3)) < 0.05 ? NaN : -(n2[0] * n3[0] + n2[1] * n3[1]) / (n2[2] * n3[2]);
  if (!(f2 > (0.3 * diag) ** 2 && f2 < (6 * diag) ** 2)) f2 = (FOCALE_TYPIQUE * diag) ** 2;
  const num = (n2[0] ** 2 + n2[1] ** 2) / f2 + n2[2] ** 2;
  const den = (n3[0] ** 2 + n3[1] ** 2) / f2 + n3[2] ** 2;
  const r = Math.sqrt(num / den);
  return Number.isFinite(r) && r > 0 ? r : simple;
}

/** Focale typique d'un téléphone rapportée à la diagonale de la photo (26 mm équivalent). */
export const FOCALE_TYPIQUE = 0.6;

export interface Taille {
  width: number;
  height: number;
}

/**
 * Taille de sortie : proportions EXACTES du format du type ; orientation selon le document vu
 * (rotation manuelle « Pivoter » comprise) ; CACES : A4 ou bande, au plus proche ; grand côté
 * = grand côté vu du cadre, plafonné à `max` px (comme avant).
 */
export function tailleSortie(format: Format, q: Pt[], largeurImage: number, hauteurImage: number, max = 2000): Taille {
  const r = rapportReel(q, largeurImage, hauteurImage);
  const paysage = r >= 1;
  const vu = paysage ? r : 1 / r;
  const rapport =
    format === "carte"
      ? FORMATS.carte
      : format === "a4" || vu < SEUIL_CACES
        ? FORMATS.a4
        : FORMATS.bande;
  const cote = Math.max(d(q[0]!, q[1]!), d(q[3]!, q[2]!), d(q[0]!, q[3]!), d(q[1]!, q[2]!));
  const L = Math.max(2, Math.min(max, Math.round(cote)));
  const l = Math.max(1, Math.round(L / rapport));
  return paysage ? { width: L, height: l } : { width: l, height: L };
}
