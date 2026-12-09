/**
 * Section « Documents » de la fiche Chauffeur (port de front/ beta.38.1,
 * mountChauffeurDocs) : ADMIN SEUL (le bureau ne la voit pas), chargée à
 * l'ouverture de la fiche ; cartes par document (type, n°, expiration,
 * pastille) et échéances Carte CQC / Carte conducteur en lecture seule.
 * L'admin ajoute, modifie et supprime (en ligne : opération directe, sans file
 * hors ligne) ; propriétaire = le compte du chauffeur (même e-mail), sinon
 * document de fiche sans compte (chemin c/<fiche>/…).
 */
import { PartageDialog } from "@/features/documents/partage-dialog";
import { PartagesJournal } from "@/features/documents/partages-journal";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, Pencil, Plus, Share2, Trash2 } from "lucide-react";
import { useState } from "react";
import { confirm } from "@/components/app/confirm";
import { FormField, nativeControlClass } from "@/components/app/form-field";
import { Sheet } from "@/components/app/sheet";
import { Button } from "@/components/ui/button";
import { notifyError } from "@/lib/notify";
import { DOC_TYPES, filePath } from "@/lib/logic/doc-store";
import type { DocumentChauffeur } from "@/lib/api/types";
import { PillBadge, type Pill } from "@/components/app/entity-list";
import { loadData } from "@/lib/api/queries";
import type { Chauffeur } from "@/lib/api/types";
import { docTitle, expiryStatus, formatDateFr, rowOf, sortDocs } from "@/lib/logic/doc-store";
import { TYPO } from "@/lib/typo";
import { LazyViewer } from "@/features/viewer/viewer-lazy";
import { docViewerItems } from "@/features/viewer/sources";
import { rememberOpener } from "@/features/viewer/viewer-types";

const pillOf = (iso: string | null | undefined): Pill | null => {
  const s = expiryStatus(iso);
  if (s === "expired") return { label: "Expiré", tone: "expired" };
  if (s === "soon") return { label: "Bientôt", tone: "soon" };
  return null;
};

type Draft = Pick<DocumentChauffeur, "id" | "type" | "libelle" | "numero" | "expiration" | "recto_path" | "verso_path">;

function AdminDocSheet({ chauffeur, doc, onClose }: { chauffeur: Chauffeur; doc: Draft | null; onClose: () => void }) {
  const qc = useQueryClient();
  const compte = useQuery({ queryKey: ["bureau", "compte-chauffeur", chauffeur.id], queryFn: async () => (await loadData()).rpcDocumentsCompteChauffeur(chauffeur.id) });
  const [d, setD] = useState<Draft>(doc ?? { id: crypto.randomUUID(), type: "permis", libelle: null, numero: null, expiration: null, recto_path: "", verso_path: null });
  const exists = !!doc;
  const owner = compte.data?.owner_id ?? null;
  const send = async (next: Draft, files?: Record<string, Blob>) => {
    if (!next.recto_path) return; // recto obligatoire : rien n'est créé avant
    try {
      await (await loadData()).sendDocumentOp({ kind: "upsert", docId: next.id, row: { ...(rowOf(next) as Partial<DocumentChauffeur> & { id: string }), owner_id: owner, chauffeur_id: owner == null ? chauffeur.id : null }, files });
      await qc.invalidateQueries({ queryKey: ["bureau", "documents-chauffeur", chauffeur.id] });
    } catch (e) {
      notifyError(`Échec : ${e instanceof Error ? e.message : String(e)}`);
    }
  };
  const change = (patch: Partial<Draft>) => {
    const next = { ...d, ...patch };
    setD(next);
    void send(next);
  };
  const pick = (side: "recto" | "verso", file: File | undefined) => {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) return notifyError("Fichier trop volumineux (10 Mo max).");
    const ext = file.type === "application/pdf" ? "pdf" : "jpg";
    const path = filePath(owner ?? 0, d.id, crypto.randomUUID(), ext, { chauffeurId: owner == null ? chauffeur.id : null });
    const next = { ...d, [`${side}_path`]: path } as Draft;
    setD(next);
    void send(next, { [path]: file });
  };
  return (
    <Sheet open onOpenChange={(o) => !o && onClose()} title={exists ? "Modifier le document" : "Nouveau document"} description={owner == null ? "Fiche sans compte : document rattaché à la fiche." : `Propriétaire : ${compte.data?.email ?? ""}`}>
      <div className="flex flex-col gap-4 pb-2">
        <FormField label="Type">
          {(p) => (
            <select {...p} className={nativeControlClass} value={d.type} onChange={(e) => change({ type: e.target.value as Draft["type"] })}>
              {DOC_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          )}
        </FormField>
        {/* Manu 09/12/2026 : ni numéro ni libellé ; « Autre » garde un nom facultatif. */}
        {d.type === "autre" && <FormField label="Nom (facultatif)">{(p) => <input {...p} className={nativeControlClass} defaultValue={d.libelle ?? ""} onBlur={(e) => change({ libelle: e.target.value.trim() || null })} />}</FormField>}
        <FormField label="Date d'expiration (facultatif)">{(p) => <input {...p} type="date" className={nativeControlClass} defaultValue={d.expiration ?? ""} onChange={(e) => change({ expiration: e.target.value || null })} />}</FormField>
        <FormField label={d.recto_path ? "Recto (remplacer)" : "Recto (obligatoire)"} required>
          {(p) => <input {...p} type="file" accept="image/*,application/pdf" className="text-sm" onChange={(e) => pick("recto", e.target.files?.[0])} />}
        </FormField>
        <FormField label="Verso (facultatif)">{(p) => <input {...p} type="file" accept="image/*,application/pdf" className="text-sm" disabled={!d.recto_path} onChange={(e) => pick("verso", e.target.files?.[0])} />}</FormField>
      </div>
    </Sheet>
  );
}

export function ChauffeurDocuments({ chauffeur }: { chauffeur: Chauffeur }) {
  const qc = useQueryClient();
  const [editing, setEditing] = useState<Draft | null | "new">(null);
  // Visionneuse unique (08/12/2026) : document consulté sans ouvrir d'URL ni d'onglet (admin seul,
  // comme toute cette section : droits de 0035 inchangés).
  const [voir, setVoir] = useState<DocumentChauffeur | null>(null);
  const [dernier, setDernier] = useState<DocumentChauffeur | null>(null);
  const [partage, setPartage] = useState(false);
  if (voir && voir !== dernier) setDernier(voir);
  const montre = voir ?? dernier;
  const docs = useQuery({
    queryKey: ["bureau", "documents-chauffeur", chauffeur.id],
    // Compte du chauffeur (même e-mail) : ses documents ; fiche sans compte : documents de la fiche.
    queryFn: async () => {
      const d = await loadData();
      const compte = await d.rpcDocumentsCompteChauffeur(chauffeur.id).catch(() => null);
      return compte ? d.listDocumentsChauffeur(compte.owner_id, null) : d.listDocumentsChauffeur(null, chauffeur.id);
    },
  });
  const list = sortDocs((docs.data ?? []) as unknown as Parameters<typeof sortDocs>[0]) as unknown as NonNullable<typeof docs.data>;
  const exp = (type: string) => list.find((d) => d.type === type)?.expiration ?? null;
  return (
    <section aria-labelledby={`docs-${chauffeur.id}`} className="flex flex-col gap-2">
      <h3 id={`docs-${chauffeur.id}`} className={TYPO.titreCarte}>
        Documents
      </h3>
      {docs.isPending ? (
        <p className="text-sm text-muted-foreground">Chargement…</p>
      ) : docs.isError ? (
        <p className="text-sm text-status-expired">Documents indisponibles.</p>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            Carte CQC : {exp("fco_fimo") ? `Exp. ${formatDateFr(exp("fco_fimo"))}` : "-"} · Carte conducteur : {exp("carte_conducteur") ? `Exp. ${formatDateFr(exp("carte_conducteur"))}` : "-"}
            {exp("aipr") ? ` · AIPR : Exp. ${formatDateFr(exp("aipr"))}` : ""}
          </p>
          {list.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucun document.</p>
          ) : (
            <ul className="flex flex-col gap-1">
              {list.map((d) => {
                const pill = pillOf(d.expiration);
                return (
                  <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm">
                    <span className="font-medium">{docTitle(d as unknown as Parameters<typeof docTitle>[0])}</span>
                    <span className="flex items-center gap-2 text-muted-foreground">
                      {d.expiration ? ` Exp. ${formatDateFr(d.expiration)}` : null}
                      {pill && <PillBadge pill={pill} />}
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Voir ${docTitle(d as unknown as Parameters<typeof docTitle>[0])}`}
                        title="Voir"
                        onClick={(e) => {
                          rememberOpener(e.currentTarget);
                          setVoir(d);
                        }}
                      >
                        <Eye />
                      </Button>
                      <Button variant="ghost" size="icon" aria-label={`Modifier ${docTitle(d as unknown as Parameters<typeof docTitle>[0])}`} onClick={() => setEditing(d)}>
                        <Pencil />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-destructive"
                        aria-label={`Supprimer ${docTitle(d as unknown as Parameters<typeof docTitle>[0])}`}
                        onClick={async () => {
                          if (!(await confirm({ title: "Supprimer ce document ?", confirmLabel: "Supprimer", destructive: true }))) return;
                          try {
                            await (await loadData()).sendDocumentOp({ kind: "delete", docId: d.id });
                            await qc.invalidateQueries({ queryKey: ["bureau", "documents-chauffeur", chauffeur.id] });
                          } catch (e) {
                            notifyError(`Échec : ${e instanceof Error ? e.message : String(e)}`);
                          }
                        }}
                      >
                        <Trash2 />
                      </Button>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
          <span className="flex flex-wrap gap-2">
            <Button variant="secondary" leadingIcon={Plus} onClick={() => setEditing("new")}>
              Ajouter un document
            </Button>
            {/* Partage par QR / lien 1 h, côté bureau (Manu 09/12/2026). */}
            {list.length > 0 && (
              <Button variant="ghost" size="icon" aria-label="Partager les documents" title="Partager les documents" className="text-[color:var(--brand-outline)]" onClick={() => setPartage(true)}>
                <Share2 />
              </Button>
            )}
          </span>
          <PartagesJournal chauffeurId={chauffeur.id} />
          {partage && <PartageDialog open onClose={() => setPartage(false)} docs={list as unknown as Parameters<typeof PartageDialog>[0]["docs"]} chauffeurId={chauffeur.id} />}
        </>
      )}
      <LazyViewer
        open={voir !== null}
        items={
          montre
            ? docViewerItems(montre as unknown as Parameters<typeof docViewerItems>[0], async (path) => (await (await loadData()).signedUrlsDocuments([path]))[path] ?? null)
            : []
        }
        startId={montre ? `${montre.id}:${montre.recto_path ? "recto" : "verso"}` : null}
        title={montre ? `${docTitle(montre as unknown as Parameters<typeof docTitle>[0])} · ${chauffeur.nom ?? "Chauffeur"}` : "Document"}
        noun="document"
        zipName={montre ? `${docTitle(montre as unknown as Parameters<typeof docTitle>[0])} ${chauffeur.nom ?? ""}`.trim() : "documents"}
        onClose={() => setVoir(null)}
      />
      {editing && <AdminDocSheet chauffeur={chauffeur} doc={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    </section>
  );
}
