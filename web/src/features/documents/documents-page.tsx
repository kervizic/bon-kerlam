import { Etiquette } from "@/components/app/etiquette";
import { SecondaryButton } from "@/components/app/secondary-button";
/**
 * Onglet « Documents » du chauffeur (port de front/ my-documents.js, refonte
 * Manu + skill impeccable du 08/12/2026, « usine à gaz » et texte écrasé) :
 * - LISTE : vignette(s) + type court + échéance bien visible (orange < 60 j,
 *   rouge dépassée, avec pastille). Toucher la ligne = visionneuse (recto puis
 *   verso). Glisser vers la gauche = « Modifier » puis « Supprimer » (rouge) ;
 *   ordinateur : les deux icônes au survol. Ni « Montrer », ni « ⋮ ».
 * - ÉCRAN D'UN DOCUMENT, dans la page (`#/mes-documents?doc=<id>` ou
 *   `?doc=nouveau`, retour arrière du téléphone compris), plus de tiroir :
 *   type choisi à la création puis fixe ; UN bouton par face (« Ajouter le
 *   recto » puis « Remplacer ») qui ouvre le sélecteur du téléphone (photo,
 *   photothèque ou fichier) ; vignette touchable = visionneuse ; « Retirer le
 *   verso » libellé ; échéance avec l'aide du type ; enregistrement
 *   automatique, état d'envoi lisible ; suppression confirmée.
 * Données : cache hors ligne + file d'envoi (docs-store), inchangés.
 */
import { vignettePdf } from "./pdf-vignette";
import { rememberOpener } from "@/features/viewer/viewer-types";
import { SectionHeader } from "@/components/app/section-header";
import { BackAction } from "@/components/app/back-action";
import { TextAction } from "@/components/app/text-action";
import { IconAction } from "@/components/app/icon-action";
import { InfoPopover } from "@/components/app/info-popover";
import { useViewMode } from "@/app/view-mode";
import { ArrowLeftRight, Clock, FileText, Pencil, Share2, Trash2 } from "lucide-react";
import { createContext, Suspense, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router";
import { AddTextButton } from "@/components/app/add-text-button";
import { confirm } from "@/components/app/confirm";
import { FormField, nativeControlClass } from "@/components/app/form-field";
import { EmptyState, LoadingState } from "@/components/app/page-state";
import { HoverActions, SwipeRow, type RowAction } from "@/components/app/swipe-row";
import {
  DOC_TYPES,
  EXPIRY_HINTS,
  TYPE_HINTS,
  docShortTitle,
  docTitle,
  expiryStatus,
  filePath,
  isPdfPath,
  sortDocs,
  thumbOf,
  type DocRow,
} from "@/lib/logic/doc-store";
import { formatDateFr } from "@/lib/format";
import { blobToDataUrl } from "@/lib/logic/photo-watermark";
import { notifyError } from "@/lib/notify";
import { TYPO } from "@/lib/typo";
import { useMediaQuery } from "@/lib/use-media-query";
import { cn } from "@/lib/utils";
import { useProfile } from "@/app/session";
import { onLogout } from "@/app/session";
import { useChauffeurQuery } from "@/lib/api/queries";
import { docsStore, useDocs, useDocsCharges, type Doc } from "./docs-store";
import { PartageDialog } from "./partage-dialog";
import { DocumentsPartagesSections, usePartagesVisibles } from "./documents-partages";
import { publierMaFiche, useClientBonCourant, useMaFiche } from "@/lib/offline/bon-courant";
import type { IdLike } from "@/lib/api/types";
import { PartagesJournal } from "./partages-journal";
import { exportScan } from "./scanner";
import { CadrageEssai, CameraEssai, choisir } from "./scanner-essai";
import { enhance } from "@/lib/logic/doc-scanner";
import { formatDuType } from "@/lib/logic/format-document";
import { originalAuPlusTard, prendreOriginaux } from "@/lib/logic/originaux";
import { preparerOriginal } from "./original";
import { LazyViewer } from "@/features/viewer/viewer-lazy";
import { docViewerItems } from "@/features/viewer/sources";

export const MAX_PDF_BYTES = 10 * 1024 * 1024;
/** Sélecteur du téléphone : iOS propose « Photothèque », « Prendre une photo » et « Choisir le fichier ». */
export const DOC_FILE_ACCEPT = "image/*,application/pdf";

onLogout(() => docsStore.purge());

type DocLike = DocRow & { files: Record<string, Blob> };

function useBlobUrl(blob: Blob | null | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) return;
    let alive = true;
    void blobToDataUrl(blob).then((u) => alive && setUrl(u));
    return () => {
      alive = false;
    };
  }, [blob]);
  return blob ? url : null;
}

/** Vignette d'une face, format carte (64 × 44). */
/**
 * Chargeur de fichiers distants (bureau : URL signées courtes) pour les vignettes et la
 * visionneuse ; absent côté chauffeur (fichiers en cache local, hors ligne).
 */
export const DocFichiers = createContext<((path: string) => Promise<Blob | null>) | null>(null);

function useFichierDistant(path: string | null, local: Blob | null | undefined, originalSiAbsent = true): Blob | null {
  const charger = useContext(DocFichiers);
  const [distant, setDistant] = useState<{ path: string; blob: Blob | null } | null>(null);
  useEffect(() => {
    if (!charger || !path || local) return;
    let vivant = true;
    // Vignette (.thumb.jpg) si elle existe, sinon l'original.
    void (async () => {
      const t = thumbOf(path);
      const b = (t ? await charger(t) : null) ?? (originalSiAbsent ? await charger(path) : null);
      if (vivant) setDistant({ path, blob: b });
    })();
    return () => {
      vivant = false;
    };
  }, [charger, path, local, originalSiAbsent]);
  return local ?? (distant?.path === path ? distant.blob : null);
}

function Thumb({ doc, side, className }: { doc: DocLike; side: "recto" | "verso"; className?: string }) {
  const p = doc[`${side}_path`] ?? null;
  const pdf = isPdfPath(p);
  // PDF : sa vignette (1re page) si elle existe, jamais l'original ; image : vignette ou original.
  const local = p ? (doc.files[thumbOf(p) ?? ""] ?? (pdf ? null : doc.files[p])) : null;
  const src = useBlobUrl(useFichierDistant(p, local, !pdf));
  const box = cn("h-11 w-16 shrink-0 rounded-md border bg-muted", className);
  if (pdf && !src)
    return (
      <span className={cn(box, "flex items-center justify-center text-muted-foreground")}>
        <FileText className="size-5" aria-hidden="true" />
        <span className="sr-only">PDF</span>
      </span>
    );
  return src ? <img alt="" src={src} className={cn(box, "object-cover")} /> : <span className={cn(box, "flex items-center justify-center text-muted-foreground")}><FileText className="size-5" aria-hidden="true" /></span>;
}

/** Recto devant, verso décalé derrière : une seule place, les deux faces se devinent. */
export function ThumbStack({ doc }: { doc: DocLike }) {
  return (
    <span className="relative h-12 w-[72px] shrink-0" aria-hidden="true">
      {doc.verso_path && <Thumb doc={doc} side="verso" className="absolute top-0 right-0 opacity-90" />}
      <Thumb doc={doc} side="recto" className={cn("absolute bottom-0 left-0 shadow-sm", !doc.verso_path && "top-0.5")} />
    </span>
  );
}

/** Échéance : « Valable jusqu'au … » ; orange + pastille si < 60 j ; rouge si dépassée. */
export function Expiry({ doc }: { doc: DocRow }) {
  if (!doc.expiration) return <Etiquette>Sans date de fin</Etiquette>;
  const st = expiryStatus(doc.expiration);
  const date = formatDateFr(doc.expiration);
  // Étiquette d'état unique (09/12/2026) : gris si valable, orange + point si < 60 j, rouge + point si dépassée.
  return (
    <span data-status={st ?? ""}>
      <Etiquette ton={st === "expired" ? "alerte" : st === "soon" ? "attention" : "neutre"}>
        {st === "expired" ? `Expiré depuis le ${date}` : `Valable jusqu'au ${date}`}
        {st === "soon" && <span className="sr-only"> (expire bientôt)</span>}
      </Etiquette>
    </span>
  );
}

/** Ligne de la liste (aussi en lecture seule sur l'écran de connexion hors ligne). */
export function DocLine({
  doc,
  onShow,
  actions = [],
  onAction,
  swipe,
}: {
  doc: Doc;
  onShow: () => void;
  actions?: RowAction[];
  onAction?: (key: string) => void;
  swipe?: { enabled: boolean; isOpen: boolean; onOpenChange: (o: boolean) => void; hint?: boolean };
}) {
  const titre = docShortTitle(doc);
  return (
    <SwipeRow
      actions={actions}
      onAction={(k) => onAction?.(k)}
      enabled={!!swipe?.enabled && actions.length > 0}
      isOpen={!!swipe?.isOpen}
      onOpenChange={(o) => swipe?.onOpenChange(o)}
      hint={swipe?.hint}
      className={cn(doc.pending && "border-dashed")}
    >
      {({ consumeDrag }) => (
        <div className="flex items-center gap-2 pr-2" data-doc-id={doc.id}>
          <button
            type="button"
            onClick={(e) => {
              if (consumeDrag()) return;
              if (swipe?.isOpen) return swipe.onOpenChange(false);
              // Le focus revient sur cette ligne à la fermeture, même dans une fenêtre (bureau).
              rememberOpener(e.currentTarget);
              onShow();
            }}
            className="flex min-h-[72px] min-w-0 flex-1 items-center gap-3 rounded-xl py-2.5 pl-3 text-left outline-none focus-visible:ring-1 focus-visible:ring-[color:var(--focus-ring)]"
          >
            <ThumbStack doc={doc} />
            <span className="flex min-w-0 flex-col gap-0.5">
              {/* Nom accessible = « Voir » + texte visible (WCAG 2.5.3). */}
              {/* Nom long sur sa propre ligne, jamais tronqué ; échéance et état dessous (Manu 09/12/2026). */}
              <span className="block font-medium break-words">
                <span className="sr-only">Voir </span>
                {titre}
              </span>
              <span className="text-sm">
                <Expiry doc={doc} />
              </span>
              {doc.pending && (
                <span className="inline-flex items-center gap-1 text-sm text-muted-foreground">
                  <Clock className="size-3.5" aria-hidden="true" />
                  Envoi en attente du réseau
                </span>
              )}
            </span>
          </button>
          {actions.length > 0 && onAction && <HoverActions actions={actions} onAction={onAction} />}
        </div>
      )}
    </SwipeRow>
  );
}

export function DocumentsPage() {
  const profile = useProfile();
  const chauffeur = useChauffeurQuery(profile?.email);
  const docs = sortDocs(useDocs());
  const charges = useDocsCharges();
  const [params, setParams] = useSearchParams();
  const editId = params.get("doc");
  const [showing, setShowing] = useState<{ doc: DocLike; side: "recto" | "verso" } | null>(null);
  const [partage, setPartage] = useState(false);
  // Titre visible retiré côté chauffeur seulement ; bureau (accès par « Plus ») : gardé.
  const { mode } = useViewMode();
  const edition = mode === "bureau" && !!profile?.roles.includes("bureau");
  const clientCourant = useClientBonCourant(profile?.email);
  // Partage (Manu 10/12/2026 : « tous les docs ») : aussi les documents d'entreprise et de
  // clients que l'écran montre (jamais un document non affiché).
  // Vue chauffeur (Manu 10/12/2026) : seulement SA attestation, même avec le rôle bureau.
  const maFiche = useMaFiche(profile?.email);
  useEffect(() => {
    if (chauffeur.isSuccess) publierMaFiche(profile?.email, (chauffeur.data?.id as IdLike | undefined) ?? null);
  }, [chauffeur.isSuccess, chauffeur.data?.id, profile?.email]);
  const visibles = usePartagesVisibles(edition ? undefined : clientCourant, edition ? undefined : maFiche);
  // Identifiant du propriétaire : profil (id) en ligne ; en démo, la fiche chauffeur.
  const userId = profile?.id ?? chauffeur.data?.id ?? null;

  useEffect(() => {
    docsStore.setContext(profile?.email ?? null, userId);
    void docsStore.load();
  }, [profile?.email, userId]);

  const open = (id: string | null) => {
    window.scrollTo({ top: 0 });
    // Entrée d'historique : le retour du téléphone revient à la liste.
    setParams(id ? { doc: id } : {}, { replace: false });
  };

  const remove = async (doc: Doc) => {
    if (!(await confirm({ title: `Supprimer : ${docShortTitle(doc)} ?`, description: "Le document et ses fichiers seront supprimés.", confirmLabel: "Supprimer", destructive: true }))) return;
    await docsStore.remove(doc.id!);
  };

  const viewer = <DocViewer doc={showing?.doc ?? null} side={showing?.side} onClose={() => setShowing(null)} />;

  if (editId) {
    const doc = editId === "nouveau" ? null : (docs.find((d) => d.id === editId) ?? null);
    if (editId !== "nouveau" && !doc)
      return (
        <div className="mx-auto flex max-w-2xl flex-col gap-4">
          <BackToList onBack={() => open(null)} />
          <EmptyState icon={FileText} title="Document introuvable." description="Il a peut-être été supprimé." />
        </div>
      );
    return (
      <>
        <DocEditor key={editId} doc={doc} adaptateur={adaptateurChauffeur(userId)} onDone={() => open(null)} onShow={(d, side) => setShowing({ doc: d, side })} />
        {viewer}
      </>
    );
  }


  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      {/* Manu 08/12/2026 : plus de titre ni de sous-titre visibles (l'onglet actif dit
          « Documents ») ; « Ajouter un document » en tête, puis la liste. */}
      <h1 id="page-title" className={mode === "chauffeur" ? "sr-only" : TYPO.titrePage}>
        Documents
      </h1>
      <DocumentsBarre onAjouter={() => open("nouveau")} onPartager={docs.length > 0 || visibles.groupes.length > 0 ? () => setPartage(true) : undefined} partageLabel="Partager mes documents" />
      {docs.length === 0 && !charges ? (
        // Première ouverture, cache vide : squelettes jusqu'à la réponse (jamais un faux « Aucun document »).
        <LoadingState rows={3} />
      ) : docs.length === 0 ? (
        <EmptyState icon={FileText} title="Aucun document." description="Ajoutez votre permis, votre carte conducteur… Ils restent consultables hors ligne." />
      ) : (
        <DocumentsListe docs={docs} onShow={(d) => setShowing({ doc: d, side: d.recto_path ? "recto" : "verso" })} onModifier={(d) => open(d.id!)} onSupprimer={(d) => void remove(d)} />
      )}
      {/* 0052 : documents d'entreprise et de clients, sous les documents personnels.
          Vue chauffeur : lecture, Clients = dossier du client du bon en cours seulement
          (Manu 10/12/2026) ; vue bureau : tout, avec ajout, modification, suppression. */}
      <DocumentsPartagesSections edition={edition} clientCourant={edition ? undefined : clientCourant} chauffeurMoi={edition ? undefined : maFiche} />
      {/* Manu 10/12/2026 : « Passe la section partage a la fin et repliee stp. » */}
      <PartagesJournal repliable />
      {partage && <PartageDialog open onClose={() => setPartage(false)} docs={docs} partages={visibles} />}
      {viewer}
    </div>
  );
}

/**
 * Barre de la liste des documents (chauffeur ET bureau, Manu 09/12/2026) : « + Ajouter un
 * document », icône de partage juste à droite (choix du skill impeccable), ⓘ du geste à droite.
 */
export function DocumentsBarre({ onAjouter, onPartager, partageLabel }: { onAjouter: () => void; onPartager?: () => void; partageLabel: string }) {
  const coarse = useMediaQuery("(pointer: coarse)");
  return (
    <div className="flex items-center justify-between gap-1">
      <span className="flex items-center gap-1">
        <AddTextButton className="-ml-3" onClick={onAjouter}>
          Ajouter un document
        </AddTextButton>
        {onPartager && <IconAction icon={Share2} label={partageLabel} tone="marque" onClick={onPartager} />}
      </span>
      {/* Aide du geste, en permanence (Manu 09/12/2026). */}
      <InfoPopover label="Actions des documents" side="bottom" className="mr-1.5">
        {coarse
          ? "Touchez un document pour l'afficher. Glissez-le vers la gauche pour le modifier ou le supprimer."
          : "Cliquez sur un document pour l'afficher. Survolez-le pour le modifier ou le supprimer."}
      </InfoPopover>
    </div>
  );
}

/** Liste des documents (chauffeur ET bureau) : toucher = visionneuse ; glisser = supprimer, modifier. */
export function DocumentsListe({
  docs,
  onShow,
  onModifier,
  onSupprimer,
}: {
  docs: Doc[];
  onShow: (d: Doc) => void;
  onModifier: (d: Doc) => void;
  onSupprimer: (d: Doc) => void;
}) {
  const coarse = useMediaQuery("(pointer: coarse)");
  const [ouverte, setOuverte] = useState<string | null>(null);
  const actionsOf = (d: Doc): RowAction[] => [
    // Ordre Manu 09/12/2026 : supprimer, puis modifier au bord droit.
    { key: "supprimer", label: "Supprimer", ariaLabel: `Supprimer : ${docShortTitle(d)}`, icon: Trash2, tone: "danger" },
    { key: "modifier", label: "Modifier", ariaLabel: `Modifier : ${docShortTitle(d)}`, icon: Pencil, tone: "neutre" },
  ];
  return (
    <ul className="flex flex-col gap-2" aria-label="Documents">
      {docs.map((d, i) => (
        <DocLine
          key={d.id}
          doc={d}
          onShow={() => onShow(d)}
          actions={actionsOf(d)}
          onAction={(k) => (k === "modifier" ? onModifier(d) : onSupprimer(d))}
          swipe={{ enabled: coarse, isOpen: ouverte === d.id, onOpenChange: (o) => setOuverte(o ? d.id! : null), hint: i === 0 }}
        />
      ))}
    </ul>
  );
}

export function BackToList({ onBack }: { onBack: () => void }) {
  return <BackAction onClick={onBack}>Documents</BackAction>;
}

type Draft = DocRow & { id: string; files: Record<string, Blob> };

/** Où et comment enregistrer un document (même écran pour le chauffeur et le bureau). */
export interface DocAdaptateur {
  /** Chemin d'un nouveau fichier ; null si le propriétaire est inconnu. */
  chemin: (docId: string, ext: "jpg" | "pdf") => string | null;
  /** Enregistre ; « attente » = gardé sur le téléphone, envoi au retour du réseau. */
  enregistrer: (d: DocRow & { id: string; files: Record<string, Blob> }, fichiers: Record<string, Blob>, originaux?: Record<string, Blob>) => Promise<"ok" | "attente">;
  supprimer: (id: string) => Promise<void>;
}

export function adaptateurChauffeur(userId: string | number | null): DocAdaptateur {
  return {
    chemin: (docId, ext) => (userId == null ? null : filePath(userId, docId, crypto.randomUUID(), ext)),
    enregistrer: async (d, fichiers, originaux) => {
      await docsStore.upsert(d, fichiers, originaux);
      return navigator.onLine === false ? "attente" : "ok";
    },
    supprimer: (id) => docsStore.remove(id, true),
  };
}

export function DocEditor({
  doc,
  adaptateur,
  onDone,
  onShow,
  titreNiveau = "h1",
}: {
  doc: Doc | null;
  adaptateur: DocAdaptateur;
  /** h1 : page Documents du chauffeur ; h3 : dans la fiche d'un chauffeur (bureau). */
  titreNiveau?: "h1" | "h3";
  onDone: () => void;
  onShow: (d: DocLike, side: "recto" | "verso") => void;
}) {
  const [draft, setDraft] = useState<Draft>(() =>
    doc ? { ...doc, id: doc.id!, files: { ...doc.files } } : { id: crypto.randomUUID(), type: null, libelle: null, expiration: null, recto_path: null, verso_path: null, files: {} },
  );
  const [exists, setExists] = useState(!!doc);
  const [state, setState] = useState(doc?.pending ? "Enregistré sur le téléphone, envoi au retour du réseau." : "");
  const [scan, setScan] = useState<{ file: File; side: "recto" | "verso"; original: Promise<Blob | null> } | null>(null);
  // Photos d'origine en attente d'envoi (chemin du fichier cadré -> original), le temps que la face parte.
  const originaux = useRef<Record<string, Blob>>({});
  // Essai du nouveau scanner (Réglages, rôle bureau) : caméra dans la page puis cadrage Scanic.
  const [camera, setCamera] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const side = useRef<"recto" | "verso">("recto");
  const fileInput = useRef<HTMLInputElement>(null);

  /** Enregistre (file d'envoi) dès qu'il y a un recto. */
  const persist = async (d: Draft, files: Record<string, Blob> = {}) => {
    if (!d.recto_path) return;
    setExists(true);
    setState("Enregistrement…");
    try {
      const r = await adaptateur.enregistrer(d, files, prendreOriginaux(originaux.current, files));
      setState(r === "attente" ? "Enregistré sur le téléphone, envoi au retour du réseau." : "Enregistré.");
    } catch {
      setState("");
      notifyError("Enregistrement impossible. Vérifiez le réseau puis réessayez.");
    }
  };

  const change = (patch: Partial<Draft>, immediate: boolean) => {
    const next = { ...draft, ...patch };
    setDraft(next);
    if (timer.current) clearTimeout(timer.current);
    if (immediate) void persist(next);
    else timer.current = setTimeout(() => void persist(next), 700);
  };

  const setFace = async (s: "recto" | "verso", blob: Blob, thumb: Blob | null, ext: "jpg" | "pdf", original: Blob | null = null) => {
    const path = adaptateur.chemin(draft.id, ext);
    if (path == null) return notifyError("Profil indisponible.");
    if (original && ext === "jpg") originaux.current[path] = original;
    const files: Record<string, Blob> = { [path]: blob };
    if (thumb) files[thumbOf(path)!] = thumb;
    const next: Draft = { ...draft, [`${s}_path`]: path, files: { ...draft.files, ...files } };
    setDraft(next);
    if (!next.recto_path) {
      setState("Le verso sera enregistré avec le recto.");
      return;
    }
    const extra: Record<string, Blob> = {};
    if (s === "recto" && next.verso_path && !exists) for (const p of [next.verso_path, thumbOf(next.verso_path)]) if (p && next.files[p]) extra[p] = next.files[p]!;
    await persist(next, { ...extra, ...files });
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) {
      if (file.size > MAX_PDF_BYTES) return notifyError("PDF trop volumineux (10 Mo maximum).");
      const pdfBlob = new Blob([await file.arrayBuffer()], { type: "application/pdf" });
      // Vignette de la 1re page, enregistrée avec le PDF (comme celles des photos).
      await setFace(side.current, pdfBlob, await vignettePdf(pdfBlob), "pdf");
      return;
    }
    // Une image passe toujours par le recadrage ; sa photo d'origine se prépare pendant ce temps.
    setScan({ file, side: side.current, original: preparerOriginal(file) });
  };

  // Recto, verso, « Remplacer » : TOUJOURS l'écran de prise de vue du scanner (parcours normal pour
  // tous depuis le 10/12/2026, Manu : « Vas y tu peux la deplyer pour tout le monde »).
  const pick = (s: "recto" | "verso") => {
    side.current = s;
    setCamera(true);
  };

  const back = () => {
    if (timer.current) {
      clearTimeout(timer.current);
      void persist(draft);
    }
    onDone();
  };

  const type = draft.type ?? null;
  const titre = exists || type ? docShortTitle(draft) : "Nouveau document";

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <div className="flex flex-col gap-1">
        {titreNiveau === "h1" ? (
          <>
            <BackToList onBack={back} />
            <h1 id="page-title" className={TYPO.titrePage}>
              {titre}
            </h1>
          </>
        ) : (
          // Bureau : écran dans la fiche du chauffeur.
          <>
            <BackToList onBack={back} />
            <h3 className={TYPO.titreSection}>{titre}</h3>
          </>
        )}
        <p className="min-h-5 text-sm text-muted-foreground" role="status" aria-live="polite">
          {state}
        </p>
      </div>

      {!type ? (
        // Création : le type d'abord (une décision à la fois), fixé ensuite.
        <fieldset className="flex flex-col gap-2">
          <legend className={cn("mb-2", TYPO.titreSection)}>Quel document ?</legend>
          {DOC_TYPES.map((t) => (
            <button
              key={t.value}
              type="button"
              onClick={() => change({ type: t.value }, false)}
              className="flex min-h-14 flex-col items-start justify-center gap-0.5 rounded-xl border bg-card px-4 py-3 text-left outline-none hover:bg-hover focus-visible:ring-1 focus-visible:ring-[color:var(--focus-ring)]"
            >
              <span className="font-medium">{t.label}</span>
              <span className="text-sm text-muted-foreground">{TYPE_HINTS[t.value]}</span>
            </button>
          ))}
        </fieldset>
      ) : (
        <>
          {!exists && (
            <p className="-mt-3 flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
              {TYPE_HINTS[type]}
              <TextAction icon={ArrowLeftRight} className="-ml-3" onClick={() => change({ type: null }, false)}>
                Changer de type
              </TextAction>
            </p>
          )}

          {/* Manu 09/12/2026 : type + échéance + photos ; « Autre » seul garde un nom facultatif. */}
          {type === "autre" && (
            <FormField label="Nom (facultatif)">
              {(p) => <input {...p} maxLength={80} placeholder="Autre" className={nativeControlClass} value={draft.libelle ?? ""} onChange={(e) => change({ libelle: e.target.value || null }, false)} />}
            </FormField>
          )}

          <section aria-labelledby="doc-fichiers" className="flex flex-col gap-3">
            <SectionHeader id="doc-fichiers" title="Fichiers" />
            <Face draft={draft} side="recto" titre="Recto" onPick={() => pick("recto")} onShow={() => onShow(draft, "recto")} />
            <Face
              draft={draft}
              side="verso"
              titre="Verso (facultatif)"
              onPick={() => pick("verso")}
              onShow={() => onShow(draft, "verso")}
              onRemove={async () => {
                if (await confirm({ title: "Retirer le verso ?", confirmLabel: "Retirer", destructive: true })) change({ verso_path: null }, true);
              }}
            />
          </section>

          <FormField label="Valable jusqu'au" help={EXPIRY_HINTS[type]}>
            {(p) => <input {...p} type="date" className={cn(nativeControlClass, "max-w-xs")} value={draft.expiration ?? ""} onChange={(e) => change({ expiration: e.target.value || null }, true)} />}
          </FormField>
          {exists && (
            <TextAction
              tone="danger"
              className="-ml-3 self-start"
              icon={Trash2}
              onClick={async () => {
                if (!(await confirm({ title: `Supprimer : ${docShortTitle(draft)} ?`, description: "Le document et ses fichiers seront supprimés.", confirmLabel: "Supprimer", destructive: true }))) return;
                if (timer.current) clearTimeout(timer.current);
                await adaptateur.supprimer(draft.id);
                onDone();
              }}
            >
              Supprimer ce document
            </TextAction>
          )}
        </>
      )}

      <input ref={fileInput} type="file" accept={DOC_FILE_ACCEPT} hidden data-testid="doc-input" onChange={(e) => void onFile(e.currentTarget.files?.[0])} />
      {camera && (
        <Suspense fallback={null}>
          <CameraEssai
            onPhoto={(f) => {
              setCamera(false);
              void onFile(f);
            }}
            onFichier={(sorte) => {
              setCamera(false);
              choisir(fileInput.current, sorte);
            }}
            onFermer={() => setCamera(false)}
          />
        </Suspense>
      )}
      {scan && (
        <Suspense fallback={null}>
          <CadrageEssai
            file={scan.file}
            format={formatDuType(type)}
            onReprendre={() => {
              setScan(null);
              pick(scan.side);
            }}
            onDone={(img) => {
              const s = scan.side;
              setScan(null);
              // Même circuit que le scanner actuel : rendu couleur, JPEG 0,85, vignette 360 px.
              const original = scan.original;
              if (img) void exportScan(enhance(img, "couleur")).then(async (r) => setFace(s, r.blob, r.thumb, "jpg", await originalAuPlusTard(original)));
            }}
          />
        </Suspense>
      )}
    </div>
  );
}

/** Une face : vignette (toucher = visionneuse), état, UN bouton « Ajouter … » / « Remplacer ». */
function Face({
  draft,
  side,
  titre,
  onPick,
  onShow,
  onRemove,
}: {
  draft: Draft;
  side: "recto" | "verso";
  titre: ReactNode;
  onPick: () => void;
  onShow: () => void;
  onRemove?: () => void;
}) {
  const present = !!draft[`${side}_path`];
  const nom = side === "recto" ? "le recto" : "le verso";
  return (
    <div className="flex flex-col gap-1 rounded-xl border bg-card p-3">
      <div className="flex items-center gap-3">
        {present ? (
          <button type="button" aria-label={`Voir ${nom}`} onClick={onShow} className="shrink-0 rounded-md outline-none focus-visible:ring-1 focus-visible:ring-[color:var(--focus-ring)]">
            <Thumb doc={draft} side={side} />
          </button>
        ) : (
          <span className="h-11 w-16 shrink-0 rounded-md border border-dashed" aria-hidden="true" />
        )}
        <span className="min-w-0 flex-1">
          <span className="block font-medium">{titre}</span>
          <span className="block text-sm text-muted-foreground">{present ? (isPdfPath(draft[`${side}_path`]) ? "PDF" : "Photo") : "Aucun fichier"}</span>
        </span>
        <SecondaryButton className="shrink-0" onClick={onPick}>
          {present ? "Remplacer" : side === "recto" ? "Ajouter le recto" : "Ajouter le verso"}
        </SecondaryButton>
      </div>
      {present && onRemove && (
        <TextAction icon={Trash2} tone="danger" className="-ml-3 self-start" onClick={onRemove}>
          Retirer le verso
        </TextAction>
      )}
    </div>
  );
}

/**
 * Visionneuse : la visionneuse UNIQUE de l'appli (validée par Manu, inchangée) ; recto et
 * verso = deux éléments « ‹ 1 / 2 › ». Toujours montée (`doc` null = fermée) : animation de
 * fermeture et retour du focus sur l'élément touché.
 */
export function DocViewer({
  doc,
  side,
  onClose,
  fetchSigned,
}: {
  doc: DocLike | null;
  side?: "recto" | "verso";
  onClose: () => void;
  /** Bureau : URL signée d'un fichier distant (lu en mémoire par la visionneuse). */
  fetchSigned?: (path: string) => Promise<string | null>;
}) {
  const [last, setLast] = useState<DocLike | null>(doc);
  if (doc && doc !== last) setLast(doc);
  const shown = doc ?? last;
  const start = side ?? (shown?.recto_path ? "recto" : "verso");
  return (
    <LazyViewer
      open={doc !== null}
      items={shown ? docViewerItems(shown, fetchSigned) : []}
      startId={shown ? `${shown.id}:${start}` : null}
      title={shown ? docTitle(shown) : "Document"}
      noun="document"
      zipName={shown ? docTitle(shown) : "Documents"}
      onClose={onClose}
    />
  );
}

