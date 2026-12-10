/**
 * PRISE DE VUE DANS LA PAGE (essai, Manu 10/12/2026 : « la prise de photo ne permet pas de mettre
 * le flash », « C'etait pour la photo des docs ! »). Caméra arrière (getUserMedia) ; bouton
 * « Lampe » seulement si l'appareil annonce la capacité « torch » (sinon une ligne discrète :
 * « Lampe non disponible sur cet appareil »).
 * Toujours visibles (Manu 10/12/2026 : « remplacé me revoie sur l'apapreil photo ») : « Photothèque »
 * (image existante) et « Fichiers » (PDF), qui ouvrent le sélecteur d'iOS dans le geste de
 * l'utilisateur. Caméra refusée ou absente : message en français, ces deux boutons restent.
 */
import { Camera, FileText, Flashlight, FlashlightOff, Images, X } from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { useEffect, useRef, useState } from "react";
import { BrandButton } from "@/components/app/brand-button";
import { InfoPopover } from "@/components/app/info-popover";
import { SecondaryButton } from "@/components/app/secondary-button";
import { toJpegBlob } from "@/lib/logic/photo-watermark";
import { CROIX, type SorteFichier } from "./index";

/** Bouton icône seule : 56 px (cible ≥ 48 px), icône 24 px. */
const ICONE = "size-14 p-0 [&_svg]:!size-6";
type Etat = "ouverture" | "pret" | "refusee" | "indisponible";

/** « torch » : capacité de la caméra (spécification Image Capture), absente des types du DOM. */
type PisteLampe = Omit<MediaStreamTrack, "getCapabilities"> & { getCapabilities?: () => { torch?: boolean } };

export default function CameraEssai({ onPhoto, onFichier, onFermer }: { onPhoto: (f: File) => void; onFichier: (sorte: SorteFichier) => void; onFermer: () => void }) {
  const video = useRef<HTMLVideoElement | null>(null);
  const flux = useRef<MediaStream | null>(null);
  const [etat, setEtat] = useState<Etat>("ouverture");
  const [lampeDispo, setLampeDispo] = useState(false);
  const [lampe, setLampe] = useState(false);
  const [occupe, setOccupe] = useState(false);

  useEffect(() => {
    let vivant = true;
    void (async () => {
      if (!navigator.mediaDevices?.getUserMedia) return setEtat("indisponible");
      try {
        const s = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: "environment" }, width: { ideal: 3840 }, height: { ideal: 2160 } },
        });
        if (!vivant) return s.getTracks().forEach((t) => t.stop());
        flux.current = s;
        if (video.current) {
          video.current.srcObject = s;
          await video.current.play().catch(() => undefined);
        }
        const piste = s.getVideoTracks()[0] as PisteLampe | undefined;
        setLampeDispo(!!piste?.getCapabilities?.().torch);
        setEtat("pret");
      } catch (e) {
        if (vivant) setEtat((e as { name?: string } | null)?.name === "NotAllowedError" ? "refusee" : "indisponible");
      }
    })();
    return () => {
      vivant = false;
      flux.current?.getTracks().forEach((t) => t.stop());
      flux.current = null;
    };
  }, []);

  const basculerLampe = async () => {
    const piste = flux.current?.getVideoTracks()[0];
    if (!piste) return;
    try {
      await piste.applyConstraints({ advanced: [{ torch: !lampe } as MediaTrackConstraintSet] });
      setLampe(!lampe);
    } catch {
      setLampeDispo(false);
    }
  };

  const declencher = async () => {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    setOccupe(true);
    try {
      const c = document.createElement("canvas");
      c.width = v.videoWidth;
      c.height = v.videoHeight;
      c.getContext("2d")?.drawImage(v, 0, 0);
      const blob = await toJpegBlob(c, 0.92);
      onPhoto(new File([blob], `document-${Date.now()}.jpg`, { type: "image/jpeg" }));
    } finally {
      setOccupe(false);
    }
  };

  return (
    <DialogPrimitive.Root open onOpenChange={(o) => !o && onFermer()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content data-outil-metier="camera-essai" aria-describedby={undefined} className="fixed inset-0 z-[var(--z-modal,50)] flex flex-col bg-background outline-none">
          <DialogPrimitive.Title className="sr-only">Photographier le document</DialogPrimitive.Title>
          <div className="relative min-h-0 flex-1 overflow-hidden bg-[#000] pt-[env(safe-area-inset-top)]">
            <video ref={video} playsInline muted autoPlay aria-hidden="true" className="absolute inset-0 size-full object-contain" />
            {etat !== "pret" && (
              <p role="status" className="absolute inset-0 flex items-center justify-center px-6 text-center text-sm text-white">
                {etat === "ouverture"
                  ? "Ouverture de la caméra…"
                  : etat === "refusee"
                    ? "Accès à la caméra refusé : autorisez-le dans les réglages de l'iPhone, ou choisissez une photo ou un fichier."
                    : "Caméra indisponible dans l'appli : choisissez une photo ou un fichier."}
              </p>
            )}
          </div>
          <div className="flex shrink-0 flex-col gap-2 border-t bg-surface-3 px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            {etat === "pret" && !lampeDispo && <p className="text-sm text-muted-foreground">Lampe non disponible sur cet appareil</p>}
            {/* Icônes seules (Manu 10/12/2026 : « pas besoin d'ecrir phototeque fichier /// au pire met
                un i ») : noms conservés pour les lecteurs d'écran et au survol, légende dans le « i ». */}
            <div className="flex items-center justify-center gap-3">
              <SecondaryButton aria-label="Photothèque" title="Photothèque" className={ICONE} onClick={() => onFichier("photos")}>
                <Images aria-hidden="true" />
              </SecondaryButton>
              <SecondaryButton aria-label="Fichiers" title="Fichiers" className={ICONE} onClick={() => onFichier("fichiers")}>
                <FileText aria-hidden="true" />
              </SecondaryButton>
              {etat === "pret" && lampeDispo &&
                // Allumée : bouton de marque (contour) + lampe pleine ; éteinte : lampe barrée (pas que la couleur).
                (lampe ? (
                  <BrandButton aria-label="Lampe" title="Lampe allumée" aria-pressed className={ICONE} onClick={() => void basculerLampe()}>
                    <Flashlight aria-hidden="true" />
                  </BrandButton>
                ) : (
                  <SecondaryButton aria-label="Lampe" title="Lampe éteinte" aria-pressed={false} className={ICONE} onClick={() => void basculerLampe()}>
                    <FlashlightOff aria-hidden="true" />
                  </SecondaryButton>
                ))}
              <BrandButton aria-label="Photo" title="Photo" loading={occupe} disabled={etat !== "pret"} className="size-16 rounded-full p-0 [&_svg]:!size-7" onClick={() => void declencher()}>
                <Camera aria-hidden="true" />
              </BrandButton>
              <InfoPopover label="boutons de la prise de vue" side="top">
                <ul className="flex flex-col gap-2 text-sm">
                  <li className="flex items-center gap-2"><Images className="size-5 shrink-0" aria-hidden="true" />Photothèque : choisir une photo existante</li>
                  <li className="flex items-center gap-2"><FileText className="size-5 shrink-0" aria-hidden="true" />Fichiers : choisir un PDF</li>
                  <li className="flex items-center gap-2"><Flashlight className="size-5 shrink-0" aria-hidden="true" />Lampe : allumer ou éteindre (si l'appareil le permet)</li>
                  <li className="flex items-center gap-2"><Camera className="size-5 shrink-0" aria-hidden="true" />Photo : prendre la photo</li>
                </ul>
              </InfoPopover>
            </div>
          </div>
          {/* Croix discrète en haut à droite (même style que la visionneuse), sous l'encoche. */}
          <DialogPrimitive.Close className={CROIX} aria-label="Fermer" title="Fermer">
            <X className="size-5" aria-hidden="true" />
          </DialogPrimitive.Close>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
