import { SecondaryButton } from "@/components/app/secondary-button";
/**
 * Écran de connexion, sans session et hors ligne : accès aux documents déjà en
 * cache sur l'appareil, en LECTURE SEULE avec « Montrer » (contrôle routier).
 * Visible seulement s'il y a au moins un document en cache ; réévalué à chaque
 * passage en ligne / hors ligne.
 */
import { FileText } from "lucide-react";
import { useEffect, useState } from "react";
import { Sheet } from "@/components/app/sheet";
import { sortDocs } from "@/lib/logic/doc-store";
import { DocLine, DocViewer } from "./documents-page";
import { docsStore, type Doc } from "./docs-store";

export function OfflineDocsButton() {
  const [docs, setDocs] = useState<Doc[]>([]);
  const [open, setOpen] = useState(false);
  const [showing, setShowing] = useState<Doc | null>(null);
  useEffect(() => {
    const refresh = () => void docsStore.offlineDocs().then((d) => setDocs(sortDocs(d)));
    refresh();
    window.addEventListener("online", refresh);
    window.addEventListener("offline", refresh);
    return () => {
      window.removeEventListener("online", refresh);
      window.removeEventListener("offline", refresh);
    };
  }, []);
  if (!docs.length) return null;
  return (
    <>
      <SecondaryButton leadingIcon={FileText} className="w-full" onClick={() => setOpen(true)}>
        Mes documents (sans réseau)
      </SecondaryButton>
      <Sheet open={open} onOpenChange={setOpen} title="Mes documents" description="Consultation sans réseau, en lecture seule.">
        <ul className="flex max-h-[60dvh] flex-col gap-2 overflow-y-auto pb-2" aria-label="Documents en cache" data-outil-metier="documents-hors-reseau">
          {docs.map((d) => (
            <DocLine key={d.id} doc={d} onShow={() => setShowing(d)} />
          ))}
        </ul>
      </Sheet>
      <DocViewer doc={showing} onClose={() => setShowing(null)} />
    </>
  );
}
