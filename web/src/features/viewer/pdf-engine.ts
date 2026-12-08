/*
 * PDF.js (pdfjs-dist 6.5.438, Apache-2.0, déjà dépendance du projet), chargé À LA DEMANDE par la
 * visionneuse (import dynamique : rien dans le paquet initial). Adapté de kertec.fr : même worker
 * qu'avant dans bon-kerlam (fichier .mjs de même origine sous /react/assets/, servi en
 * application/javascript par nginx, cf. DEPLOIEMENT.md), donc CSP inchangée :
 *   - pas d'eval (PDF.js 6), pas de WebAssembly (useWasm: false) -> décodeurs JBIG2 / JPEG 2000
 *     en repli JavaScript ;
 *   - document passé en mémoire (ArrayBuffer), jamais d'URL ouverte.
 */
import * as pdfjs from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export type PdfDoc = Awaited<ReturnType<typeof openPdf>["promise"]>;

export function openPdf(data: ArrayBuffer) {
  return pdfjs.getDocument({ data: new Uint8Array(data), useWasm: false, enableXfa: false });
}
