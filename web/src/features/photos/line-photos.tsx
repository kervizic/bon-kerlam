import { SecondaryButton } from "@/components/app/secondary-button";
/**
 * Composants des photos par ligne (port de l'interface de front/ line-photos) :
 * bouton appareil photo avec compteur, choix Avant / Après (photo ou galerie,
 * « (4/4) » quand le type est plein), vignettes groupées par type avec
 * indicateur « en attente d'envoi », visionneuse (précédent / suivant, glisser,
 * flèches du clavier, Échap) avec suppression selon les règles.
 *
 * POSITION (Manu 09/12/2026, aligné sur KERTEC) : à la première photo de la page ouverte, la
 * position est demandée au toucher de « Avant » / « Après », AVANT d'ouvrir l'appareil photo
 * (l'appareil plein écran empêchait l'invite de Safari). L'appareil s'ouvre après la réponse,
 * directement si le geste est encore actif, sinon par « Prendre la photo ». Une fois une position
 * obtenue, les photos suivantes ouvrent l'appareil tout de suite. Le panneau « Position non
 * autorisée » ne s'affiche que sur un refus réel (code 1), avec l'aide du seul appareil utilisé.
 */
import { IconAction } from "@/components/app/icon-action";
import { BrandButton } from "@/components/app/brand-button";
import { Camera, Clock, ImageIcon, Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Sheet } from "@/components/app/sheet";
import { MAX_PER_TYPE } from "@/lib/logic/photo-queue";
import { getGps, typeLabel, type GpsPosition, type PhotoOrigin } from "@/lib/logic/photo-watermark";
import { aideRefusIci, demanderPosition, messageEchecPosition, positionObtenue, type GeoEchec } from "@/lib/logic/geoloc";
import { notifyInfo } from "@/lib/notify";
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

/** Étape de la prise quand la position n'est pas encore obtenue dans la page. */
type Etape = { type: PhotoType; statut: "attente" } | { type: PhotoType; statut: "pret"; echec?: GeoEchec } | { type: PhotoType; statut: "refus" };

/** Le toucher qui a lancé la demande permet-il encore d'ouvrir l'appareil photo ? */
function gesteActif(): boolean {
  const ua = (navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation;
  return ua ? ua.isActive : true;
}

/** Bouton « Photos » d'une ligne. `ensure` matérialise la ligne brouillon. */
export function PhotoButton({ target, ensure, label }: { target: Target | null; ensure?: () => Promise<Target | null>; label: string }) {
  const photos = useLinePhotos(target?.ligneId ?? null);
  const [open, setOpen] = useState(false);
  const [resolved, setResolved] = useState<Target | null>(null);
  const [etape, setEtape] = useState<Etape | null>(null);
  const demande = useRef(0);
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
    demande.current++;
    setEtape(null);
    setOpen(true);
  };

  const fermer = (v: boolean) => {
    if (!v) demande.current++; // une réponse tardive n'ouvre plus l'appareil
    setOpen(v);
  };

  /** Ouvre l'appareil photo ou la galerie : DANS un geste utilisateur (exigence iOS). */
  const ouvrir = (from: PhotoOrigin) => {
    const input = from === "import" ? gallery.current : camera.current;
    if (!input) return;
    demande.current++;
    input.value = "";
    input.click();
    setOpen(false);
  };

  const pick = (type: PhotoType, from: PhotoOrigin) => {
    chosen.current = type;
    origin.current = from;
    if (from === "import") {
      gps.current = null; // import : jamais de position du navigateur
      return ouvrir("import");
    }
    if (positionObtenue()) {
      // Autorisation déjà donnée dans la page : position demandée dans le geste, appareil tout de suite.
      gps.current = getGps();
      return ouvrir("camera");
    }
    // Première photo : l'invite de position d'abord, l'appareil photo ensuite.
    const id = ++demande.current;
    const req = demanderPosition();
    gps.current = req.then((r) => (r.ok ? r.pos : null));
    setEtape({ type, statut: "attente" });
    void req.then((r) => {
      if (demande.current !== id) return; // fermé ou pris sans attendre
      if (!r.ok && r.raison === "refus") return setEtape({ type, statut: "refus" });
      if (gesteActif()) {
        ouvrir("camera");
        if (!r.ok) notifyInfo(messageEchecPosition(r.raison), "Photo sans lieu.");
      } else setEtape({ type, statut: "pret", echec: r.ok ? undefined : r.raison });
    });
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

  const aide = etape?.statut === "refus" ? aideRefusIci() : null;
  const titre = aide ? "Position non autorisée" : "Photo";
  const description = aide
    ? "La photo sera enregistrée sans lieu. Pour inscrire le lieu sur les prochaines photos, autorisez la position :"
    : etape
      ? `${typeLabel(etape.type)} : position pour inscrire le lieu sur la photo.`
      : "Avant ou après le chargement ?";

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
      <Sheet open={open} onOpenChange={fermer} title={titre} description={description}>
        {aide ? (
          <div className="flex flex-col gap-3 pb-2">
            <p className="text-sm font-semibold">{aide.appareil}</p>
            <ol className="flex list-decimal flex-col gap-2 pl-5 text-sm">
              {aide.etapes.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ol>
            <BrandButton leadingIcon={Camera} onClick={() => ouvrir("camera")}>
              Prendre la photo sans lieu
            </BrandButton>
          </div>
        ) : etape ? (
          <div className="flex flex-col gap-3 pb-2">
            {etape.statut === "attente" ? (
              <>
                <p role="status" className="flex items-center gap-2 text-[length:var(--fs-body)]">
                  <Loader2 aria-hidden="true" className="size-5 animate-spin text-muted-foreground" />
                  Recherche de la position…
                </p>
                <SecondaryButton leadingIcon={Camera} onClick={() => ouvrir("camera")}>
                  Prendre sans attendre
                </SecondaryButton>
              </>
            ) : (
              <>
                {etape.statut === "pret" && etape.echec && (
                  <p role="status" className="text-sm text-muted-foreground">
                    {messageEchecPosition(etape.echec)} La photo sera enregistrée sans lieu.
                  </p>
                )}
                <BrandButton leadingIcon={Camera} onClick={() => ouvrir("camera")}>
                  {`Prendre la photo : ${typeLabel(etape.type)}`}
                </BrandButton>
              </>
            )}
          </div>
        ) : (
          <>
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
          </>
        )}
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
