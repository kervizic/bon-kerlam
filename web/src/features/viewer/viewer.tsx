/*
 * VISIONNEUSE UNIQUE de bon-kerlam (Manu 08/12/2026), REPRISE de kertec.fr
 * (app/src/features/viewer/viewer.tsx, lot 06/12 validé par Manu) : photos des lignes de tour,
 * documents du chauffeur (recto / verso), PDF des lettres. Adaptations bon-kerlam : dialogue Radix
 * composé ici (src/components/ui intact), confirmation de suppression de l'appli, jetons du projet,
 * marges de sécurité par env(). Comportement inchangé :
 *  - ON RESTE DANS LA PAGE : fichier chargé en MÉMOIRE (blob) et affiché par URL d'objet ou rendu
 *    (PDF.js, texte) ; remise par @/lib/file-delivery (feuille de partage / téléchargement), jamais
 *    d'URL ouverte. URL, défilement et saisies de la page ne bougent pas ; focus rendu à l'origine ;
 *  - UNE navigation pour les images ET les documents, PARTOUT (lot 15 bis) : « ‹ 2 / 5 › » dans l'en-tête,
 *    à droite, séparé de télécharger / fermer par un espace ; sans boucle (flèche masquée au premier ou au
 *    dernier, place gardée : rien ne bouge) ; le document prend toute la largeur ; au doigt, glisser
 *    gauche / droite en plus (document non zoomé ; le défilement vertical d'un PDF reste au navigateur) ;
 *    flèches du clavier partout ; glisser vers le bas : ferme (images) ; pincer ou toucher deux fois : zoom ;
 *  - en-tête OPAQUE (noir plein, on ne devine pas l'interface dessous) : titre du groupe (exploitant,
 *    origine, case + poteau) et nom du fichier à gauche, « ‹ 2 / 5 › », télécharger + croix à droite.
 * ⛔️ Télécharger = TOUJOURS l'ORIGINAL (`load`), jamais l'aperçu PDF (consigne Manu).
 * Plusieurs documents : « Ce document » / « Tous (n) » (partage multi-fichiers ou ZIP).
 * Mouvement : ressorts FF uniquement, transform/opacity ; MotionConfig (mouvement réduit) respecté.
 */
import {
  ChevronLeftIcon, ChevronRightIcon, DownloadIcon, FileIcon, Loader2Icon, Trash2Icon, XIcon,
} from "lucide-react";
import {
  animate, AnimatePresence, motion, useMotionValue, useReducedMotion, useTransform, type PanInfo,
} from "motion/react";
/* eslint-disable react-hooks/set-state-in-effect, react-hooks/refs, react-hooks/purity --
   Code repris TEL QUEL de kertec.fr (comportement éprouvé sur iPhone) : remise à zéro à
   l'ouverture et au changement de fichier dans des effets, refs lues pour le geste. */
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { lazy, Suspense, useCallback, useEffect, useRef, useState, type Ref } from "react";
import { confirm } from "@/components/app/confirm";
import { Button } from "@/components/ui/button";
import { deliveryMode, gestureStillActive, saveBlob, shareOrSave } from "@/lib/file-delivery";
import { spring } from "@/lib/springs";
import { cn } from "@/lib/utils";
import { formatText, viewKind, type ViewKind } from "./kind";
import { takeOpener, type ViewerItem, type ViewerProps } from "./viewer-types";

const PdfView = lazy(() => import("./pdf-view").then((m) => ({ default: m.PdfView })));

export type { ViewerItem, ViewerProps };

/** Seuils du geste (px, px/s). */
const DISMISS_PX = 110, DISMISS_V = 600, SWIPE_PX = 70, SWIPE_V = 500;
const MAX_ZOOM = 4, DOUBLE_TAP_ZOOM = 2.5, PDF_MAX_ZOOM = 3;

interface Loaded { original: Blob | null; view: Blob | null; viewName: string; url: string | null; error: boolean }

/**
 * Cache de la visionneuse ouverte : original (téléchargement) et fichier affiché (aperçu ou
 * original), URL d'objet gardée tant que la visionneuse est montée (révoquer pendant que WebKit
 * décode encore une image la casse).
 */
function useLoaded(items: ViewerItem[], current: ViewerItem | null) {
  const cache = useRef(new Map<string, Loaded>());
  const pending = useRef(new Map<string, Promise<Blob | null>>());
  const [, bump] = useState(0);
  useEffect(() => () => { cache.current.forEach((l) => l.url && URL.revokeObjectURL(l.url)); cache.current.clear(); }, []);

  const original = useCallback((it: ViewerItem): Promise<Blob | null> => {
    const c = cache.current.get(it.id);
    if (c?.original) return Promise.resolve(c.original);
    if (it.blob) return Promise.resolve(it.blob);
    let p = pending.current.get(it.id);
    if (!p) { p = it.load(); pending.current.set(it.id, p); }
    return p;
  }, []);

  useEffect(() => {
    const it = current;
    if (!it || cache.current.has(it.id)) return;
    void (async () => {
      let view: Blob | null = null, viewName = it.name;
      if (it.loadApercu) {
        view = await it.loadApercu().catch(() => null);
        if (view) viewName = it.name.replace(/\.[^.]+$/, "") + ".pdf";
      }
      const orig = await original(it).catch(() => null);
      if (!view) view = orig;
      const kind = view ? (view === orig ? viewKind(it.name, view.type) : "pdf") : "other";
      const url = view && kind === "image" ? URL.createObjectURL(view) : null;
      cache.current.set(it.id, { original: orig, view, viewName, url, error: !orig && !view });
      bump((n) => n + 1);   // cache rempli : rendu (même si l'élément a changé entre-temps)
    })();
  }, [current, original]);

  const get = (it: ViewerItem | null) => (it ? cache.current.get(it.id) ?? null : null);
  const allOriginals = useCallback(async () => Promise.all(items.map((it) => original(it).then((b) => (b ? { name: it.name, blob: b } : null)))), [items, original]);
  return { get, original, allOriginals };
}

export function Viewer({ open, items, startId, title, noun, zipName, onClose, onDelete, returnFocus }: ViewerProps) {
  const [index, setIndex] = useState(0);
  const [swiped, setSwiped] = useState(false);
  const [direction, setDirection] = useState(0);
  const [msg, setMsg] = useState<string | null>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    setIndex(Math.max(0, items.findIndex((i) => i.id === startId)));
    setSwiped(false); setDirection(0); setMsg(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- ouverture uniquement
  }, [open, startId]);

  const safeIndex = Math.min(index, Math.max(0, items.length - 1));
  const item = open ? (items[safeIndex] ?? null) : null;
  const loaded = useLoaded(items, item);
  const data = loaded.get(item);
  const lastId = useRef<string | null>(null);
  if (item) lastId.current = item.id;
  // Élément qui avait le focus à l'ouverture (icône, ligne) : il le reprend à la fermeture
  const opener = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!open) return;
    opener.current = takeOpener() ?? (document.activeElement as HTMLElement | null);
  }, [open]);

  const heading = item?.title ?? title;
  const kind: ViewKind = data?.view ? (data.view === data.original ? viewKind(item!.name, data.view.type) : "pdf") : item?.thumb ? "image" : "other";
  const Noun = noun === "photo" ? "Photo" : "Document";
  const prevLabel = noun === "photo" ? "Photo précédente" : "Document précédent";
  const nextLabel = noun === "photo" ? "Photo suivante" : "Document suivant";
  const le = noun === "photo" ? "la photo" : "le document";

  // ---- Geste (images) : déplacement, zoom ----
  const x = useMotionValue(0), y = useMotionValue(0), scale = useMotionValue(1);
  const [zoomed, setZoomed] = useState(false);
  const [pdfZoom, setPdfZoom] = useState(1);
  const backdrop = useTransform(y, [-300, 0, 300], [0.35, 1, 0.35]);
  const resetPose = useCallback((instant = false) => {
    const t = instant ? { duration: 0 } : spring.moderate;
    void animate(x, 0, t); void animate(y, 0, t); void animate(scale, 1, t);
    setZoomed(false); setPdfZoom(1);
  }, [x, y, scale]);
  useEffect(() => { resetPose(true); }, [item?.id, resetPose]);

  // Pas de boucle (lot 15) : au premier / dernier, la flèche disparaît et le geste ou la touche est sans effet
  const many = items.length > 1;
  const canPrev = safeIndex > 0, canNext = safeIndex < items.length - 1;
  const go = useCallback((delta: number) => {
    const target = safeIndex + delta;
    if (target < 0 || target >= items.length) return false;
    setDirection(delta); setSwiped(true); setMsg(null);
    setIndex(target);
    return true;
  }, [safeIndex, items.length]);

  // Flèche cliquée qui disparaît (extrémité atteinte) : le focus passe à l'autre, jamais perdu
  const prevBtn = useRef<HTMLButtonElement>(null), nextBtn = useRef<HTMLButtonElement>(null);
  const refocus = useRef<"prev" | "next" | null>(null);
  function step(delta: number) {
    const from = delta < 0 ? prevBtn.current : nextBtn.current;
    const hadFocus = !!from && document.activeElement === from;
    if (go(delta) && hadFocus && (delta < 0 ? safeIndex + delta === 0 : safeIndex + delta === items.length - 1)) {
      refocus.current = delta < 0 ? "next" : "prev";
    }
  }
  useEffect(() => {
    const r = refocus.current;
    refocus.current = null;
    if (r) (r === "next" ? nextBtn : prevBtn).current?.focus();
  }, [safeIndex]);

  function onDragEnd(_: unknown, info: PanInfo) {
    if (zoomed) return;
    const { offset: o, velocity: v } = info;
    if (Math.abs(o.y) > Math.abs(o.x)) {
      if (o.y > DISMISS_PX || v.y > DISMISS_V) { onClose(); return; }
    } else if ((o.x < -SWIPE_PX || v.x < -SWIPE_V) && go(1)) return;
    else if ((o.x > SWIPE_PX || v.x > SWIPE_V) && go(-1)) return;
    resetPose();
  }

  // Pincer (2 doigts) et toucher deux fois, sans dépendance. Images : échelle ; PDF : largeur.
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ dist: number; scale: number } | null>(null);
  const swipe = useRef<{ x: number; y: number; t: number } | null>(null);
  const lastTap = useRef(0);
  const dist = () => {
    const [a, b] = [...pointers.current.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  const isPdf = kind === "pdf";
  function onPointerDown(e: React.PointerEvent) {
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) pinch.current = { dist: dist(), scale: isPdf ? pdfZoom : scale.get() };
    if (pointers.current.size === 1 && kind !== "image") swipe.current = { x: e.clientX, y: e.clientY, t: Date.now() };
    onDoubleTap(e);
  }
  function onPointerMove(e: React.PointerEvent) {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch.current && pointers.current.size === 2 && pinch.current.dist > 0) {
      swipe.current = null;
      const f = dist() / pinch.current.dist;
      if (isPdf) setPdfZoom(Math.min(PDF_MAX_ZOOM, Math.max(1, pinch.current.scale * f)));
      else {
        const s = Math.min(MAX_ZOOM, Math.max(1, pinch.current.scale * f));
        scale.set(s); setZoomed(s > 1.02);
      }
    }
  }
  function onPointerUp(e: React.PointerEvent) {
    const start = swipe.current;
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2 && pinch.current) {
      pinch.current = null;
      if (!isPdf && scale.get() <= 1.02) resetPose();
      return;
    }
    // Documents (PDF, texte, aperçu indisponible) : glisser horizontal = précédent / suivant
    if (start && kind !== "image" && pdfZoom <= 1.02) {
      const dx = e.clientX - start.x, dy = e.clientY - start.y;
      const v = Math.abs(dx) / Math.max(1, Date.now() - start.t) * 1000;
      if (Math.abs(dx) > Math.abs(dy) * 1.5 && (Math.abs(dx) > SWIPE_PX || v > SWIPE_V)) go(dx < 0 ? 1 : -1);
    }
    swipe.current = null;
  }
  function onDoubleTap(e: React.PointerEvent) {
    if (e.pointerType === "mouse") return;
    const now = Date.now();
    if (now - lastTap.current < 280) {
      lastTap.current = 0;
      if (isPdf) setPdfZoom((z) => (z > 1.02 ? 1 : 2));
      else if (kind === "image") {
        if (zoomed) resetPose();
        else { void animate(scale, DOUBLE_TAP_ZOOM, spring.moderate); setZoomed(true); }
      }
    } else lastTap.current = now;
  }

  // ---- Téléchargement : TOUJOURS l'original ----
  const [menu, setMenu] = useState(false);
  const [all, setAll] = useState<{ state: "idle" | "loading" | "ready" | "error"; files: { name: string; blob: Blob }[] }>({ state: "idle", files: [] });
  useEffect(() => { setAll({ state: "idle", files: [] }); }, [items]);
  const prepareAll = useCallback(async () => {
    setAll((a) => (a.state === "idle" ? { ...a, state: "loading" } : a));
    const r = await loaded.allOriginals();
    const files = r.filter((f): f is { name: string; blob: Blob } => !!f);
    setAll({ state: files.length ? "ready" : "error", files });
    return files;
  }, [loaded]);

  function downloadCurrent() {
    // Synchrone dans le tap (exigence iOS pour navigator.share) : l'original est déjà en mémoire.
    const orig = data?.original ?? item?.blob ?? null;
    if (orig && item) { setMsg(null); setMenu(false); shareOrSave(orig, item.name); return; }
    setMsg(`${Noun} en cours de chargement : réessayez dans un instant.`);
  }

  async function downloadAll() {
    const files = all.state === "ready" ? all.files : await prepareAll();
    if (!files.length) { setMsg("Documents indisponibles pour le moment. Réessayez plus tard."); return; }
    const asFiles = files.map((f) => new File([f.blob], f.name, { type: f.blob.type || "application/octet-stream" }));
    const canShare = typeof navigator.share === "function" && typeof navigator.canShare === "function" && navigator.canShare({ files: asFiles });
    if (canShare && deliveryMode(files[0]!.blob, files[0]!.name) === "share") {
      if (!gestureStillActive()) return;   // iOS : 2e toucher sur « Partager les n fichiers »
      setMenu(false);
      navigator.share({ files: asFiles, title: zipName }).catch(async (err: { name?: string }) => {
        if (err?.name !== "AbortError") await saveZip(files);
      });
      return;
    }
    setMenu(false);
    await saveZip(files);
  }
  async function saveZip(files: { name: string; blob: Blob }[]) {
    const { makeZip } = await import("./zip");
    saveBlob(await makeZip(files), `${zipName.replace(/[\\/:*?"<>|]+/g, "_")}.zip`);
  }

  // ---- Suppression (éléments marqués supprimables, qui a le droit) ----
  async function doDelete() {
    if (!item || !onDelete) return;
    const ok = await confirm({
      title: "Supprimer ce fichier ?",
      description: `Supprimer définitivement « ${item.name} » ? Cette action est irréversible.`,
      confirmLabel: "Supprimer",
      destructive: true,
    });
    if (!ok) return;
    const err = await onDelete(item);
    if (err) setMsg(err);
  }

  // En-tête : cibles de 44 px comme la référence (exception assumée à la règle 48 px de l'appli).
  const iconBtn = "inline-flex size-11 shrink-0 items-center justify-center rounded-md text-white hover:bg-white/15 active:bg-white/25 outline-none focus-visible:ring-2 focus-visible:ring-white";
  const position = `${safeIndex + 1} / ${items.length}`;
  const enterX = reduced ? 0 : direction * 80;
  const layoutId = item?.layoutId && !swiped ? item.layoutId : undefined;
  const ready = !!(data?.original ?? item?.blob);
  const imgSrc = kind === "image" ? (data?.url ?? item?.thumb ?? null) : null;

  return (
    <DialogPrimitive.Root open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogPrimitive.Portal>
      <DialogPrimitive.Content
        aria-describedby={undefined}
        data-viewer=""
        className="fixed inset-0 z-[var(--z-modal,50)] flex flex-col text-white outline-none"
        // Échap ferme d'abord le menu de téléchargement, puis la visionneuse
        onEscapeKeyDown={(e) => { if (menu) { e.preventDefault(); setMenu(false); } }}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") { e.preventDefault(); step(1); }
          if (e.key === "ArrowLeft") { e.preventDefault(); step(-1); }
        }}
        onCloseAutoFocus={(e) => {
          const id = lastId.current;
          const back = (id && returnFocus ? returnFocus(id) : null) ?? (opener.current?.isConnected ? opener.current : null);
          if (back) { e.preventDefault(); back.focus({ preventScroll: true }); }
        }}
      >
        {/* Fond NOIR plein (lot 15) : l'interface dessous ne transparaît plus ; il ne s'efface qu'en glissant vers le bas */}
        <motion.div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-[#000]" style={{ opacity: backdrop }} />
        {/* En-tête NOIR opaque ; zone de la barre d'état (mode installé) comprise. */}
        <div data-viewer-header className="relative z-10 flex min-w-0 shrink-0 items-center gap-1 bg-[#000] px-2 pt-[max(0.5rem,env(safe-area-inset-top))] pb-1 pl-[max(0.5rem,env(safe-area-inset-left))] pr-[max(0.5rem,env(safe-area-inset-right))]">
          <div className="flex min-w-0 flex-1 flex-col pl-1">
            {/* « ‹ n / N › » à côté : titre sur 2 lignes au plus (n° de poteau lisible), seul le titre se tronque, jamais les boutons */}
            <DialogPrimitive.Title className={cn("min-w-0 pr-0 text-base font-semibold text-white", many ? "line-clamp-2 leading-snug break-words" : "truncate")} title={heading}>{heading}</DialogPrimitive.Title>
            {noun === "document" && item ? <span className="min-w-0 truncate text-sm text-white/75" data-testid="viewer-filename" title={item.name}>{item.name}</span> : null}
          </div>
          {many ? (
            // Partout (lot 15 bis) : « ‹ 2 / 5 › » dans l'en-tête, cibles de 44 px ; ESPACE de 20 px (mr-4 + gap-1)
            // avant télécharger / fermer, pour ne pas fermer en voulant passer au suivant
            <div className="mr-4 flex shrink-0 items-center" data-testid="viewer-nav">
              <NavButton btnRef={prevBtn} dir={-1} label={prevLabel} hidden={!canPrev} onClick={() => step(-1)} className={iconBtn} />
              {/* Largeur fixe pour le plus long « n / N » : passer de 9 à 10 ne déplace rien */}
              <span className="tabular-nums min-w-[3.25rem] text-center text-sm font-medium text-white" style={{ width: `${2 * String(items.length).length + 3}ch` }} data-testid="viewer-position">{position}</span>
              <NavButton btnRef={nextBtn} dir={1} label={nextLabel} hidden={!canNext} onClick={() => step(1)} className={iconBtn} />
            </div>
          ) : null}
          {item?.deletable && onDelete ? (
            <button type="button" className={iconBtn} aria-label={`Supprimer ${le}`} title={`Supprimer ${le}`} onClick={() => void doDelete()}>
              <Trash2Icon className="size-5" aria-hidden="true" />
            </button>
          ) : null}
          {items.length > 1 ? (
            // Menu léger (pas de Popover : paquet initial inchangé) ; Échap le ferme sans fermer la visionneuse
            <div className="relative">
              <button type="button" className={cn(iconBtn, menu && "bg-white/15")} aria-label="Télécharger" title="Télécharger" aria-expanded={menu} aria-haspopup="true"
                onClick={() => { const o = !menu; setMenu(o); if (o && all.state === "idle") void prepareAll(); }}>
                <DownloadIcon className="size-5" aria-hidden="true" />
              </button>
              {menu ? (
                <>
                  <div className="fixed inset-0 z-[55]" aria-hidden="true" onPointerDown={() => setMenu(false)} />
                  <div className="absolute top-full right-0 z-[60] mt-1 flex w-60 flex-col rounded-lg border bg-popover p-1 text-popover-foreground shadow-lg" data-testid="download-menu">
                    <button type="button" onClick={downloadCurrent} autoFocus className="flex min-h-12 items-center gap-2 rounded-md px-3 text-left text-base font-medium hover:bg-hover active:bg-active">
                      {ready ? <DownloadIcon className="size-4" aria-hidden="true" /> : <Loader2Icon className="size-4 animate-spin" aria-hidden="true" />}
                      {noun === "photo" ? "Cette photo" : "Ce document"}
                    </button>
                    <button type="button" onClick={() => void downloadAll()} className="flex min-h-12 items-center gap-2 rounded-md px-3 text-left text-base font-medium hover:bg-hover active:bg-active">
                      {all.state === "loading" ? <Loader2Icon className="size-4 animate-spin" aria-hidden="true" /> : <DownloadIcon className="size-4" aria-hidden="true" />}
                      Tous ({items.length})
                    </button>
                  </div>
                </>
              ) : null}
            </div>
          ) : (
            <button type="button" className={iconBtn} aria-label={`Télécharger ${le}`} title={`Télécharger ${le}`} onClick={downloadCurrent}>
              {ready ? <DownloadIcon className="size-5" aria-hidden="true" /> : <Loader2Icon className="size-5 animate-spin" aria-hidden="true" />}
            </button>
          )}
          <DialogPrimitive.Close className={iconBtn} aria-label="Fermer" title="Fermer">
            <XIcon className="size-5" aria-hidden="true" />
          </DialogPrimitive.Close>
        </div>
        {msg || data?.error ? (
          <p role="alert" className="relative z-10 bg-[#000] px-3 text-sm text-white">
            {msg ?? `${Noun} indisponible pour le moment. Réessayez plus tard.`}
          </p>
        ) : null}

        <div
          className={cn(
            "relative flex min-h-0 min-w-0 flex-1 pr-[max(0.5rem,env(safe-area-inset-right))] pb-[max(0.5rem,env(safe-area-inset-bottom))] pl-[max(0.5rem,env(safe-area-inset-left))]",
            kind === "image" ? "touch-none items-center justify-center overflow-hidden"
              // PDF zoomé : déplacement dans les deux sens ; sinon vertical au navigateur, horizontal = changer de fichier
              : cn(pdfZoom > 1.02 ? "touch-pan-x touch-pan-y" : "touch-pan-y", "overflow-auto overscroll-contain"),
          )}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          data-testid="viewer-stage"
          data-kind={item ? kind : undefined}
        >
          <AnimatePresence initial={false} mode="popLayout" custom={direction}>
            {!item ? null : kind === "image" && imgSrc ? (
              <motion.div key={item.id} className="flex max-h-full max-w-full items-center justify-center"
                initial={swiped ? { opacity: 0, x: enterX } : false}
                animate={{ opacity: 1, x: 0, transition: spring.slow }}
                exit={{ opacity: 0, transition: spring.moderate.exit }}>
                <motion.img
                  layoutId={layoutId}
                  src={imgSrc}
                  alt={heading}
                  draggable={false}
                  drag
                  dragDirectionLock={!zoomed}
                  dragElastic={zoomed ? 0.15 : 0.9}
                  dragMomentum={zoomed}
                  onDragEnd={onDragEnd}
                  style={{ x, y, scale }}
                  transition={spring.slow}
                  className="block h-auto max-h-[calc(100dvh-5rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] w-auto max-w-full select-none rounded-sm object-contain"
                />
              </motion.div>
            ) : !data ? (
              <Loader2Icon key="loading" className="m-auto size-7 animate-spin text-white/80" aria-label={`Chargement ${noun === "photo" ? "de la photo" : "du document"}`} />
            ) : (
              <motion.div key={item.id} className="flex min-h-full w-full justify-center"
                initial={swiped ? { opacity: 0, x: enterX } : false}
                animate={{ opacity: 1, x: 0, transition: spring.slow }}
                exit={{ opacity: 0, transition: spring.moderate.exit }}>
                {kind === "pdf" && data.view ? (
                  <Suspense fallback={<Loader2Icon className="m-auto size-7 animate-spin text-white/80" aria-label="Chargement du document" />}>
                    <PdfView blob={data.view} zoom={pdfZoom} label={heading} />
                  </Suspense>
                ) : kind === "text" && data.view ? (
                  <TextView blob={data.view} name={item.name} />
                ) : (
                  <Unavailable name={item.name} ready={ready} onDownload={downloadCurrent} />
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

      </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

/** Précédent / suivant : masqué (pas grisé) quand il n'y a rien de ce côté, la place reste réservée. */
function NavButton({ dir, label, hidden, onClick, className, btnRef }: {
  dir: -1 | 1; label: string; hidden: boolean; onClick: () => void; className: string; btnRef: Ref<HTMLButtonElement>;
}) {
  const Icon = dir < 0 ? ChevronLeftIcon : ChevronRightIcon;
  return (
    <button ref={btnRef} type="button" onClick={onClick} aria-label={label} title={label}
      aria-hidden={hidden || undefined} tabIndex={hidden ? -1 : undefined} className={cn(className, hidden && "invisible")}>
      <Icon className="size-6" aria-hidden="true" />
    </button>
  );
}

function TextView({ blob, name }: { blob: Blob; name: string }) {
  const [t, setT] = useState<{ text: string; truncated: boolean } | null>(null);
  useEffect(() => { let alive = true; void blob.text().then((raw) => { if (alive) setT(formatText(raw, name)); }); return () => { alive = false; }; }, [blob, name]);
  if (!t) return <Loader2Icon className="m-auto size-7 animate-spin text-white/80" aria-label="Chargement du document" />;
  return (
    <div className="my-2 w-full max-w-3xl self-start rounded-md bg-card text-foreground shadow-lg">
      <pre className="overflow-x-auto p-3 text-sm leading-relaxed [font-family:ui-monospace,Menlo,Consolas,monospace]" data-testid="viewer-text">{t.text}</pre>
      {t.truncated ? <p className="border-t border-border px-3 py-2 text-sm text-muted-foreground">Fichier long : début affiché. Téléchargez-le pour la suite.</p> : null}
    </div>
  );
}

function Unavailable({ name, ready, onDownload }: { name: string; ready: boolean; onDownload: () => void }) {
  return (
    // À même le fond encre de la visionneuse, sans carte (lot 5)
    <div className="m-auto flex w-full max-w-sm flex-col items-center gap-3 p-6 text-center text-white" data-testid="viewer-unavailable">
      <FileIcon className="size-10 text-white/75" aria-hidden="true" />
      <p className="text-base font-semibold">Aperçu indisponible</p>
      <p className="max-w-full text-sm break-words text-white/75">{name}</p>
      <Button variant="secondary" onClick={onDownload} disabled={!ready}>
        {ready ? <DownloadIcon aria-hidden="true" /> : <Loader2Icon className="animate-spin" aria-hidden="true" />}Télécharger le fichier
      </Button>
    </div>
  );
}
