/* photo-watermark.ts — filigrane des photos de ligne (beta.35).
 * Port TypeScript de la partie PURE de front/assets/photo-watermark.js
 * (logique identique) : texte du filigrane, format date/heure locale,
 * dimensions cibles, retrait des segments APP1 (EXIF/XMP) d'un JPEG.
 *
 * NON PORTÉ (partie navigateur, comportement non encore arbitré par Manu) :
 *  - `watermarkImage(file, meta)` : décodage (createImageBitmap / <img>, orientation
 *    EXIF), dessin canvas redimensionné (~1600 px), bandeau semi-opaque, export
 *    JPEG 0,8 + miniature (fonctions internes decode, loadImg, drawBand, toBlob) ;
 *  - `toJpegBlob` (alias exporté de toBlob : canvas -> JPEG sans EXIF/XMP) ;
 *  - `blobToDataUrl(blob)` (FileReader) ;
 *  - `getGps(timeoutMs)` (navigator.geolocation).
 */

export const MAX_SIDE = 1600;
export const THUMB_SIDE = 320;
export const JPEG_QUALITY = 0.8;

const pad = (n: number): string => String(n).padStart(2, "0");

export interface GpsPosition {
  lat: number;
  lng: number;
  accuracy?: number | null;
}

/** JJ/MM/AAAA HH:MM en heure locale de l'appareil. */
export function formatStamp(date: Date | string | number): string {
  const d = date instanceof Date ? date : new Date(date);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Coordonnées lisibles (5 décimales ≈ 1 m) ou « GPS indisponible ». */
export function formatGps(pos: GpsPosition | null | undefined): string {
  if (!pos || !Number.isFinite(pos.lat) || !Number.isFinite(pos.lng)) return "GPS indisponible";
  const acc = Number.isFinite(pos.accuracy) ? ` (±${Math.round(pos.accuracy as number)} m)` : "";
  return `${pos.lat.toFixed(5)}, ${pos.lng.toFixed(5)}${acc}`;
}

export function typeLabel(type: string | null | undefined): string {
  return type === "apres" ? "Après" : "Avant";
}

export interface WatermarkMeta {
  type: string | null | undefined;
  numero?: string | null;
  takenAt: Date | string | number;
  gps?: GpsPosition | null;
}

/** Deux lignes de filigrane : [« Avant · KER-03003 », « 27/11/2026 14:05 · 48.85661, 2.35222 (±12 m) »]. */
export function watermarkLines({ type, numero, takenAt, gps }: WatermarkMeta): [string, string] {
  const first = [typeLabel(type), numero || null].filter(Boolean).join(" · ");
  return [first, `${formatStamp(takenAt)} · ${formatGps(gps)}`];
}

/** Dimensions cibles en conservant le ratio ; jamais d'agrandissement. */
export function fitSize(w: number, h: number, max: number = MAX_SIDE): { width: number; height: number } {
  if (!(w > 0) || !(h > 0)) return { width: 0, height: 0 };
  const k = Math.min(1, max / Math.max(w, h));
  return { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) };
}

/**
 * Retire les segments APP1 (EXIF / XMP) d'un JPEG. Certains moteurs (WebKit)
 * réécrivent un bloc EXIF minimal à l'encodage canvas : on l'ôte pour garantir
 * un fichier sans aucune métadonnée. Renvoie les octets inchangés si le flux
 * n'est pas un JPEG reconnu.
 */
export function stripJpegApp1(bytes: Uint8Array | ArrayBuffer): Uint8Array {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return b;
  const parts = [b.subarray(0, 2)];
  let i = 2;
  while (i + 4 <= b.length && b[i] === 0xff) {
    const marker = b[i + 1];
    if (marker === 0xda) break; // début des données image (SOS) : on garde tout le reste
    const len = (b[i + 2] << 8) | b[i + 3];
    if (len < 2 || i + 2 + len > b.length) return b; // flux inattendu : inchangé
    if (marker !== 0xe1) parts.push(b.subarray(i, i + 2 + len));
    i += 2 + len;
  }
  parts.push(b.subarray(i));
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
