/**
 * Moteurs du scanner de documents. « maison » = port exact de
 * front/assets/doc-scanner.js (détection par seuillage d'Otsu + homographie).
 * Le moteur jscanify + OpenCV.js est chargé à la demande (cf. jscanify-engine.ts).
 */
import { detectCorners, enhance, outputSize, warpPerspective, type EnhanceMode, type Point, type RasterImage } from "@/lib/logic/doc-scanner";

/** Taille de travail (front/ WORK_SIDE, mémoire iOS). */
export const WORK_SIDE = 3000;

export interface ScannerEngine {
  name: string;
  detect(img: RasterImage): Promise<Point[] | null>;
  warp(img: RasterImage, corners: Point[], mode: EnhanceMode): Promise<RasterImage>;
}

export const maisonEngine: ScannerEngine = {
  name: "maison",
  detect: async (img) => detectCorners(img),
  warp: async (img, corners, mode) => enhance(warpPerspective(img, corners, outputSize(corners)), mode),
};

/** Fichier image -> ImageData (orientation EXIF respectée), côté long ≤ max. */
export async function fileToImageData(file: Blob, max = WORK_SIDE): Promise<ImageData> {
  let src: ImageBitmap | HTMLImageElement | null = null;
  if (typeof createImageBitmap === "function") {
    try {
      src = await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch {
      src = null;
    }
  }
  if (!src) {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      src = img;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  const sw = (src as ImageBitmap).width || (src as HTMLImageElement).naturalWidth;
  const sh = (src as ImageBitmap).height || (src as HTMLImageElement).naturalHeight;
  const k = Math.min(1, max / Math.max(sw, sh));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(sw * k));
  c.height = Math.max(1, Math.round(sh * k));
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas indisponible");
  ctx.drawImage(src, 0, 0, c.width, c.height);
  if ("close" in src && typeof src.close === "function") src.close();
  return ctx.getImageData(0, 0, c.width, c.height);
}

/** Image -> canvas. */
export function toCanvas(img: RasterImage): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = img.width;
  c.height = img.height;
  const ctx = c.getContext("2d");
  if (!ctx) return c;
  const id = ctx.createImageData(img.width, img.height);
  id.data.set(img.data);
  ctx.putImageData(id, 0, 0);
  return c;
}
