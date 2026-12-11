/**
 * Documents d'ENTREPRISE et de CLIENTS (migration 0052, accord de Manu du 10/12/2026).
 * - Chauffeur : onglet Documents, sous ses propres documents, sections « Entreprise » puis
 *   « Clients », repliables ; lecture seule, consultables hors réseau (partages-store).
 * - Bureau : entrée « Documents » (mêmes sections, avec ajout / modification / suppression) et
 *   fiche client (dossier du client seul). Les deux endroits lisent les MÊMES lignes.
 * - Licences de transport : un ALBUM de fichiers qu'on feuillette dans la visionneuse, comme
 *   le recto / verso d'un document chauffeur.
 * Briques communes : liste à glisser (aucun « ⋮ »), cibles 48 px, visionneuse unique.
 * Composants indépendants de la page : réutilisables tels quels dans un futur menu
 * « Entreprise > Documents ».
 */
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronUp, FileText, ImagePlus, Pencil, Trash2 } from "lucide-react";
import { Suspense, useEffect, useId, useMemo, useRef, useState } from "react";
import { AddTextButton } from "@/components/app/add-text-button";
import { AjouterButton } from "@/components/app/ajouter-button";
import { PageSection, SousSection } from "@/components/app/page-section";
import { BrandButton } from "@/components/app/brand-button";
import { confirm } from "@/components/app/confirm";
import { FormField, nativeControlClass } from "@/components/app/form-field";
import { IconAction } from "@/components/app/icon-action";
import { Sheet } from "@/components/app/sheet";
import { SectionHeader } from "@/components/app/section-header";
import { HoverActions, SwipeRow, type RowAction } from "@/components/app/swipe-row";
import { TextAction } from "@/components/app/text-action";
import { LazyViewer } from "@/features/viewer/viewer-lazy";
import { rememberOpener, type ViewerItem } from "@/features/viewer/viewer-types";
import { loadData, useClientsQuery } from "@/lib/api/queries";
import type { DocPartagePortee, DocPartageType, DocumentPartage, DocumentPartageFichier, IdLike } from "@/lib/api/types";
import { fetchBlob } from "@/lib/file-delivery";
import { formatDateFr } from "@/lib/format";
import {
  cheminFichier, clientDuDoc, deplacer, docsDuClient, erreurDocPartage,
  fichiersTries, MAX_FICHIERS, nbFichiersTexte, partagesAffiches, titreDocPartage, trierDocsPartages, TYPES_PAR_PORTEE, TYPES_PARTAGES,
} from "@/lib/logic/doc-partages";
import { thumbOf } from "@/lib/logic/doc-store";
import { correspond } from "@/lib/logic/recherche";
import { notifyError, notifySuccess } from "@/lib/notify";
import { TYPO } from "@/lib/typo";
import { useMediaQuery } from "@/lib/use-media-query";
import { cn } from "@/lib/utils";
import { vignettePdf } from "./pdf-vignette";
import { CadrageEssai, CameraEssai, choisir, versFichier } from "./scanner-essai";
import { envoyerOriginal, originalAuPlusTard } from "@/lib/logic/originaux";
import { preparerOriginal } from "./original";
import { partagesStore, usePartages, usePartagesCharges, type PartageLocal } from "./partages-store";

const MAX_OCTETS = 10 * 1024 * 1024;

function useChauffeursNoms() {
  const q = useQuery({ queryKey: ["chauffeurs"], queryFn: async () => (await loadData()).listChauffeurs(), staleTime: 300_000 });
  return useMemo(() => {
    const m = new Map((q.data ?? []).map((c) => [String(c.id), c.nom]));
    return { liste: q.data ?? [], nom: (id: IdLike) => m.get(String(id)) ?? null };
  }, [q.data]);
}

function useClientsNoms() {
  const q = useClientsQuery();
  return useMemo(() => {
    const m = new Map((q.data ?? []).map((c) => [String(c.id), c.raison_sociale]));
    return { liste: (q.data ?? []).filter((c) => c.actif !== false && !c.merged_into_id), nom: (id: IdLike) => m.get(String(id)) ?? null };
  }, [q.data]);
}

/** Ligne de date : « Du 18/02/2026 », « Valable jusqu'au 30/11/2028 ». */
function sousTitre(d: PartageLocal): string {
  const parts = [nbFichiersTexte(d)];
  if (d.date_document) parts.push(`du ${formatDateFr(d.date_document)}`);
  if (d.expiration) parts.push(`valable jusqu'au ${formatDateFr(d.expiration)}`);
  return parts.join(" · ");
}

/** URL locale d'un Blob, libérée quand le Blob change ou que le composant disparaît. */
function useUrlBlob(blob: Blob | null): string | null {
  const url = useMemo(() => (blob ? URL.createObjectURL(blob) : null), [blob]);
  useEffect(() => () => {
    if (url) URL.revokeObjectURL(url);
  }, [url]);
  return url;
}

/** Miniature du premier fichier (image, ou 1re page d'un PDF) ; pictogramme de document pendant
 *  le chargement ou sans miniature. */
export function Vignette({ doc }: { doc: PartageLocal }) {
  const premier = fichiersTries(doc.fichiers)[0];
  const url = useUrlBlob(premier ? (doc.files[thumbOf(premier.path) ?? ""] ?? null) : null);
  return (
    <span aria-hidden="true" className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted">
      {url ? <img src={url} alt="" className="size-full object-cover" /> : <FileText className="size-6 text-muted-foreground" />}
    </span>
  );
}

/** Éléments de la visionneuse : TOUS les fichiers de l'album, dans l'ordre. */
function elementsAlbum(doc: PartageLocal, titre: string): ViewerItem[] {
  const fichiers = fichiersTries(doc.fichiers);
  return fichiers.map((f, i) => ({
    id: `${doc.id}:${f.id}`,
    name: `${titre} ${i + 1}.${f.path.endsWith(".pdf") ? "pdf" : "jpg"}`,
    title: titre, // la position est donnée par le compteur « 1 / 3 » de la visionneuse
    blob: doc.files[f.path] ?? null,
    deletable: false,
    load: async () => doc.files[f.path] ?? fetchBlob((await (await loadData()).signedUrlsDocumentsPartages([f.path]))[f.path] ?? null),
  }));
}

function Ligne({
  doc, titre, edition, ouverte, onOuverte, indice, onShow, onModifier, onSupprimer,
}: {
  doc: PartageLocal; titre: string; edition: boolean; ouverte: boolean; onOuverte: (o: boolean) => void; indice: boolean;
  onShow: () => void; onModifier: () => void; onSupprimer: () => void;
}) {
  const coarse = useMediaQuery("(pointer: coarse)");
  const actions: RowAction[] = edition
    ? [
        { key: "supprimer", label: "Supprimer", ariaLabel: `Supprimer : ${titre}`, icon: Trash2, tone: "danger" },
        { key: "modifier", label: "Modifier", ariaLabel: `Modifier : ${titre}`, icon: Pencil, tone: "neutre" },
      ]
    : [];
  const agir = (k: string) => (k === "modifier" ? onModifier() : onSupprimer());
  return (
    <SwipeRow actions={actions} onAction={agir} enabled={edition && coarse} isOpen={ouverte} onOpenChange={onOuverte} hint={indice}>
      {({ consumeDrag }) => (
        <div className="flex items-center gap-2 pr-2" data-partage-id={doc.id}>
          <button
            type="button"
            onClick={(e) => {
              if (consumeDrag()) return;
              if (ouverte) return onOuverte(false);
              rememberOpener(e.currentTarget);
              onShow();
            }}
            className="flex min-h-[72px] min-w-0 flex-1 items-center gap-3 rounded-xl py-2.5 pl-3 text-left outline-none focus-visible:ring-1 focus-visible:ring-[color:var(--focus-ring)]"
          >
            <Vignette doc={doc} />
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="block font-medium break-words">
                <span className="sr-only">Voir </span>
                {titre}
              </span>
              <span className="text-sm text-muted-foreground">{sousTitre(doc)}</span>
            </span>
          </button>
          {edition && <HoverActions actions={actions} onAction={agir} />}
        </div>
      )}
    </SwipeRow>
  );
}

function ListePartages({
  docs, label, edition, nomChauffeur, onShow, onModifier,
}: {
  docs: PartageLocal[]; label: string; edition: boolean; nomChauffeur: (id: IdLike) => string | null;
  onShow: (d: PartageLocal) => void; onModifier: (d: PartageLocal) => void;
}) {
  const [ouverte, setOuverte] = useState<string | null>(null);
  const supprimer = async (d: PartageLocal) => {
    const titre = titreDocPartage(d, nomChauffeur);
    if (!(await confirm({ title: `Supprimer : ${titre} ?`, description: "Le document et tous ses fichiers seront supprimés.", confirmLabel: "Supprimer", destructive: true }))) return;
    try {
      await (await loadData()).supprimerDocumentPartage(d.id);
      await partagesStore.load();
    } catch {
      notifyError("Suppression impossible. Vérifiez le réseau puis réessayez.");
    }
  };
  return (
    <ul className="flex flex-col gap-2" aria-label={label}>
      {trierDocsPartages(docs, nomChauffeur).map((d, i) => (
        <Ligne
          key={d.id}
          doc={d}
          titre={titreDocPartage(d, nomChauffeur)}
          edition={edition}
          ouverte={ouverte === d.id}
          onOuverte={(o) => setOuverte(o ? d.id : null)}
          indice={i === 0}
          onShow={() => onShow(d)}
          onModifier={() => onModifier(d)}
          onSupprimer={() => void supprimer(d)}
        />
      ))}
    </ul>
  );
}

/** Section repliable : en-tête de section commun, « Replier / Déplier » à droite (état annoncé). */
function Repliable({ titre, nombre, children, ouvertDefaut = true, niveau = "h2" }: { titre: string; nombre: number; children: React.ReactNode; ouvertDefaut?: boolean; niveau?: "h2" | "h3" }) {
  const [ouvert, setOuvert] = useState(ouvertDefaut);
  const id = useId();
  return (
    <section aria-labelledby={`${id}-t`} className="flex flex-col gap-2">
      <SectionHeader
        as={niveau}
        id={`${id}-t`}
        title={`${titre} (${nombre})`}
        action={
          <TextAction icon={ouvert ? ChevronUp : ChevronDown} className="-mr-3" aria-expanded={ouvert} aria-controls={id} aria-label={`${ouvert ? "Replier" : "Déplier"} : ${titre}`} onClick={() => setOuvert(!ouvert)}>
            {ouvert ? "Replier" : "Déplier"}
          </TextAction>
        }
      />
      <div id={id} hidden={!ouvert} className="flex flex-col gap-3">
        {children}
      </div>
    </section>
  );
}

/** Documents partagés que le chauffeur voit (sélection d'un partage) et leurs titres. */
export function usePartagesVisibles(clientCourant?: IdLike | null, chauffeurMoi?: IdLike | null) {
  const docs = usePartages();
  const chauffeurs = useChauffeursNoms();
  const clients = useClientsNoms();
  const { entreprise, dossiers } = partagesAffiches(docs, clients.nom, clientCourant, chauffeurMoi);
  return {
    groupes: [
      ...(entreprise.length ? [{ titre: "Entreprise", docs: trierDocsPartages(entreprise, chauffeurs.nom) }] : []),
      ...dossiers.map((g) => ({ titre: g.nom, docs: trierDocsPartages(g.docs, chauffeurs.nom) })),
    ],
    titre: (d: PartageLocal) => titreDocPartage(d, chauffeurs.nom),
  };
}

/** Ouvre la visionneuse et l'éditeur ; partagé par les sections et la fiche client. */
function usePartagesUi(edition: boolean, nomChauffeur: (id: IdLike) => string | null) {
  const [montre, setMontre] = useState<PartageLocal | null>(null);
  const [dernier, setDernier] = useState<PartageLocal | null>(null);
  if (montre && montre !== dernier) setDernier(montre);
  const affiche = montre ?? dernier;
  const [editeur, setEditeur] = useState<{ doc: PartageLocal | null; portee: DocPartagePortee; clientId: IdLike | null; choixPortee?: boolean } | null>(null);
  const titre = affiche ? titreDocPartage(affiche, nomChauffeur) : "Document";
  const visionneuse = (
    <LazyViewer
      open={montre !== null}
      items={affiche ? elementsAlbum(affiche, titre) : []}
      startId={affiche ? `${affiche.id}:${fichiersTries(affiche.fichiers)[0]?.id ?? ""}` : null}
      title={titre}
      noun="document"
      zipName={titre}
      onClose={() => setMontre(null)}
    />
  );
  const editeurUi = edition && editeur ? <EditeurPartage {...editeur} onFermer={() => setEditeur(null)} /> : null;
  return { setMontre, setEditeur, visionneuse, editeurUi };
}

/**
 * Sections « Entreprise » et « Clients » (chauffeur : lecture ; bureau : édition).
 * `edition` vient de l'appelant (rôle bureau) ; la base refuse de toute façon toute écriture
 * d'un chauffeur (RLS 0052).
 */
/**
 * `niveau` : h3 quand la liste est elle-même dans une section de page (Entreprise > Documents).
 * `recherche` : recherche de la section (titre, type, client, chauffeur), par morceaux.
 */
export function DocumentsPartagesSections({
  edition, niveau = "h2", recherche = "", clientCourant, chauffeurMoi,
}: {
  edition: boolean; niveau?: "h2" | "h3"; recherche?: string;
  /** Chauffeur (Manu 10/12/2026) : client du bon en cours ; null = pas de bon en cours ou bon
   *  sans client (partie Clients absente). Absent (bureau) : tous les dossiers. */
  clientCourant?: IdLike | null;
  /** Vue chauffeur : fiche liée au compte (seule SA attestation). Absent (bureau) : tout. */
  chauffeurMoi?: IdLike | null;
}) {
  const docs = usePartages();
  const charges = usePartagesCharges();
  const chauffeurs = useChauffeursNoms();
  const clients = useClientsNoms();
  const ui = usePartagesUi(edition, chauffeurs.nom);
  useEffect(() => void partagesStore.load({ originaux: !edition }), [edition]);

  const trouves = recherche.trim()
    ? docs.filter((d) => correspond([titreDocPartage(d, chauffeurs.nom), TYPES_PARTAGES[d.type], d.libelle ?? "", clients.nom(clientDuDoc(d) ?? "") ?? ""].join(" "), recherche))
    : docs;
  const { entreprise, dossiers, avecClients } = partagesAffiches(trouves, clients.nom, clientCourant, chauffeurMoi);
  if (!edition && charges && docs.length === 0) return null;

  return (
    <div className="flex flex-col gap-4">
      <Repliable niveau={niveau} titre="Entreprise" nombre={entreprise.length}>
        {edition && (
          <AddTextButton className="-ml-3 self-start" onClick={() => ui.setEditeur({ doc: null, portee: "entreprise", clientId: null })}>
            Ajouter un document d'entreprise
          </AddTextButton>
        )}
        {entreprise.length === 0 ? (
          <p className="text-sm text-muted-foreground">{charges ? "Aucun document d'entreprise." : "Chargement…"}</p>
        ) : (
          <ListePartages docs={entreprise} label="Documents de l'entreprise" edition={edition} nomChauffeur={chauffeurs.nom} onShow={ui.setMontre} onModifier={(d) => ui.setEditeur({ doc: d, portee: d.portee, clientId: clientDuDoc(d) })} />
        )}
      </Repliable>
      {avecClients && (
      <Repliable niveau={niveau} titre="Clients" nombre={dossiers.reduce((n, g) => n + g.docs.length, 0)}>
        {edition && (
          <AddTextButton className="-ml-3 self-start" onClick={() => ui.setEditeur({ doc: null, portee: "client", clientId: null })}>
            Ajouter un document client
          </AddTextButton>
        )}
        {dossiers.length === 0 ? (
          <p className="text-sm text-muted-foreground">{charges ? "Aucun document client." : "Chargement…"}</p>
        ) : (
          dossiers.map((g) => (
            <section key={String(g.clientId)} aria-label={g.nom} className="flex flex-col gap-2">
              {niveau === "h3" ? <h4 className={TYPO.titreCarte}>{g.nom}</h4> : <h3 className={TYPO.titreCarte}>{g.nom}</h3>}
              <ListePartages docs={g.docs} label={`Documents de ${g.nom}`} edition={edition} nomChauffeur={chauffeurs.nom} onShow={ui.setMontre} onModifier={(d) => ui.setEditeur({ doc: d, portee: d.portee, clientId: clientDuDoc(d) })} />
            </section>
          ))
        )}
      </Repliable>
      )}
      {ui.visionneuse}
      {ui.editeurUi}
    </div>
  );
}

/**
 * Entreprise > Documents (bureau, Manu 10/12/2026, proposition A) : carte « Documents », UN seul
 * « Ajouter un document » dans l'en-tête (la fiche demande entreprise ou client), recherche, puis
 * sous-sections Entreprise et un dossier par client (repliés par défaut, sauf Entreprise).
 */
export function DocumentsBureauSection({ page }: { page: string }) {
  const docs = usePartages();
  const charges = usePartagesCharges();
  const chauffeurs = useChauffeursNoms();
  const clients = useClientsNoms();
  const ui = usePartagesUi(true, chauffeurs.nom);
  const [recherche, setRecherche] = useState("");
  useEffect(() => void partagesStore.load({ originaux: false }), []);
  const trouves = recherche.trim()
    ? docs.filter((d) => correspond([titreDocPartage(d, chauffeurs.nom), TYPES_PARTAGES[d.type], d.libelle ?? "", clients.nom(clientDuDoc(d) ?? "") ?? ""].join(" "), recherche))
    : docs;
  const { entreprise, dossiers } = partagesAffiches(trouves, clients.nom);
  const modifier = (d: PartageLocal) => ui.setEditeur({ doc: d, portee: d.portee, clientId: clientDuDoc(d) });
  return (
    <PageSection
      page={page}
      id="documents"
      titre="Documents"
      nombre={docs.length}
      recherche={{ valeur: recherche, onChange: setRecherche }}
      action={<AjouterButton onClick={() => ui.setEditeur({ doc: null, portee: "entreprise", clientId: null, choixPortee: true })}>Ajouter un document</AjouterButton>}
    >
      <div className="flex flex-col">
        <SousSection cle={`${page}/documents/entreprise`} titre="Entreprise" nombre={entreprise.length}>
          {entreprise.length === 0 ? (
            <p className="text-sm text-muted-foreground">{charges ? "Aucun document d'entreprise." : "Chargement…"}</p>
          ) : (
            <ListePartages docs={entreprise} label="Documents de l'entreprise" edition nomChauffeur={chauffeurs.nom} onShow={ui.setMontre} onModifier={modifier} />
          )}
        </SousSection>
        {dossiers.map((g) => (
          <SousSection key={String(g.clientId)} cle={`${page}/documents/client-${String(g.clientId)}`} titre={g.nom} nombre={g.docs.length} replieeParDefaut={!recherche.trim()}>
            <ListePartages docs={g.docs} label={`Documents de ${g.nom}`} edition nomChauffeur={chauffeurs.nom} onShow={ui.setMontre} onModifier={modifier} />
          </SousSection>
        ))}
      </div>
      {ui.visionneuse}
      {ui.editeurUi}
    </PageSection>
  );
}

/** Fiche client (bureau) : le dossier de CE client, mêmes lignes que l'entrée Documents. */
export function DocumentsDuClient({ clientId, nomClient }: { clientId: IdLike; nomClient: string }) {
  const docs = usePartages();
  const charges = usePartagesCharges();
  const chauffeurs = useChauffeursNoms();
  const ui = usePartagesUi(true, chauffeurs.nom);
  useEffect(() => void partagesStore.load({ originaux: false }), []);
  const liste = docsDuClient(docs, clientId);
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <SectionHeader as="h3" id={id} title="Documents du client" />
      <AjouterButton className="self-start" onClick={() => ui.setEditeur({ doc: null, portee: "client", clientId })}>
        Ajouter un document
      </AjouterButton>
      {liste.length === 0 ? (
        <p className="text-sm text-muted-foreground">{charges ? "Aucun document." : "Chargement…"}</p>
      ) : (
        <ListePartages docs={liste} label={`Documents de ${nomClient}`} edition nomChauffeur={chauffeurs.nom} onShow={ui.setMontre} onModifier={(d) => ui.setEditeur({ doc: d, portee: d.portee, clientId: clientDuDoc(d) })} />
      )}
      {ui.visionneuse}
      {ui.editeurUi}
    </section>
  );
}

/* --------------------------------------------------------------- Éditeur (bureau) */

type FichierBrouillon = DocumentPartageFichier & { nouveau?: Record<string, Blob>; apercu?: Blob | null; original?: Blob | null };

/** Image -> JPEG (2000 px au plus) + miniature 320 px ; PDF tel quel + vignette 1re page. */
async function preparer(file: File): Promise<{ ext: "jpg" | "pdf"; blob: Blob; thumb: Blob | null } | null> {
  if (file.size > MAX_OCTETS) {
    notifyError(`${file.name} : fichier trop volumineux (10 Mo maximum).`);
    return null;
  }
  if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) {
    const blob = new Blob([await file.arrayBuffer()], { type: "application/pdf" });
    return { ext: "pdf", blob, thumb: await vignettePdf(blob).catch(() => null) };
  }
  try {
    const bmp = await createImageBitmap(file);
    const versJpeg = async (max: number, q: number) => {
      const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
      const c = document.createElement("canvas");
      c.width = Math.round(bmp.width * k);
      c.height = Math.round(bmp.height * k);
      c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
      return new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("image"))), "image/jpeg", q));
    };
    return { ext: "jpg", blob: await versJpeg(2000, 0.85), thumb: await versJpeg(320, 0.7) };
  } catch {
    notifyError(`${file.name} : image illisible.`);
    return null;
  }
}

function EditeurPartage({ doc, portee, clientId, choixPortee = false, onFermer }: { doc: PartageLocal | null; portee: DocPartagePortee; clientId: IdLike | null; choixPortee?: boolean; onFermer: () => void }) {
  const chauffeurs = useChauffeursNoms();
  const clients = useClientsNoms();
  const [docId] = useState(() => doc?.id ?? crypto.randomUUID());
  const [d, setD] = useState<DocumentPartage>(() =>
    doc
      ? { id: doc.id, portee: doc.portee, client_id: doc.client_id, chauffeur_id: doc.chauffeur_id, type: doc.type, libelle: doc.libelle, date_document: doc.date_document, expiration: doc.expiration }
      : { id: docId, portee, client_id: clientId != null ? Number(clientId) : null, chauffeur_id: null, type: TYPES_PAR_PORTEE[portee][0]!, libelle: null, date_document: null, expiration: null },
  );
  const [fichiers, setFichiers] = useState<FichierBrouillon[]>(() => fichiersTries(doc?.fichiers).map((f) => ({ ...f, apercu: doc?.files[thumbOf(f.path) ?? ""] ?? null })));
  const [occupe, setOccupe] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const change = (p: Partial<DocumentPartage>) => setD((x) => ({ ...x, ...p }));
  // Essai du nouveau scanner (Réglages, rôle bureau) : chaque image passe par le cadrage Scanic,
  // puis par la préparation actuelle (JPEG 2 000 px, miniature) ; caméra dans la page.
  const [cadrage, setCadrage] = useState<{ file: File; fin: (f: File | null) => void } | null>(null);
  const [camera, setCamera] = useState(false);
  const cadrer = (file: File) => new Promise<File | null>((fin) => setCadrage({ file, fin }));
  const erreur = erreurDocPartage(d, fichiers.length);

  const ajouter = async (liste: FileList | File[] | null) => {
    const files = Array.from(liste ?? []);
    if (fichiers.length + files.length > MAX_FICHIERS) notifyError(`${MAX_FICHIERS} fichiers au maximum par document.`);
    const ajoutes: FichierBrouillon[] = [];
    for (const brut of files.slice(0, Math.max(0, MAX_FICHIERS - fichiers.length))) {
      const image = !(brut.type === "application/pdf" || /\.pdf$/i.test(brut.name));
      // Photo d'origine (avant cadrage) préparée pendant le cadrage ; PDF : aucune.
      const original = image ? preparerOriginal(brut) : null;
      const f = image ? await cadrer(brut) : brut;
      if (!f) continue;
      const r = await preparer(f);
      if (!r) continue;
      const id = crypto.randomUUID();
      const path = cheminFichier(docId, id, r.ext);
      const nouveau: Record<string, Blob> = { [path]: r.blob };
      // Vignette (image réduite, ou 1re page d'un PDF) : enregistrée à côté, comme une photo.
      if (r.thumb) nouveau[thumbOf(path)!] = r.thumb;
      ajoutes.push({ id, document_id: docId, ordre: 0, path, nouveau, apercu: r.thumb, original: original && r.ext === "jpg" ? await originalAuPlusTard(original) : null });
    }
    setFichiers((l) => [...l, ...ajoutes].map((f, k) => ({ ...f, ordre: k })));
  };

  const enregistrer = async () => {
    if (erreur) return notifyError(erreur);
    setOccupe(true);
    try {
      const initiaux = new Set((doc?.fichiers ?? []).map((f) => f.id));
      const gardes = new Set(fichiers.map((f) => f.id));
      await (await loadData()).enregistrerDocumentPartage({
        doc: { ...d, libelle: d.libelle?.trim() || null, chauffeur_id: d.type === "attestation_louageur" ? d.chauffeur_id : null, client_id: d.portee === "client" ? d.client_id : null },
        nouveaux: fichiers.filter((f) => f.nouveau).map((f) => ({ fichier: { id: f.id, document_id: docId, ordre: f.ordre, path: f.path }, blobs: f.nouveau! })),
        ordre: fichiers.filter((f) => !f.nouveau).map((f) => ({ id: f.id, ordre: f.ordre })),
        retires: [...initiaux].filter((id) => !gardes.has(id)),
      });
      // Photos d'origine (0055) : après l'album, sans les attendre ; un échec reste sans effet.
      const originaux = Object.fromEntries(fichiers.filter((f) => f.nouveau && f.original).map((f) => [f.path, f.original!]));
      if (Object.keys(originaux).length)
        void loadData().then((data) => Promise.all(Object.entries(originaux).map(([p, b]) => envoyerOriginal(data.deposerOriginal, p, b)))).catch(() => {});
      await partagesStore.load();
      notifySuccess("Document enregistré.");
      onFermer();
    } catch {
      notifyError("Enregistrement impossible. Vérifiez le réseau puis réessayez.");
    } finally {
      setOccupe(false);
    }
  };

  const titre = doc ? `Modifier : ${titreDocPartage(d, chauffeurs.nom)}` : choixPortee ? "Ajouter un document" : d.portee === "client" ? "Nouveau document client" : "Nouveau document d'entreprise";
  return (
    <Sheet
      open
      onOpenChange={(o) => !o && onFermer()}
      title={titre}
      footer={
        <BrandButton className="w-full" disabled={occupe} aria-busy={occupe || undefined} onClick={() => void enregistrer()}>
          {occupe ? "Enregistrement…" : "Enregistrer"}
        </BrandButton>
      }
    >
      <div className="flex flex-col gap-4 pb-2">
        {choixPortee && !doc && (
          <FormField label="Document">
            {(p) => (
              <select
                {...p}
                className={nativeControlClass}
                value={d.portee}
                onChange={(e) => {
                  const pt = e.target.value as DocPartagePortee;
                  change({ portee: pt, type: TYPES_PAR_PORTEE[pt][0]!, client_id: null, chauffeur_id: null });
                }}
              >
                <option value="entreprise">De l'entreprise</option>
                <option value="client">D'un client</option>
              </select>
            )}
          </FormField>
        )}
        {d.portee === "client" && (
          <FormField label="Client" missing={d.client_id == null}>
            {(p) => (
              <select {...p} className={nativeControlClass} value={d.client_id != null ? String(d.client_id) : ""} onChange={(e) => change({ client_id: e.target.value ? Number(e.target.value) : null })}>
                <option value="">Choisir…</option>
                {clients.liste.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.raison_sociale}
                  </option>
                ))}
              </select>
            )}
          </FormField>
        )}
        <FormField label="Type de document">
          {(p) => (
            <select {...p} className={nativeControlClass} value={d.type} onChange={(e) => change({ type: e.target.value as DocPartageType })}>
              {TYPES_PAR_PORTEE[d.portee].map((t) => (
                <option key={t} value={t}>
                  {TYPES_PARTAGES[t]}
                </option>
              ))}
            </select>
          )}
        </FormField>
        {d.type === "attestation_louageur" && (
          <FormField label="Chauffeur" missing={d.chauffeur_id == null}>
            {(p) => (
              <select {...p} className={nativeControlClass} value={d.chauffeur_id != null ? String(d.chauffeur_id) : ""} onChange={(e) => change({ chauffeur_id: e.target.value ? Number(e.target.value) : null })}>
                <option value="">Choisir…</option>
                {chauffeurs.liste.filter((c) => !c.date_sortie).map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.nom}
                  </option>
                ))}
              </select>
            )}
          </FormField>
        )}
        <FormField label={d.type === "autre" ? "Nom du document" : "Nom (facultatif)"} missing={d.type === "autre" && !d.libelle?.trim()}>
          {(p) => <input {...p} maxLength={80} className={nativeControlClass} value={d.libelle ?? ""} placeholder={TYPES_PARTAGES[d.type]} onChange={(e) => change({ libelle: e.target.value || null })} />}
        </FormField>
        <div className="grid grid-cols-2 gap-3 max-[420px]:grid-cols-1">
          <FormField label="Date du document">
            {(p) => <input {...p} type="date" className={nativeControlClass} value={d.date_document ?? ""} onChange={(e) => change({ date_document: e.target.value || null })} />}
          </FormField>
          <FormField label="Valable jusqu'au">
            {(p) => <input {...p} type="date" className={nativeControlClass} value={d.expiration ?? ""} onChange={(e) => change({ expiration: e.target.value || null })} />}
          </FormField>
        </div>

        <section aria-label="Fichiers" className="flex flex-col gap-2">
          <h3 className={TYPO.titreCarte}>Fichiers ({fichiers.length})</h3>
          <p className="text-sm text-muted-foreground">Feuilletés dans cet ordre dans la visionneuse, comme un recto et un verso.</p>
          <ol className="flex flex-col gap-1" aria-label="Ordre des fichiers">
            {fichiers.map((f, i) => (
              <FichierLigne key={f.id} f={f} n={i + 1} total={fichiers.length}
                onMonter={() => setFichiers((l) => deplacer(l, i, -1))}
                onDescendre={() => setFichiers((l) => deplacer(l, i, 1))}
                onRetirer={() => setFichiers((l) => l.filter((x) => x.id !== f.id).map((x, k) => ({ ...x, ordre: k })))} />
            ))}
          </ol>
          {/* Scanner (parcours normal pour tous depuis le 10/12/2026) : l'écran de prise de vue
              (photo, lampe, Photothèque, Fichiers), jamais directement le sélecteur d'iOS. */}
          <TextAction
            icon={ImagePlus}
            className="-ml-3 self-start"
            disabled={fichiers.length >= MAX_FICHIERS}
            onClick={() => setCamera(true)}
          >
            Ajouter des fichiers
          </TextAction>
          <input ref={input} type="file" accept="image/*,application/pdf" multiple hidden data-testid="partage-input" onChange={(e) => void ajouter(e.currentTarget.files)} />
          {camera && (
            <Suspense fallback={null}>
              <CameraEssai
                onPhoto={(f) => {
                  setCamera(false);
                  void ajouter([f]);
                }}
                onFichier={(sorte) => {
                  setCamera(false);
                  choisir(input.current, sorte);
                }}
                onFermer={() => setCamera(false)}
              />
            </Suspense>
          )}
          {cadrage && (
            <Suspense fallback={null}>
              <CadrageEssai
                file={cadrage.file}
                format="a4"
                onDone={(img) => {
                  const { fin, file } = cadrage;
                  setCadrage(null);
                  if (!img) return fin(null);
                  void versFichier(img, file.name.replace(/\.[^.]+$/, "") + ".jpg").then(fin, () => fin(null));
                }}
              />
            </Suspense>
          )}
        </section>
        {erreur && <p role="status" className="text-sm text-muted-foreground">{erreur}</p>}
      </div>
    </Sheet>
  );
}

function FichierLigne({ f, n, total, onMonter, onDescendre, onRetirer }: { f: FichierBrouillon; n: number; total: number; onMonter: () => void; onDescendre: () => void; onRetirer: () => void }) {
  const url = useUrlBlob(f.apercu ?? null);
  const pdf = f.path.endsWith(".pdf");
  return (
    <li className="flex items-center gap-2 rounded-xl border px-2 py-1">
      <span aria-hidden="true" className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted">
        {url ? <img src={url} alt="" className="size-full object-cover" /> : <FileText className="size-6 text-muted-foreground" />}
      </span>
      <span className={cn("min-w-0 flex-1 text-sm")}>
        Fichier {n} {pdf ? "(PDF)" : "(image)"}
        {f.nouveau && <span className="block text-muted-foreground">À enregistrer</span>}
      </span>
      <IconAction icon={ChevronUp} label={`Monter le fichier ${n}`} disabled={n === 1} onClick={onMonter} />
      <IconAction icon={ChevronDown} label={`Descendre le fichier ${n}`} disabled={n === total} onClick={onDescendre} />
      <IconAction icon={Trash2} label={`Retirer le fichier ${n}`} tone="danger" onClick={onRetirer} />
    </li>
  );
}
