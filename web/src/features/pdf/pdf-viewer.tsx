/**
 * Visionneuse PDF intégrée : aperçu natif du navigateur (iframe) + « Partager /
 * Télécharger ». front/ utilisait pdf.js (pdfjs-dist vendorisé) : cette
 * dépendance n'est pas dans la liste autorisée de l'étape 2a (décision Manu à
 * prendre) ; en attendant, l'aperçu natif suffit sur ordinateur et Android, et
 * le partage reste disponible partout (iOS : aperçu natif plein écran).
 */
import { Share2 } from "lucide-react";
import { useEffect, useMemo } from "react";
import { BrandButton } from "@/components/app/brand-button";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { closePdfViewer, sharePdf, usePdfView } from "./lv-pdf";

export function PdfViewer() {
  const view = usePdfView();
  const url = useMemo(() => (view ? URL.createObjectURL(view.blob) : null), [view]);
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );

  return (
    <Dialog open={view !== null} onOpenChange={(o) => !o && closePdfViewer()}>
      <DialogContent size="xl" className="flex h-[min(90dvh,56rem)] flex-col gap-3">
        <DialogHeader>
          <DialogTitle>{view?.filename.replace(/\.pdf$/i, "") ?? "PDF"}</DialogTitle>
          <DialogDescription className={view?.note ? undefined : "sr-only"}>
            {view?.note ? `Version hors ligne ${view.note}` : "Aperçu de la lettre de voiture"}
          </DialogDescription>
        </DialogHeader>
        {url && <iframe title="Aperçu du PDF" src={url} className="min-h-0 w-full flex-1 rounded-lg border bg-white" />}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={closePdfViewer}>
            Fermer
          </Button>
          <BrandButton leadingIcon={Share2} onClick={() => view && void sharePdf(view)}>
            Partager / Télécharger
          </BrandButton>
        </div>
      </DialogContent>
    </Dialog>
  );
}
