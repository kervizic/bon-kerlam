/* photo-watermark.ts — filigrane des photos de ligne (beta.35).
 * Port TypeScript de la partie PURE de front/assets/photo-watermark.js
 * (logique identique) : texte du filigrane, format date/heure locale,
 * dimensions cibles, retrait des segments APP1 (EXIF/XMP) d'un JPEG.
 *
 * Partie navigateur portée à l'étape 2a (photos par ligne, décision Manu 05/12) :
 * voir le bas du fichier. Anciennement NON PORTÉ :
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

/** Coordonnées lisibles (5 décimales ≈ 1 m) ; sans position : chaîne vide (rien n'est inscrit). */
export function formatGps(pos: GpsPosition | null | undefined): string {
  if (!pos || !Number.isFinite(pos.lat) || !Number.isFinite(pos.lng)) return "";
  const acc = Number.isFinite(pos.accuracy) ? ` (±${Math.round(pos.accuracy as number)} m)` : "";
  return `${pos.lat.toFixed(5)}, ${pos.lng.toFixed(5)}${acc}`;
}

export function typeLabel(type: string | null | undefined): string {
  return type === "apres" ? "Après" : "Avant";
}

export interface WatermarkMeta {
  type: string | null | undefined;
  numero?: string | null;
  /** Absente = aucune date inscrite (photo importée sans date dans le fichier). */
  takenAt?: Date | string | number | null;
  gps?: GpsPosition | null;
}

/**
 * Lignes du filigrane : [« Avant · KER-03003 », « 27/11/2026 14:05 · 48.85661, 2.35222 (±12 m) »].
 * Sans date ni position, la seconde ligne disparaît ; sans position, rien n'est
 * inscrit pour le GPS (règle Manu 05/12/2026 : plus de « GPS indisponible »).
 */
export function watermarkLines({ type, numero, takenAt, gps }: WatermarkMeta): string[] {
  const first = [typeLabel(type), numero || null].filter(Boolean).join(" · ");
  const second = [takenAt != null ? formatStamp(takenAt) : "", formatGps(gps)].filter(Boolean).join(" · ");
  return second ? [first, second] : [first];
}

export type PhotoOrigin = "camera" | "import";

/**
 * Données inscrites sur la photo (règle Manu 05/12/2026, écart voulu avec front/) :
 * - prise avec l'appareil depuis l'appli : date et GPS de la photo (EXIF), sinon
 *   ceux du navigateur (heure de la prise, géolocalisation) ; sans GPS : rien ;
 * - importée (galerie, fichier) : JAMAIS de donnée du navigateur ; seulement la
 *   date et le lieu contenus dans le fichier, sinon rien.
 */
export function photoMeta(
  origin: PhotoOrigin,
  exif: { takenAt?: Date; gps?: { lat: number; lng: number } },
  browser: { now: Date; gps: GpsPosition | null },
): { takenAt: Date | null; gps: GpsPosition | null } {
  if (origin === "import") return { takenAt: exif.takenAt ?? null, gps: exif.gps ?? null };
  return { takenAt: exif.takenAt ?? browser.now, gps: exif.gps ?? browser.gps };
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


/* ------------------------------------------------------------ Navigateur -- */
/* Port de front/assets/photo-watermark.js (decode, toBlob, drawBand,
 * watermarkImage, getGps, blobToDataUrl) : logique identique. */

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result));
    fr.onerror = () => reject(fr.error);
    fr.readAsDataURL(blob);
  });
}

async function loadImg(src: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.decoding = "async";
  img.src = src;
  await img.decode();
  return img;
}

type Decoded = ImageBitmap | HTMLImageElement;

async function decode(file: Blob): Promise<Decoded> {
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch {
      /* repli <img> (anciens WebKit) */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    return await loadImg(url);
  } catch {
    return loadImg(await blobToDataUrl(file));
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** JPEG sans segment EXIF (APP1) : la position GPS ne fuit pas dans le fichier. */
export async function toJpegBlob(canvas: HTMLCanvasElement, quality = JPEG_QUALITY): Promise<Blob> {
  const raw = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Encodage JPEG impossible"))), "image/jpeg", quality);
  });
  return new Blob([stripJpegApp1(new Uint8Array(await raw.arrayBuffer())) as BlobPart], { type: "image/jpeg" });
}

function drawBand(ctx: CanvasRenderingContext2D, width: number, height: number, lines: readonly string[]): void {
  const fs = Math.max(14, Math.round(Math.min(width, height) * 0.032));
  const lh = Math.round(fs * 1.3);
  const padY = Math.round(fs * 0.6);
  const padX = Math.round(fs * 0.8);
  const bandH = lh * lines.length + padY * 2;
  ctx.fillStyle = "rgba(0, 0, 0, 0.55)"; // lisible sur fond clair ET sombre
  ctx.fillRect(0, height - bandH, width, bandH);
  ctx.font = `600 ${fs}px -apple-system, "Segoe UI", Roboto, Arial, sans-serif`;
  ctx.textBaseline = "top";
  ctx.fillStyle = "#ffffff";
  ctx.shadowColor = "rgba(0, 0, 0, 0.6)";
  ctx.shadowBlur = Math.round(fs / 6);
  lines.forEach((line, i) => ctx.fillText(line, padX, height - bandH + padY + i * lh, width - padX * 2));
  ctx.shadowBlur = 0;
}

/** Photo redimensionnée (1600 px), filigranée (type, n°, date/heure, GPS), JPEG sans EXIF + miniature. */
export async function watermarkImage(file: Blob, meta: WatermarkMeta): Promise<{ blob: Blob; thumb: Blob; width: number; height: number }> {
  const src = await decode(file);
  const sw = (src as ImageBitmap).width || (src as HTMLImageElement).naturalWidth;
  const sh = (src as ImageBitmap).height || (src as HTMLImageElement).naturalHeight;
  const { width, height } = fitSize(sw, sh, MAX_SIDE);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas indisponible");
  ctx.drawImage(src, 0, 0, width, height);
  if ("close" in src && typeof src.close === "function") src.close();
  drawBand(ctx, width, height, watermarkLines(meta));
  const blob = await toJpegBlob(canvas);
  const t = fitSize(width, height, THUMB_SIDE);
  const tc = document.createElement("canvas");
  tc.width = t.width;
  tc.height = t.height;
  tc.getContext("2d")?.drawImage(canvas, 0, 0, t.width, t.height);
  const thumb = await toJpegBlob(tc, 0.7);
  canvas.width = canvas.height = 0; // libère la mémoire (iOS)
  tc.width = tc.height = 0;
  return { blob, thumb, width, height };
}

/** Position + motif d'échec (« denied » = autorisation refusée). */
export function getGpsDetailed(timeoutMs = 8000): Promise<{ pos: GpsPosition | null; denied: boolean }> {
  return new Promise((resolve) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return resolve({ pos: null, denied: false });
    let done = false;
    const finish = (v: { pos: GpsPosition | null; denied: boolean }) => {
      if (!done) {
        done = true;
        resolve(v);
      }
    };
    setTimeout(() => finish({ pos: null, denied: false }), timeoutMs + 500);
    navigator.geolocation.getCurrentPosition(
      (p) => finish({ pos: { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }, denied: false }),
      (e) => finish({ pos: null, denied: e.code === 1 }),
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 60000 },
    );
  });
}

export function getGps(timeoutMs = 8000): Promise<GpsPosition | null> {
  return new Promise((resolve) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return resolve(null);
    let done = false;
    const finish = (v: GpsPosition | null) => {
      if (!done) {
        done = true;
        resolve(v);
      }
    };
    setTimeout(() => finish(null), timeoutMs + 500);
    navigator.geolocation.getCurrentPosition(
      (p) => finish({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }),
      () => finish(null),
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 60000 },
    );
  });
}
