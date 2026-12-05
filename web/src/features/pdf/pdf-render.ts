/**
 * Rendu d'un PDF en pages <canvas> (port de front/assets/pdf-viewer.js) avec
 * pdfjs-dist, chargé À LA DEMANDE (import dynamique depuis la visionneuse) ;
 * le worker pdf.js est auto-hébergé dans le build (aucun CDN). Toutes les
 * pages empilées, ajustées à la largeur, densité de pixels plafonnée à 2 ; un
 * nouveau rendu annule le précédent.
 */
import * as pdfjsLib from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

let renderToken = 0;

/** Rend `blob` dans `host` ; renvoie false si l'aperçu est impossible. */
export async function renderPdfInto(blob: Blob, host: HTMLElement): Promise<boolean> {
  const myToken = ++renderToken;
  let pdf: pdfjsLib.PDFDocumentProxy;
  try {
    const data = new Uint8Array(await blob.arrayBuffer());
    pdf = await pdfjsLib.getDocument({ data }).promise;
  } catch {
    return myToken !== renderToken; // erreur seulement pour le rendu courant
  }
  if (myToken !== renderToken) return true;
  host.replaceChildren();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const hostWidth = () => Math.max(1, host.clientWidth || host.offsetWidth || window.innerWidth);
  for (let p = 1; p <= pdf.numPages; p++) {
    if (myToken !== renderToken) return true;
    const page = await pdf.getPage(p);
    const base = page.getViewport({ scale: 1 });
    const vp = page.getViewport({ scale: (hostWidth() / base.width) * dpr });
    const canvas = document.createElement("canvas");
    canvas.width = Math.floor(vp.width);
    canvas.height = Math.floor(vp.height);
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", `Page ${p} sur ${pdf.numPages}`);
    canvas.className = "block h-auto w-full rounded-md bg-white shadow-sm";
    host.appendChild(canvas);
    await page.render({ canvas, viewport: vp }).promise;
  }
  return true;
}
