// Repris de kertec.fr (app/src/features/viewer/pdf-view.tsx, 08/12/2026) ; page nommée « Page n sur N ».
/*
 * Pages d'un PDF empilées, défilement vertical (visionneuse). Chaque page a sa place réservée
 * (proportions) et n'est dessinée qu'à l'approche de l'écran (mémoire bornée sur iPhone).
 * Zoom : largeur des pages × `zoom` (défilement horizontal si > 1).
 */
import { Loader2Icon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { PdfDoc } from "./pdf-engine";

export const PDF_MAX_PAGES = 60;

export function PdfView({ blob, zoom, label }: { blob: Blob; zoom: number; label: string }) {
  const [doc, setDoc] = useState<PdfDoc | null>(null);
  const [sizes, setSizes] = useState<{ w: number; h: number }[]>([]);
  const [error, setError] = useState(false);
  useEffect(() => {
    let alive = true;
    let task: ReturnType<typeof import("./pdf-engine").openPdf> | null = null;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- repris tel quel : remise à zéro au changement de fichier
    setDoc(null); setSizes([]); setError(false);
    void (async () => {
      try {
        const [{ openPdf }, buf] = await Promise.all([import("./pdf-engine"), blob.arrayBuffer()]);
        task = openPdf(buf);
        const opened = await task.promise;
        const n = Math.min(opened.numPages, PDF_MAX_PAGES);
        const out: { w: number; h: number }[] = [];
        for (let i = 1; i <= n; i++) {
          const vp = (await opened.getPage(i)).getViewport({ scale: 1 });
          out.push({ w: vp.width, h: vp.height });
        }
        if (alive) { setDoc(opened); setSizes(out); }
      } catch { if (alive) setError(true); }
    })();
    return () => { alive = false; void task?.destroy(); };
  }, [blob]);

  if (error) return <p role="alert" className="m-auto px-4 text-center text-sm text-white">Ce PDF ne peut pas être affiché. Téléchargez-le pour l'ouvrir.</p>;
  if (!doc) return <Loader2Icon className="m-auto size-7 animate-spin text-white/80" aria-label="Chargement du document" />;
  return (
    <div className="flex flex-col items-center gap-3 py-2" style={{ width: `${zoom * 100}%` }} data-testid="pdf-pages" aria-label={label}>
      {sizes.map((s, i) => <PdfPage key={i} doc={doc} n={i + 1} ratio={s.h / s.w} />)}
      {doc.numPages > PDF_MAX_PAGES ? (
        <p className="px-4 text-center text-sm text-white/85">Pages suivantes ({doc.numPages - PDF_MAX_PAGES}) : téléchargez le document.</p>
      ) : null}
    </div>
  );
}

function PdfPage({ doc, n, ratio }: { doc: PdfDoc; n: number; ratio: number }) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let task: { cancel(): void } | null = null;
    let done = false;
    const io = new IntersectionObserver(async (entries) => {
      if (done || !entries.some((e) => e.isIntersecting)) return;
      done = true;
      io.disconnect();
      const page = await doc.getPage(n);
      const c = canvas.current;
      if (!c) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const vp1 = page.getViewport({ scale: 1 });
      const scale = Math.min(2.5, (el.clientWidth * dpr) / vp1.width);
      const vp = page.getViewport({ scale });
      c.width = Math.floor(vp.width); c.height = Math.floor(vp.height);
      const t = page.render({ canvas: c, viewport: vp });
      task = t;
      try { await t.promise; setDrawn(true); } catch { /* annulé */ }
    }, { rootMargin: "100% 0px" });
    io.observe(el);
    return () => { io.disconnect(); task?.cancel(); };
  }, [doc, n]);
  return (
    <div ref={box} role="img" aria-label={`Page ${n} sur ${doc.numPages}`} className="relative w-full bg-white shadow-lg" style={{ aspectRatio: `1 / ${ratio}` }} data-pdf-page={n}>
      <canvas ref={canvas} className="block size-full" aria-hidden="true" />
      {!drawn ? <Loader2Icon className="absolute inset-0 m-auto size-6 animate-spin text-muted-foreground" aria-hidden="true" /> : null}
    </div>
  );
}
