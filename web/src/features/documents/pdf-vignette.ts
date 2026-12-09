/**
 * Vignette de la 1re page d'un PDF (Manu 09/12/2026 : « oui pour vignette pdf »), au même
 * format que celles des photos (JPEG, 360 px au plus grand côté, qualité 0,75), stockée à
 * côté de l'original sous le nom « <fichier>.thumb.jpg ». PDF.js (déjà dépendance, chargé à
 * la demande par le moteur de la visionneuse, sans le modifier). Échec = pas de vignette.
 */
import { THUMB_SIDE } from "./scanner";

export async function vignettePdf(pdf: Blob): Promise<Blob | null> {
  try {
    const { openPdf } = await import("@/features/viewer/pdf-engine");
    const tache = openPdf(await pdf.arrayBuffer());
    const doc = await tache.promise;
    try {
      const page = await doc.getPage(1);
      const vp1 = page.getViewport({ scale: 1 });
      const scale = THUMB_SIDE / Math.max(vp1.width, vp1.height);
      const vp = page.getViewport({ scale });
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(vp.width));
      c.height = Math.max(1, Math.round(vp.height));
      const ctx = c.getContext("2d");
      if (!ctx) return null;
      ctx.fillStyle = "#ffffff"; // fond blanc (pages sans fond)
      ctx.fillRect(0, 0, c.width, c.height);
      await page.render({ canvas: c, viewport: vp }).promise;
      return await new Promise<Blob | null>((ok) => c.toBlob((b) => ok(b), "image/jpeg", 0.75));
    } finally {
      void tache.destroy();
    }
  } catch {
    return null;
  }
}
