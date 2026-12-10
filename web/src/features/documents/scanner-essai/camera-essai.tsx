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
import { SecondaryButton } from "@/components/app/secondary-button";
import { toJpegBlob } from "@/lib/logic/photo-watermark";
import type { SorteFichier } from "./index";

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
            <div className="grid grid-cols-2 gap-2">
              <SecondaryButton leadingIcon={Images} onClick={() => onFichier("photos")}>
                Photothèque
              </SecondaryButton>
              <SecondaryButton leadingIcon={FileText} onClick={() => onFichier("fichiers")}>
                Fichiers
              </SecondaryButton>
            </div>
            <div className={etat === "pret" && lampeDispo ? "grid grid-cols-3 gap-2" : "grid grid-cols-2 gap-2"}>
              <SecondaryButton leadingIcon={X} onClick={onFermer}>
                Fermer
              </SecondaryButton>
              {etat === "pret" && lampeDispo && (
                <SecondaryButton leadingIcon={lampe ? FlashlightOff : Flashlight} aria-pressed={lampe} onClick={() => void basculerLampe()}>
                  Lampe
                </SecondaryButton>
              )}
              <BrandButton leadingIcon={Camera} loading={occupe} disabled={etat !== "pret"} onClick={() => void declencher()}>
                Photo
              </BrandButton>
            </div>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
