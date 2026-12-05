/**
 * Visionneuse PDF intégrée (port de front/ : jamais de nouvel onglet) :
 * toutes les pages rendues par pdf.js (chargé à la première ouverture),
 * « Chargement du PDF… », repli « Aperçu indisponible. Utilisez « Télécharger ». »,
 * « Partager / Télécharger » (partage natif, sinon téléchargement).
 */
import { Share2 } from "lucide-react";
import { useEffect, useState } from "react";
import { BrandButton } from "@/components/app/brand-button";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { closePdfViewer, sharePdf, usePdfView } from "./lv-pdf";

export function PdfViewer() {
  const view = usePdfView();
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [host, setHost] = useState<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!view || !host) return;
    let alive = true;
    // Rendu asynchrone : l'état de chargement est voulu ici.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setStatus("loading");
    import("./pdf-render")
      .then(({ renderPdfInto }) => renderPdfInto(view.blob, host))
      .then((ok) => alive && setStatus(ok ? "ready" : "error"))
      .catch(() => alive && setStatus("error"));
    return () => {
      alive = false;
    };
  }, [view, host]);

  return (
    <Dialog open={view !== null} onOpenChange={(o) => !o && closePdfViewer()}>
      <DialogContent size="xl" className="flex h-[min(92dvh,56rem)] flex-col gap-3">
        <DialogHeader>
          <DialogTitle>{view?.filename.replace(/\.pdf$/i, "") ?? "PDF"}</DialogTitle>
          <DialogDescription className={view?.note ? undefined : "sr-only"}>
            {view?.note ? `Version hors ligne ${view.note}` : "Aperçu de la lettre de voiture"}
          </DialogDescription>
        </DialogHeader>
        <div className="relative min-h-0 flex-1 overflow-y-auto rounded-lg bg-muted p-2" aria-busy={status === "loading"}>
          {status === "loading" && <p className="p-4 text-sm text-muted-foreground">Chargement du PDF…</p>}
          {status === "error" && <p className="p-4 text-sm text-muted-foreground">Aperçu indisponible. Utilisez « Partager / Télécharger ».</p>}
          <div ref={setHost} data-testid="pdf-pages" aria-label="Aperçu du PDF" role="group" className="flex flex-col gap-2" />
        </div>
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
