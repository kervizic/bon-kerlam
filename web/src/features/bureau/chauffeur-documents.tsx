/**
 * Documents d'un chauffeur, côté bureau (admin seul, droits 0035 inchangés). Manu
 * 09/12/2026 : « On ne peut pas reprendre la même présentation que dans la partie
 * chauffeur ? » -> EXACTEMENT les briques de l'onglet Documents du chauffeur :
 * barre « + Ajouter un document » + partage + ⓘ, liste vignette / type / échéance,
 * toucher = visionneuse, glisser = supprimer / modifier (icônes seules), écran d'un
 * document DANS la fiche (plus de panneau par-dessus un panneau), même sélecteur
 * photo / fichier. Fichiers lus par URL signées courtes (vignettes et visionneuse).
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, useState } from "react";
import { confirm } from "@/components/app/confirm";
import { SectionHeader } from "@/components/app/section-header";
import { DocEditor, DocFichiers, DocViewer, DocumentsBarre, DocumentsListe, type DocAdaptateur } from "@/features/documents/documents-page";
import type { Doc } from "@/features/documents/docs-store";
import { PartageDialog } from "@/features/documents/partage-dialog";
import { PartagesJournal } from "@/features/documents/partages-journal";
import { loadData } from "@/lib/api/queries";
import type { Chauffeur, DocumentChauffeur } from "@/lib/api/types";
import { fetchBlob } from "@/lib/file-delivery";
import { docShortTitle, filePath, formatDateFr, rowOf, sortDocs, type DocRow } from "@/lib/logic/doc-store";
import { notifyError } from "@/lib/notify";

type DocVu = DocRow & { id?: string; files: Record<string, Blob> };

export function ChauffeurDocuments({ chauffeur }: { chauffeur: Chauffeur }) {
  const qc = useQueryClient();
  const cle = ["bureau", "documents-chauffeur", chauffeur.id];
  const [edition, setEdition] = useState<string | null>(null); // id du document, « nouveau » ou rien
  const [montre, setMontre] = useState<{ doc: DocVu; side: "recto" | "verso" } | null>(null);
  const [partage, setPartage] = useState(false);
  const compte = useQuery({ queryKey: ["bureau", "compte-chauffeur", chauffeur.id], queryFn: async () => (await loadData()).rpcDocumentsCompteChauffeur(chauffeur.id).catch(() => null) });
  const owner = compte.data?.owner_id ?? null;
  const docs = useQuery({
    queryKey: cle,
    // Compte du chauffeur (même e-mail) : ses documents ; fiche sans compte : documents de la fiche.
    queryFn: async () => {
      const d = await loadData();
      const c = await d.rpcDocumentsCompteChauffeur(chauffeur.id).catch(() => null);
      return c ? d.listDocumentsChauffeur(c.owner_id, null) : d.listDocumentsChauffeur(null, chauffeur.id);
    },
  });
  const liste: Doc[] = useMemo(
    () => sortDocs((docs.data ?? []) as unknown as DocRow[]).map((d) => ({ ...(d as DocRow), files: {}, pending: false }) as Doc),
    [docs.data],
  );

  const urlSignee = useCallback(async (path: string) => (await (await loadData()).signedUrlsDocuments([path]))[path] ?? null, []);
  const chargerFichier = useCallback(async (path: string) => fetchBlob(await urlSignee(path)), [urlSignee]);

  const rafraichir = () => qc.invalidateQueries({ queryKey: cle });
  const adaptateur: DocAdaptateur = {
    chemin: (docId, ext) => filePath(owner ?? 0, docId, crypto.randomUUID(), ext, { chauffeurId: owner == null ? chauffeur.id : null }),
    enregistrer: async (d, fichiers, originaux) => {
      const row = { ...(rowOf(d) as Partial<DocumentChauffeur> & { id: string }), owner_id: owner, chauffeur_id: owner == null ? chauffeur.id : null };
      const data = await loadData();
      await data.sendDocumentOp({ kind: "upsert", docId: d.id, row, files: fichiers });
      // Photo d'origine (0055) : après la face, sans l'attendre ; un échec reste sans effet.
      if (originaux && Object.keys(originaux).length) void data.sendDocumentOp({ kind: "original", docId: d.id, files: originaux }).catch(() => {});
      await rafraichir();
      return "ok";
    },
    supprimer: async (id) => {
      await (await loadData()).sendDocumentOp({ kind: "delete", docId: id });
      await rafraichir();
    },
  };

  const supprimer = async (d: Doc) => {
    if (!(await confirm({ title: `Supprimer : ${docShortTitle(d)} ?`, description: "Le document et ses fichiers seront supprimés.", confirmLabel: "Supprimer", destructive: true }))) return;
    try {
      await adaptateur.supprimer(d.id!);
    } catch {
      notifyError("Suppression impossible. Vérifiez le réseau puis réessayez.");
    }
  };

  const exp = (type: string) => liste.find((d) => d.type === type)?.expiration ?? null;
  const visionneuse = <DocViewer doc={montre?.doc ?? null} side={montre?.side} fetchSigned={urlSignee} onClose={() => setMontre(null)} />;

  let corps;
  if (edition) {
    const doc = edition === "nouveau" ? null : (liste.find((d) => d.id === edition) ?? null);
    corps = (
      <DocEditor key={edition} doc={doc} adaptateur={adaptateur} onDone={() => setEdition(null)} onShow={(d, side) => setMontre({ doc: d, side })} titreNiveau="h3" />
    );
  } else if (docs.isPending) corps = <p className="text-sm text-muted-foreground">Chargement…</p>;
  else if (docs.isError) corps = <p className="text-sm text-status-expired">Documents indisponibles.</p>;
  else
    corps = (
      <>
        <p className="text-sm text-muted-foreground">
          Carte CQC : {exp("fco_fimo") ? `Exp. ${formatDateFr(exp("fco_fimo"))}` : "-"} · Carte conducteur : {exp("carte_conducteur") ? `Exp. ${formatDateFr(exp("carte_conducteur"))}` : "-"}
          {exp("aipr") ? ` · AIPR : Exp. ${formatDateFr(exp("aipr"))}` : ""}
        </p>
        <DocumentsBarre onAjouter={() => setEdition("nouveau")} onPartager={liste.length > 0 ? () => setPartage(true) : undefined} partageLabel="Partager les documents" />
        {liste.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucun document.</p>
        ) : (
          <DocumentsListe docs={liste} onShow={(d) => setMontre({ doc: d, side: d.recto_path ? "recto" : "verso" })} onModifier={(d) => setEdition(d.id!)} onSupprimer={(d) => void supprimer(d)} />
        )}
        <PartagesJournal chauffeurId={chauffeur.id} />
        {partage && <PartageDialog open onClose={() => setPartage(false)} docs={liste} chauffeurId={chauffeur.id} />}
      </>
    );

  return (
    <DocFichiers.Provider value={chargerFichier}>
      <section aria-labelledby={`docs-${chauffeur.id}`} className="flex flex-col gap-2">
        {!edition && <SectionHeader as="h3" id={`docs-${chauffeur.id}`} title="Documents" />}
        {corps}
        {visionneuse}
      </section>
    </DocFichiers.Provider>
  );
}
