import { SecondaryButton } from "@/components/app/secondary-button";
/**
 * Composants des photos par ligne (port de l'interface de front/ line-photos) :
 * bouton appareil photo avec compteur, choix Avant / Après (photo ou galerie,
 * « (4/4) » quand le type est plein), vignettes groupées par type avec
 * indicateur « en attente d'envoi », visionneuse (précédent / suivant, glisser,
 * flèches du clavier, Échap) avec suppression selon les règles.
 */
import { IconAction } from "@/components/app/icon-action";
import { Camera, Clock, ImageIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Sheet } from "@/components/app/sheet";
import { MAX_PER_TYPE } from "@/lib/logic/photo-queue";
import { getGpsDetailed, typeLabel, type GpsPosition, type PhotoOrigin } from "@/lib/logic/photo-watermark";
import { linePhotos, thumbPathOf, useLinePhotos, type LinePhoto, type PhotoType } from "./line-photos-store";
import { TYPO } from "@/lib/typo";
import { fetchBlob } from "@/lib/file-delivery";
import { LazyViewer } from "@/features/viewer/viewer-lazy";
import { rememberOpener, type ViewerItem } from "@/features/viewer/viewer-types";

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
        <SecondaryButton
          key={type}
          leadingIcon={from === "camera" ? Camera : ImageIcon}
          aria-label={`${from === "camera" ? "Prendre une photo" : "Importer une photo"} : ${typeLabel(type)}${full ? ` (${MAX_PER_TYPE}/${MAX_PER_TYPE})` : ""}`}
          disabled={full}
          onClick={() => pick(type, from)}
        >
          {typeLabel(type)}
          {full ? ` (${MAX_PER_TYPE}/${MAX_PER_TYPE})` : ""}
        </SecondaryButton>
      );
    });

  return (
    <>
      <span className="relative inline-flex">
        <IconAction icon={Camera} label={`${label}${photos.length ? ` (${photos.length})` : ""}`} onClick={() => void openSheet()} />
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
            <span className="w-12 shrink-0 text-sm font-medium text-muted-foreground">{typeLabel(type)}</span>
            <div className="flex flex-wrap gap-1.5">
              {group.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={(e) => {
                    rememberOpener(e.currentTarget);
                    setViewer(p.id);
                  }}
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
      {/* Visionneuse UNIQUE (reprise de kertec.fr, 08/12/2026), toujours montée : fermeture animée,
          focus rendu à la vignette touchée. Supprimer : seulement si linePhotos.canDelete (jamais
          sur un bon envoyé ou signé). */}
      <LazyViewer
        open={viewer !== null}
        items={photoViewerItems(photos)}
        startId={viewer}
        title="Photos de la ligne"
        noun="photo"
        zipName="photos-de-la-ligne"
        onClose={() => setViewer(null)}
        onDelete={async (it) => {
          const p = photos.find((x) => x.id === it.id);
          if (!p) return null;
          return (await linePhotos.remove(p)) ? null : "Suppression impossible pour le moment. Réessayez plus tard.";
        }}
      />
    </div>
  );
}

/** Photos d'une ligne -> éléments de la visionneuse (original : blob local, sinon URL signée lue par fetch). */
function photoViewerItems(list: LinePhoto[]): ViewerItem[] {
  return list.map((p, i) => {
    const libelle = `${typeLabel(p.type)}${p.watermark?.[1] ? ` · ${p.watermark[1]}` : ""}`;
    return {
      id: p.id,
      name: `photo-${typeLabel(p.type).toLowerCase()}-${i + 1}.jpg`,
      title: libelle,
      thumb: p.localThumb ?? linePhotos.cachedUrl(thumbPathOf(p.storage_path)) ?? null,
      deletable: linePhotos.canDelete(p),
      load: async () => {
        if (p.pending) {
          const local = await linePhotos.pendingBlob(p.id);
          if (local) return local;
        }
        const urls = await linePhotos.urlsFor([p.storage_path]).catch(() => ({}) as Record<string, string>);
        return fetchBlob(urls[p.storage_path]);
      },
    };
  });
}
