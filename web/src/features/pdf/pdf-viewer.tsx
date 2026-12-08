/**
 * PDF d'une lettre de voiture : la visionneuse UNIQUE de l'appli (reprise de kertec.fr,
 * 08/12/2026) à la place de l'ancienne fenêtre « Partager / Télécharger » : pages PDF.js en
 * défilement vertical, télécharger = feuille de partage (mobile) ou téléchargement (ordinateur),
 * jamais de nouvel onglet. Toujours montée : fermeture animée, focus rendu à « Exporter en PDF ».
 */
import { useState } from "react";
import { LazyViewer } from "@/features/viewer/viewer-lazy";
import { closePdfViewer, usePdfView, type PdfView } from "./lv-pdf";

export function PdfViewer() {
  const view = usePdfView();
  const [last, setLast] = useState<PdfView | null>(view);
  if (view && view !== last) setLast(view);
  const shown = view ?? last;
  const base = shown?.filename.replace(/\.pdf$/i, "") ?? "Lettre de voiture";
  return (
    <LazyViewer
      open={view !== null}
      items={shown ? [{ id: `lv-pdf:${shown.filename}`, name: shown.filename, blob: shown.blob, load: async () => shown.blob, deletable: false }] : []}
      startId={shown ? `lv-pdf:${shown.filename}` : null}
      title={shown?.note ? `${base} · version hors ligne ${shown.note}` : base}
      noun="document"
      zipName={base}
      onClose={closePdfViewer}
    />
  );
}
