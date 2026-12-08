/**
 * Composants des photos par ligne (port de l'interface de front/ line-photos) :
 * bouton appareil photo avec compteur, choix Avant / Après (photo ou galerie,
 * « (4/4) » quand le type est plein), vignettes groupées par type avec
 * indicateur « en attente d'envoi », visionneuse (précédent / suivant, glisser,
 * flèches du clavier, Échap) avec suppression selon les règles.
 */
import { Camera, ChevronLeft, ChevronRight, Clock, ImageIcon, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { confirm } from "@/components/app/confirm";
import { Sheet } from "@/components/app/sheet";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { MAX_PER_TYPE } from "@/lib/logic/photo-queue";
import { getGpsDetailed, typeLabel, type GpsPosition, type PhotoOrigin } from "@/lib/logic/photo-watermark";
import { linePhotos, thumbPathOf, useLinePhotos, type LinePhoto, type PhotoType } from "./line-photos-store";
import { TYPO } from "@/lib/typo";

const TYPES: PhotoType[] = ["avant", "apres"];

interface Target {
  ligneId: string | number;
  tourId: string | number;
}

/** Fiche d'aide « position refusée » : une seule fois par session (page ouverte). */
let geoHelpShown = false;
const geoHelpListeners = new Set<() => void>();
function showGeoHelp() {
  if (geoHelpShown) return;
  geoHelpShown = true;
  geoHelpListeners.forEach((l) => l());
}

/** Autorisation déjà refusée ? (permissions.query là où l'API existe). */
async function geolocationDenied(): Promise<boolean> {
  try {
    const st = await navigator.permissions?.query({ name: "geolocation" as PermissionName });
    return st?.state === "denied";
  } catch {
    return false;
  }
}

/** Comment réactiver la localisation (iPhone/Safari, Android/Chrome, ordinateur). Ne bloque jamais la photo. */
export function GeoHelpSheet() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const l = () => setOpen(true);
    geoHelpListeners.add(l);
    return () => void geoHelpListeners.delete(l);
  }, []);
  return (
    <Sheet open={open} onOpenChange={setOpen} title="Position non autorisée" description="La photo est enregistrée sans lieu. Pour inscrire le lieu sur les prochaines photos, autorisez la position :">
      <ul className="flex flex-col gap-3 pb-2 text-sm">
        <li>
          <strong className="font-semibold">iPhone (Safari)</strong> : Réglages → Confidentialité et sécurité → Service de localisation → Sites web Safari → « Lorsque l'app est active ». Puis, sur cette page, « aA » → Réglages du site web → Position → Autoriser.
        </li>
        <li>
          <strong className="font-semibold">Android (Chrome)</strong> : touchez l'icône à gauche de l'adresse → Autorisations → Position → Autoriser.
        </li>
        <li>
          <strong className="font-semibold">Ordinateur</strong> : cliquez l'icône à gauche de l'adresse → Position → Autoriser, puis rechargez la page.
        </li>
      </ul>
    </Sheet>
  );
}

/** Bouton « Photos » d'une ligne. `ensure` matérialise la ligne brouillon. */
export function PhotoButton({ target, ensure, label }: { target: Target | null; ensure?: () => Promise<Target | null>; label: string }) {
  const photos = useLinePhotos(target?.ligneId ?? null);
  const [open, setOpen] = useState(false);
  const [resolved, setResolved] = useState<Target | null>(null);
  const gps = useRef<Promise<GpsPosition | null> | null>(null);
  const origin = useRef<PhotoOrigin>("camera");
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const chosen = useRef<PhotoType>("avant");
  const t = target ?? resolved;

  const openSheet = async () => {
    let tt = t;
    if (!tt && ensure) tt = await ensure();
    if (!tt) return;
    setResolved(tt);
    setOpen(true);
  };

  const pick = (type: PhotoType, from: PhotoOrigin) => {
    chosen.current = type;
    origin.current = from;
    const input = from === "import" ? gallery.current : camera.current;
    if (!input) return;
    if (from === "camera") {
      // Sur le geste : demande d'autorisation si elle n'est pas encore donnée.
      const req = getGpsDetailed();
      gps.current = req.then((r) => r.pos);
      void Promise.all([req, geolocationDenied()]).then(([r, denied]) => (r.denied || denied) && showGeoHelp());
    } else gps.current = null; // import : jamais de position du navigateur
    input.value = "";
    input.click(); // dans le geste utilisateur (exigence iOS)
    setOpen(false);
  };

  const onFile = (input: HTMLInputElement, from: PhotoOrigin) => {
    const file = input.files?.[0];
    if (file && t) void linePhotos.add(file, { ...t, type: chosen.current }, { origin: from, gps: from === "camera" ? gps.current : null });
  };

  const typeButtons = (from: PhotoOrigin) =>
    TYPES.map((type) => {
      const full = t ? !linePhotos.canAdd(t.ligneId, type) : false;
      return (
        <Button
          key={type}
          variant="secondary"
          leadingIcon={from === "camera" ? Camera : ImageIcon}
          aria-label={`${from === "camera" ? "Prendre une photo" : "Importer une photo"} : ${typeLabel(type)}${full ? ` (${MAX_PER_TYPE}/${MAX_PER_TYPE})` : ""}`}
          disabled={full}
          onClick={() => pick(type, from)}
        >
          {typeLabel(type)}
          {full ? ` (${MAX_PER_TYPE}/${MAX_PER_TYPE})` : ""}
        </Button>
      );
    });

  return (
    <>
      <span className="relative inline-flex">
        <Button variant="ghost" size="icon" aria-label={`${label}${photos.length ? ` (${photos.length})` : ""}`} onClick={() => void openSheet()}>
          <Camera />
        </Button>
        {photos.length > 0 && (
          <span aria-hidden="true" className="pointer-events-none absolute -top-1 -right-1 flex size-4 items-center justify-center rounded-full bg-brand text-[10px] font-semibold text-brand-foreground">
            {photos.length}
          </span>
        )}
      </span>
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => onFile(e.currentTarget, "camera")} data-testid="photo-input-camera" />
      <input ref={gallery} type="file" accept="image/*" hidden onChange={(e) => onFile(e.currentTarget, "import")} data-testid="photo-input-gallery" />
      <Sheet open={open} onOpenChange={setOpen} title="Photo" description="Avant ou après le chargement ?">
        <section aria-labelledby="photo-prendre" className="flex flex-col gap-2">
          <h3 id="photo-prendre" className={TYPO.titreCarte}>
            Prendre une photo
          </h3>
          <div className="grid grid-cols-2 gap-2">{typeButtons("camera")}</div>
          <p className="text-sm text-muted-foreground">La position est demandée pour inscrire le lieu sur la photo, avec la date et l'heure.</p>
        </section>
        <section aria-labelledby="photo-importer" className="flex flex-col gap-2 pb-2">
          <h3 id="photo-importer" className={TYPO.titreCarte}>
            Importer
          </h3>
          <div className="grid grid-cols-2 gap-2">{typeButtons("import")}</div>
          <p className="text-sm text-muted-foreground">Seules la date et la position contenues dans la photo sont inscrites.</p>
        </section>
      </Sheet>
    </>
  );
}

/** Vignettes d'une ligne, groupées Avant / Après. */
export function PhotoStrip({ ligneId }: { ligneId: string | number | null }) {
  const photos = useLinePhotos(ligneId);
  const [viewer, setViewer] = useState<string | null>(null);
  const [, force] = useState(0);
  useEffect(() => {
    const remote = photos.filter((p) => !p.localThumb).map((p) => thumbPathOf(p.storage_path));
    if (remote.length) void linePhotos.urlsFor(remote).then(() => force((n) => n + 1));
  }, [photos]);
  if (!photos.length) return null;
  return (
    <div className="flex flex-col gap-2">
      {TYPES.map((type) => {
        const group = photos.filter((p) => p.type === type);
        if (!group.length) return null;
        return (
          <div key={type} className="flex items-center gap-2">
            <span className="w-12 shrink-0 text-xs font-medium text-muted-foreground">{typeLabel(type)}</span>
            <div className="flex flex-wrap gap-1.5">
              {group.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setViewer(p.id)}
                  aria-label={`Photo ${typeLabel(type).toLowerCase()}${p.watermark?.[1] ? ` · ${p.watermark[1]}` : ""}${p.pending ? " (en attente d'envoi)" : ""}`}
                  className="relative size-14 overflow-hidden rounded-md border bg-muted outline-none focus-visible:ring-1 focus-visible:ring-[color:var(--focus-ring)]"
                >
                  <img alt="" decoding="async" loading="lazy" src={p.localThumb ?? linePhotos.cachedUrl(thumbPathOf(p.storage_path))} className="size-full object-cover" />
                  {p.pending && (
                    <span className="absolute right-0.5 bottom-0.5 rounded-full bg-background/90 p-0.5" title="En attente d'envoi">
                      <Clock className="size-3" aria-hidden="true" />
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
        );
      })}
      {viewer && <PhotoViewer list={photos} startId={viewer} onClose={() => setViewer(null)} />}
    </div>
  );
}

function PhotoViewer({ list, startId, onClose }: { list: LinePhoto[]; startId: string; onClose: () => void }) {
  const [idx, setIdx] = useState(() => Math.max(0, list.findIndex((p) => p.id === startId)));
  const [, force] = useState(0);
  const x0 = useRef<{ x: number; y: number } | null>(null);
  const p = list[Math.min(idx, list.length - 1)];

  useEffect(() => {
    const remote = list.filter((q) => !q.localFull).map((q) => q.storage_path);
    if (remote.length) void linePhotos.urlsFor(remote).then(() => force((n) => n + 1));
  }, [list]);

  useEffect(() => {
    if (!list.length) onClose();
  }, [list.length, onClose]);

  if (!p) return null;
  const step = (d: number) => setIdx((i) => Math.min(Math.max(i + d, 0), list.length - 1));
  const src = p.localFull ?? linePhotos.cachedUrl(p.storage_path) ?? p.localThumb ?? linePhotos.cachedUrl(thumbPathOf(p.storage_path));

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        size="xl"
        className="flex h-[min(92dvh,52rem)] flex-col gap-3"
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") step(-1);
          else if (e.key === "ArrowRight") step(1);
        }}
      >
        <DialogHeader>
          <DialogTitle>
            {typeLabel(p.type)} · {idx + 1}/{list.length}
            {p.pending ? " · en attente" : ""}
          </DialogTitle>
          <DialogDescription className="sr-only">Photo de la ligne de marchandise</DialogDescription>
        </DialogHeader>
        <div
          className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-lg bg-black"
          onTouchStart={(e) => (x0.current = { x: e.touches[0]!.clientX, y: e.touches[0]!.clientY })}
          onTouchEnd={(e) => {
            if (!x0.current) return;
            const dx = e.changedTouches[0]!.clientX - x0.current.x;
            const dy = e.changedTouches[0]!.clientY - x0.current.y;
            x0.current = null;
            if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) step(dx < 0 ? 1 : -1);
          }}
        >
          {src && <img src={src} alt={`Photo ${typeLabel(p.type).toLowerCase()}`} className="max-h-full max-w-full object-contain" />}
        </div>
        <div className="flex items-center justify-between gap-2">
          <Button variant="secondary" size="icon" aria-label="Photo précédente" disabled={idx === 0} onClick={() => step(-1)}>
            <ChevronLeft />
          </Button>
          {linePhotos.canDelete(p) && (
            <Button
              variant="destructive"
              className="text-destructive"
              leadingIcon={Trash2}
              onClick={async () => {
                if (!(await confirm({ title: "Supprimer cette photo ?", confirmLabel: "Supprimer", destructive: true }))) return;
                if (await linePhotos.remove(p)) setIdx((i) => Math.max(0, Math.min(i, list.length - 2)));
              }}
            >
              Supprimer
            </Button>
          )}
          <Button variant="secondary" size="icon" aria-label="Photo suivante" disabled={idx >= list.length - 1} onClick={() => step(1)}>
            <ChevronRight />
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
