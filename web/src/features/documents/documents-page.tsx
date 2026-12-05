/**
 * « Mes documents » (port de front/ my-documents.js, interface) : cartes avec
 * miniatures recto (+ verso), titre, « Exp. JJ/MM/AAAA », « N° », pastille
 * d'échéance discrète (expiré / bientôt), « en attente d'envoi », « Montrer » ;
 * fiche d'ajout / modification enregistrée sans bouton (type, libellé, n°,
 * expiration, recto obligatoire / verso facultatif par Photo, Galerie ou PDF,
 * image toujours passée par le scanner) ; suppression confirmée ;
 * visionneuse recto + verso ensemble avec zoom ; lecture seule hors ligne.
 */
import { Camera, Clock, Eye, FileText, ImageIcon, Minus, Plus, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { BrandButton } from "@/components/app/brand-button";
import { confirm } from "@/components/app/confirm";
import { FormField, nativeControlClass } from "@/components/app/form-field";
import { EmptyState, PageHeader } from "@/components/app/page-state";
import { Sheet } from "@/components/app/sheet";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DOC_TYPES, TYPE_HINTS, docTitle, expiryStatus, filePath, isPdfPath, sortDocs, thumbOf, typeLabel, type DocRow } from "@/lib/logic/doc-store";
import { formatDateFr } from "@/lib/format";
import { blobToDataUrl } from "@/lib/logic/photo-watermark";
import { notifyError } from "@/lib/notify";
import { cn } from "@/lib/utils";
import { useProfile } from "@/app/session";
import { onLogout } from "@/app/session";
import { useChauffeurQuery } from "@/lib/api/queries";
import { docsStore, useDocs, type Doc } from "./docs-store";
import { ScannerDialog, type ScanResult } from "./scanner";
import { activeEngine } from "./engine-choice";

export const MAX_PDF_BYTES = 10 * 1024 * 1024;

onLogout(() => docsStore.purge());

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

function Thumb({ doc, side }: { doc: Doc | (DocRow & { files: Record<string, Blob> }); side: "recto" | "verso" }) {
  const p = doc[`${side}_path`] ?? null;
  const src = useBlobUrl(p ? (doc.files[thumbOf(p) ?? ""] ?? doc.files[p]) : null);
  if (isPdfPath(p))
    return (
      <span className="flex size-14 flex-col items-center justify-center rounded-md border bg-muted text-[10px] text-muted-foreground">
        <FileText className="size-5" aria-hidden="true" />
        PDF
      </span>
    );
  return src ? (
    <img alt="" src={src} className="size-14 rounded-md border object-cover" />
  ) : (
    <span className="flex size-14 items-center justify-center rounded-md border bg-muted text-muted-foreground">
      <FileText className="size-5" aria-hidden="true" />
    </span>
  );
}

function Expiry({ doc }: { doc: DocRow }) {
  if (!doc.expiration) return null;
  const st = expiryStatus(doc.expiration);
  return (
    <span className="inline-flex items-center gap-1.5" data-status={st ?? ""}>
      {(st === "expired" || st === "soon") && (
        <span aria-hidden="true" className={cn("size-2 rounded-full", st === "expired" ? "bg-status-expired" : "bg-brand")} />
      )}
      <span className={st === "expired" ? "text-status-expired" : st === "soon" ? "text-status-soon" : undefined}>Exp. {formatDateFr(doc.expiration)}</span>
      {st === "expired" && <span className="sr-only"> (expiré)</span>}
      {st === "soon" && <span className="sr-only"> (expire bientôt)</span>}
    </span>
  );
}

export function DocCard({ doc, onEdit, onShow, onDelete }: { doc: Doc; onEdit?: () => void; onShow: () => void; onDelete?: () => void }) {
  const Main = onEdit ? "button" : "div";
  return (
    <li className={cn("group flex items-center gap-3 rounded-xl border bg-card p-3", doc.pending && "border-dashed")} data-doc-id={doc.id}>
      <Main {...(onEdit ? { type: "button" as const, onClick: onEdit } : {})} className="flex min-w-0 flex-1 items-center gap-3 rounded-md text-left outline-none focus-visible:ring-1 focus-visible:ring-[color:var(--focus-ring)]">
        <span className="flex shrink-0 gap-1">
          <Thumb doc={doc} side="recto" />
          {doc.verso_path && <Thumb doc={doc} side="verso" />}
        </span>
        <span className="min-w-0">
          <span className="line-clamp-2 block font-medium">{docTitle(doc)}</span>
          <span className="flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
            <Expiry doc={doc} />
            {doc.numero && <span>N° {doc.numero}</span>}
            {doc.pending && (
              <span className="inline-flex items-center gap-1" title="En attente d'envoi">
                <Clock className="size-3.5" aria-hidden="true" />
                <span className="sr-only">En attente d'envoi</span>
              </span>
            )}
          </span>
        </span>
      </Main>
      {onDelete && (
        // Corbeille au survol sur ordinateur ; sur téléphone, suppression depuis la fiche.
        <Button variant="ghost" size="icon" aria-label={`Supprimer : ${docTitle(doc)}`} className="hidden text-destructive pointer-fine:inline-flex" onClick={onDelete}>
          <Trash2 />
        </Button>
      )}
      <Button variant="secondary" leadingIcon={Eye} onClick={onShow} className="shrink-0">
        Montrer
      </Button>
    </li>
  );
}

export function DocumentsPage() {
  const profile = useProfile();
  const chauffeur = useChauffeurQuery(profile?.email);
  const docs = sortDocs(useDocs());
  const [editing, setEditing] = useState<Doc | "new" | null>(null);
  const [showing, setShowing] = useState<Doc | null>(null);
  // Identifiant du propriétaire : profil (id) en ligne ; en démo, la fiche chauffeur.
  const userId = profile?.id ?? chauffeur.data?.id ?? null;

  useEffect(() => {
    docsStore.setContext(profile?.email ?? null, userId);
    void docsStore.load();
  }, [profile?.email, userId]);

  const remove = async (doc: Doc) => {
    if (!(await confirm({ title: "Supprimer ce document ?", confirmLabel: "Supprimer", destructive: true }))) return;
    await docsStore.remove(doc.id!);
  };

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <PageHeader
        title="Mes documents"
        titleId="page-title"
        description="Permis, carte conducteur, carte CQC, CACES… à montrer lors d'un contrôle, même sans réseau."
        actions={
          <BrandButton leadingIcon={Plus} onClick={() => setEditing("new")}>
            Ajouter un document
          </BrandButton>
        }
      />
      {docs.length === 0 ? (
        <EmptyState icon={FileText} title="Aucun document." description="Ajoutez votre permis, votre carte conducteur… Ils restent consultables hors ligne." />
      ) : (
        <ul className="flex flex-col gap-2" aria-label="Mes documents">
          {docs.map((d) => (
            <DocCard key={d.id} doc={d} onEdit={() => setEditing(d)} onShow={() => setShowing(d)} onDelete={() => void remove(d)} />
          ))}
        </ul>
      )}
      {editing && <DocSheet doc={editing === "new" ? null : editing} userId={userId} onClose={() => setEditing(null)} />}
      {showing && <DocViewer doc={showing} onClose={() => setShowing(null)} />}
    </div>
  );
}

type Draft = DocRow & { id: string; files: Record<string, Blob> };

function DocSheet({ doc, userId, onClose }: { doc: Doc | null; userId: string | number | null; onClose: () => void }) {
  const [draft, setDraft] = useState<Draft>(() =>
    doc
      ? { ...doc, id: doc.id!, files: { ...doc.files } }
      : { id: crypto.randomUUID(), type: "permis", libelle: null, numero: null, expiration: null, recto_path: null, verso_path: null, files: {} },
  );
  const [exists, setExists] = useState(!!doc);
  const [typeUnlocked, setTypeUnlocked] = useState(!doc);
  const [state, setState] = useState("");
  const [scan, setScan] = useState<{ file: File; side: "recto" | "verso" } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const side = useRef<"recto" | "verso">("recto");
  const photoInput = useRef<HTMLInputElement>(null);
  const galerieInput = useRef<HTMLInputElement>(null);
  const pdfInput = useRef<HTMLInputElement>(null);

  /** Enregistre (file d'envoi) dès qu'il y a un recto. */
  const persist = async (d: Draft, files: Record<string, Blob> = {}) => {
    if (!d.recto_path) return;
    setExists(true);
    setState("Enregistrement…");
    await docsStore.upsert(d, files);
    setState(navigator.onLine === false ? "Enregistré (envoi en attente)" : "Enregistré");
  };

  const change = (patch: Partial<Draft>, immediate: boolean) => {
    const next = { ...draft, ...patch };
    if (next.type !== "caces" && next.type !== "autre") next.libelle = null;
    setDraft(next);
    if (timer.current) clearTimeout(timer.current);
    if (immediate) void persist(next);
    else timer.current = setTimeout(() => void persist(next), 700);
  };

  const setFace = async (s: "recto" | "verso", blob: Blob, thumb: Blob | null, ext: "jpg" | "pdf") => {
    if (userId == null) return notifyError("Profil indisponible.");
    const path = filePath(userId, draft.id, crypto.randomUUID(), ext);
    const files: Record<string, Blob> = { [path]: blob };
    if (thumb) files[thumbOf(path)!] = thumb;
    const next: Draft = { ...draft, [`${s}_path`]: path, files: { ...draft.files, ...files } };
    setDraft(next);
    if (!next.recto_path) return; // verso seul : envoyé avec le recto
    const extra: Record<string, Blob> = {};
    if (s === "recto" && next.verso_path && !exists) for (const p of [next.verso_path, thumbOf(next.verso_path)]) if (p && next.files[p]) extra[p] = next.files[p]!;
    await persist(next, { ...extra, ...files });
  };

  const onFile = async (file: File | undefined, kind: "photo" | "galerie" | "pdf") => {
    if (!file) return;
    if (kind === "pdf" || file.type === "application/pdf") {
      if (file.size > MAX_PDF_BYTES) return notifyError("PDF trop volumineux (10 Mo maximum).");
      await setFace(side.current, new Blob([await file.arrayBuffer()], { type: "application/pdf" }), null, "pdf");
      return;
    }
    setScan({ file, side: side.current }); // une image passe toujours par le scanner
  };

  const pick = (s: "recto" | "verso", kind: "photo" | "galerie" | "pdf") => {
    side.current = s;
    const input = (kind === "photo" ? photoInput : kind === "galerie" ? galerieInput : pdfInput).current;
    if (!input) return;
    input.value = "";
    input.click(); // dans le geste utilisateur (iOS)
  };

  const close = () => {
    if (timer.current) {
      clearTimeout(timer.current);
      void persist(draft);
    }
    onClose();
  };

  const locked = !typeUnlocked;
  const face = (s: "recto" | "verso", title: ReactNode) => (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-medium">{title}</span>
      <div className="flex items-center gap-2">
        {draft[`${s}_path`] ? <Thumb doc={draft} side={s} /> : <span className="flex size-14 items-center justify-center rounded-md border border-dashed text-muted-foreground"><Plus className="size-5" aria-hidden="true" /></span>}
        <div className="flex flex-wrap gap-1">
          <Button variant="secondary" size="compact" leadingIcon={Camera} aria-label={`${s === "recto" ? "Recto" : "Verso"} : photo`} onClick={() => pick(s, "photo")}>Photo</Button>
          <Button variant="secondary" size="compact" leadingIcon={ImageIcon} aria-label={`${s === "recto" ? "Recto" : "Verso"} : galerie`} onClick={() => pick(s, "galerie")}>Galerie</Button>
          <Button variant="secondary" size="compact" leadingIcon={FileText} aria-label={`${s === "recto" ? "Recto" : "Verso"} : PDF`} onClick={() => pick(s, "pdf")}>PDF</Button>
          {s === "verso" && draft.verso_path && (
            <Button variant="ghost" size="icon-compact" aria-label="Retirer le verso" onClick={() => change({ verso_path: null }, true)}>
              <X />
            </Button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      <Sheet open onOpenChange={(o) => !o && close()} title={exists && doc ? docTitle(draft) : `Nouveau document : ${typeLabel(draft.type)}`} description={state || undefined} size="lg">
        <div className="flex max-h-[65dvh] flex-col gap-4 overflow-y-auto pb-2">
          {locked ? (
            <p className="flex flex-wrap items-center gap-2 text-sm">
              Type : <strong>{typeLabel(draft.type)}</strong>
              <Button
                variant="ghost"
                size="compact"
                onClick={async () => {
                  if (await confirm({ title: "Changer le type de ce document ?", confirmLabel: "Changer" })) setTypeUnlocked(true);
                }}
              >
                Changer de type
              </Button>
            </p>
          ) : (
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 text-sm font-medium">Type de document</legend>
              <div className="flex flex-wrap gap-1.5">
                {DOC_TYPES.map((t) => (
                  <Button key={t.value} variant={draft.type === t.value ? "primary" : "secondary"} size="compact" aria-pressed={draft.type === t.value} onClick={() => change({ type: t.value }, true)}>
                    {t.label}
                  </Button>
                ))}
              </div>
              <p className="text-sm text-muted-foreground">{TYPE_HINTS[draft.type ?? "permis"]}</p>
            </fieldset>
          )}
          {(draft.type === "caces" || draft.type === "autre") && (
            <FormField label={draft.type === "caces" ? "Catégorie (ex. R482 cat. A)" : "Libellé"}>
              {(p) => <input {...p} maxLength={80} className={nativeControlClass} value={draft.libelle ?? ""} onChange={(e) => change({ libelle: e.target.value || null }, false)} />}
            </FormField>
          )}
          {face("recto", "Recto")}
          {face("verso", "Verso (facultatif)")}
          <div className="grid grid-cols-2 gap-3 max-[420px]:grid-cols-1">
            <FormField label="Expiration (facultatif)">
              {(p) => <input {...p} type="date" className={nativeControlClass} value={draft.expiration ?? ""} onChange={(e) => change({ expiration: e.target.value || null }, true)} />}
            </FormField>
            <FormField label="N° (facultatif)">
              {(p) => <input {...p} maxLength={60} className={nativeControlClass} value={draft.numero ?? ""} onChange={(e) => change({ numero: e.target.value || null }, false)} />}
            </FormField>
          </div>
          {exists && (
            <Button
              variant="destructive"
              className="self-start text-destructive"
              leadingIcon={Trash2}
              onClick={async () => {
                if (!(await confirm({ title: "Supprimer ce document ?", confirmLabel: "Supprimer", destructive: true }))) return;
                if (timer.current) clearTimeout(timer.current);
                await docsStore.remove(draft.id, true);
                onClose();
              }}
            >
              Supprimer
            </Button>
          )}
        </div>
        <input ref={photoInput} type="file" accept="image/*" capture="environment" hidden data-testid="doc-input-photo" onChange={(e) => void onFile(e.currentTarget.files?.[0], "photo")} />
        <input ref={galerieInput} type="file" accept="image/*" hidden data-testid="doc-input-galerie" onChange={(e) => void onFile(e.currentTarget.files?.[0], "galerie")} />
        <input ref={pdfInput} type="file" accept="application/pdf" hidden data-testid="doc-input-pdf" onChange={(e) => void onFile(e.currentTarget.files?.[0], "pdf")} />
      </Sheet>
      {scan && (
        <ScannerDialogLoader
          file={scan.file}
          onDone={(r) => {
            const s = scan.side;
            setScan(null);
            if (r) void setFace(s, r.blob, r.thumb, "jpg"); // annulation : aucune face posée
          }}
        />
      )}
    </>
  );
}

function ScannerDialogLoader({ file, onDone }: { file: File; onDone: (r: ScanResult | null) => void }) {
  return <ScannerDialog file={file} engine={activeEngine()} onDone={onDone} />;
}

/** Visionneuse : recto et verso ensemble, zoom indépendant (boutons, double toucher, Ctrl + molette). */
export function DocViewer({ doc, onClose }: { doc: Doc; onClose: () => void }) {
  const sides = (["recto", "verso"] as const).filter((s) => doc[`${s}_path`]);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="xl" className="flex h-[min(94dvh,60rem)] flex-col gap-3">
        <DialogHeader>
          <DialogTitle>{docTitle(doc)}</DialogTitle>
          <DialogDescription>
            {[doc.numero ? `N° ${doc.numero}` : null, doc.expiration ? `Exp. ${formatDateFr(doc.expiration)}` : null].filter(Boolean).join(" · ") || "Document"}
          </DialogDescription>
        </DialogHeader>
        <div className="flex min-h-0 flex-1 flex-col gap-2 md:flex-row">
          {sides.map((s) => (
            <ZoomPane key={s} doc={doc} side={s} />
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ZoomPane({ doc, side }: { doc: Doc; side: "recto" | "verso" }) {
  const path = doc[`${side}_path`]!;
  const blob = doc.files[path];
  const src = useBlobUrl(isPdfPath(path) ? null : blob);
  const [scale, setScale] = useState(1);
  const pdfHost = useRef<HTMLDivElement | null>(null);
  const lastTap = useRef(0);

  useEffect(() => {
    if (!isPdfPath(path) || !blob || !pdfHost.current) return;
    void import("@/features/pdf/pdf-render").then(({ renderPdfInto }) => renderPdfInto(blob, pdfHost.current!));
  }, [path, blob]);

  const zoom = (s: number) => setScale(Math.max(1, Math.min(6, s)));
  // Pincement à deux doigts (1x à 6x) ; à un doigt, défilement natif de la zone agrandie.
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ dist: number; scale: number } | null>(null);
  const gap = () => {
    const [a, b] = [...pointers.current.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg bg-black">
      <div
        data-testid={`zoom-${side}`}
        className="min-h-0 flex-1 touch-pan-x touch-pan-y overflow-auto"
        onPointerDown={(e) => {
          pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (pointers.current.size === 2) pinch.current = { dist: gap(), scale };
          const now = Date.now();
          if (pointers.current.size === 1 && now - lastTap.current < 300) zoom(scale > 1 ? 1 : 2.5);
          lastTap.current = now;
        }}
        onPointerMove={(e) => {
          if (!pointers.current.has(e.pointerId)) return;
          pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (pinch.current && pointers.current.size === 2 && pinch.current.dist > 0) zoom((pinch.current.scale * gap()) / pinch.current.dist);
        }}
        onPointerUp={(e) => {
          pointers.current.delete(e.pointerId);
          if (pointers.current.size < 2) pinch.current = null;
        }}
        onPointerCancel={(e) => {
          pointers.current.delete(e.pointerId);
          pinch.current = null;
        }}
        onWheel={(e) => e.ctrlKey && zoom(scale * Math.exp(-e.deltaY / 200))}
      >
        {/* Zoom par la TAILLE (pas transform) : la zone agrandie reste défilable. */}
        <div style={{ width: `${scale * 100}%`, height: isPdfPath(path) ? undefined : `${scale * 100}%` }} className="flex min-h-full items-center justify-center">
          {!blob ? (
            <p className="p-4 text-sm text-white">Document indisponible hors ligne.</p>
          ) : isPdfPath(path) ? (
            <div ref={pdfHost} className="flex w-full flex-col gap-2 p-2" />
          ) : (
            src && <img src={src} alt={`${docTitle(doc)} - ${side}`} draggable={false} className="h-full w-full object-contain" />
          )}
        </div>
      </div>
      <div className="absolute right-2 bottom-2 flex gap-1">
        <Button variant="secondary" size="icon" aria-label={`Dézoomer le ${side}`} onClick={() => zoom(scale / 1.5)}>
          <Minus />
        </Button>
        <Button variant="secondary" size="icon" aria-label={`Zoomer le ${side}`} onClick={() => zoom(scale * 1.5)}>
          <Plus />
        </Button>
      </div>
    </div>
  );
}
