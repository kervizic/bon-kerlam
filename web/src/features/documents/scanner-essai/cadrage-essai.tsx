/**
 * ÉCRAN DE CADRAGE de l'essai (Manu 10/12/2026 : « Le truc pour cadrer n'est pas fou ... on ne
 * peut pas zoomer pour recadrer »). Plein écran (outil métier admis, comme la visionneuse) :
 * - quatre coins détectés par Scanic, posés aux bords si la détection échoue ou tarde ;
 * - chaque coin se déplace au doigt (cible de 48 px) avec une LOUPE au-dessus du doigt ;
 * - zoom à deux doigts, déplacement de l'image à un doigt ; pivot de 90° ;
 * - « Reprendre », « Pivoter », « Valider » toujours visibles en bas, en icônes seules (« i » = légende).
 * Rend l'image redressée (côté long ≤ 2 000 px, comme le scanner actuel) ; l'appelant la passe
 * ensuite dans le circuit actuel (rendu, JPEG, vignette, enregistrement, hors réseau).
 */
import { Check, Camera, RotateCw, X } from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { BrandButton } from "@/components/app/brand-button";
import { InfoPopover } from "@/components/app/info-popover";
import { SecondaryButton } from "@/components/app/secondary-button";
import { EXPORT_SIDE } from "@/lib/logic/doc-scanner";
import {
  borner, deplacer, NOMS_COINS, pivoterCoins, placeLoupe, quadValide, versEcran, versImage, vueAjustee, zoomer, type Pt, type Vue,
} from "@/lib/logic/scanner-essai";
import type { Format } from "@/lib/logic/format-document";
import { fileToImageData } from "../scanner-engine";
import { detecter, pivoterImage, redresser, type Etat } from "./moteur-scanic";
import { CROIX, ICONE } from "./index";

const LOUPE = 120;
const GROSSISSEMENT = 2.5;

/** Côté long ramené à `max` (même plafond que le scanner actuel). */
function plafonner(img: ImageData, max = EXPORT_SIDE): ImageData {
  const k = Math.min(1, max / Math.max(img.width, img.height));
  if (k === 1) return img;
  const src = document.createElement("canvas");
  src.width = img.width;
  src.height = img.height;
  src.getContext("2d")!.putImageData(img, 0, 0);
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(img.width * k));
  c.height = Math.max(1, Math.round(img.height * k));
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(src, 0, 0, c.width, c.height);
  return ctx.getImageData(0, 0, c.width, c.height);
}

export default function CadrageEssai({ file, format, onDone, onReprendre }: { file: File; format: Format; onDone: (img: ImageData | null) => void; onReprendre?: () => void }) {
  const [img, setImg] = useState<ImageData | null>(null);
  const [coins, setCoins] = useState<Pt[]>([]);
  /** null : détection en cours. */
  const [etat, setEtat] = useState<Etat | null>(null);
  const [confiance, setConfiance] = useState<number | null>(null);
  const [vue, setVue] = useState<Vue | null>(null);
  const [minK, setMinK] = useState(1);
  const [actif, setActif] = useState<number | null>(null);
  const [doigt, setDoigt] = useState<Pt | null>(null);
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [zoneW, setZoneW] = useState(0);
  const scene = useRef<HTMLDivElement | null>(null);
  const toile = useRef<HTMLCanvasElement | null>(null);
  const loupe = useRef<HTMLCanvasElement | null>(null);
  const pointeurs = useRef(new Map<number, Pt>());
  const fini = useRef(false);

  const finir = (r: ImageData | null) => {
    if (fini.current) return;
    fini.current = true;
    onDone(r);
  };

  // Lecture de la photo puis détection automatique (bornée dans le temps).
  useEffect(() => {
    let vivant = true;
    void (async () => {
      try {
        // Lecture bornée : jamais d'écran bloqué sur « Recherche des bords ».
        const data = await Promise.race([
          fileToImageData(file),
          new Promise<never>((_, ko) => setTimeout(() => ko(new Error("lecture")), 20_000)),
        ]);
        if (!vivant) return;
        setImg(data);
        const d = await detecter(data);
        if (!vivant) return;
        setCoins(d.coins);
        setEtat(d.etat);
        setConfiance(d.confiance);
      } catch {
        if (vivant) setErreur("Image illisible : reprenez la photo.");
      }
    })();
    return () => {
      vivant = false;
    };
  }, [file]);

  // Image dessinée une fois ; vue ajustée à la zone (et à chaque changement de taille).
  useEffect(() => {
    if (!img || !toile.current || !scene.current) return;
    toile.current.width = img.width;
    toile.current.height = img.height;
    toile.current.getContext("2d")?.putImageData(img, 0, 0);
    const el = scene.current;
    const ajuster = () => {
      const r = el.getBoundingClientRect();
      const v = vueAjustee(img.width, img.height, r.width, r.height);
      setVue(v);
      setMinK(v.k);
      setZoneW(r.width);
    };
    ajuster();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(ajuster) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, [img]);

  // Loupe : agrandissement autour du coin en cours de déplacement.
  useEffect(() => {
    const c = loupe.current;
    if (actif == null || !c || !toile.current || !vue) return;
    const p = coins[actif];
    if (!p) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const cote = LOUPE / (vue.k * GROSSISSEMENT);
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, LOUPE, LOUPE);
    ctx.drawImage(toile.current, p.x - cote / 2, p.y - cote / 2, cote, cote, 0, 0, LOUPE, LOUPE);
    ctx.strokeStyle = "#FD8008";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(LOUPE / 2, LOUPE / 2 - 14);
    ctx.lineTo(LOUPE / 2, LOUPE / 2 + 14);
    ctx.moveTo(LOUPE / 2 - 14, LOUPE / 2);
    ctx.lineTo(LOUPE / 2 + 14, LOUPE / 2);
    ctx.stroke();
  }, [actif, coins, vue]);

  const pointDans = (e: { clientX: number; clientY: number }): Pt => {
    const r = scene.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  // Coin : déplacé au doigt, loupe au-dessus.
  const saisirCoin = (i: number) => (e: RPointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!img || !vue) return;
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    setActif(i);
    setDoigt(pointDans(e));
    const bouger = (ev: PointerEvent) => {
      const p = pointDans(ev);
      setDoigt(p);
      setCoins((cs) => cs.map((c, j) => (j === i ? borner(versImage(p, vue), img.width, img.height) : c)));
    };
    const lacher = () => {
      setActif(null);
      setDoigt(null);
      el.removeEventListener("pointermove", bouger);
      el.removeEventListener("pointerup", lacher);
      el.removeEventListener("pointercancel", lacher);
    };
    el.addEventListener("pointermove", bouger);
    el.addEventListener("pointerup", lacher);
    el.addEventListener("pointercancel", lacher);
  };

  // Fond : un doigt déplace l'image, deux doigts zooment autour de leur milieu.
  const surFond = {
    onPointerDown: (e: RPointerEvent<HTMLDivElement>) => {
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        /* pointeur déjà relâché : on suit quand même ses déplacements */
      }
      pointeurs.current.set(e.pointerId, pointDans(e));
    },
    onPointerMove: (e: RPointerEvent<HTMLDivElement>) => {
      const avant = pointeurs.current.get(e.pointerId);
      if (!avant || !vue) return;
      const apres = pointDans(e);
      const autres = [...pointeurs.current.entries()].filter(([id]) => id !== e.pointerId).map(([, p]) => p);
      pointeurs.current.set(e.pointerId, apres);
      if (autres.length === 1) {
        const o = autres[0]!;
        const d0 = Math.hypot(avant.x - o.x, avant.y - o.y);
        const d1 = Math.hypot(apres.x - o.x, apres.y - o.y);
        if (d0 > 0) setVue((v) => (v ? zoomer(v, { x: (apres.x + o.x) / 2, y: (apres.y + o.y) / 2 }, d1 / d0, minK) : v));
      } else if (autres.length === 0) setVue((v) => (v ? deplacer(v, apres.x - avant.x, apres.y - avant.y) : v));
    },
    onPointerUp: (e: RPointerEvent<HTMLDivElement>) => void pointeurs.current.delete(e.pointerId),
    onPointerCancel: (e: RPointerEvent<HTMLDivElement>) => void pointeurs.current.delete(e.pointerId),
    onWheel: (e: React.WheelEvent<HTMLDivElement>) => {
      // Ordinateur : molette = zoom (même règle que deux doigts).
      const c = pointDans(e);
      setVue((v) => (v ? zoomer(v, c, e.deltaY < 0 ? 1.1 : 1 / 1.1, minK) : v));
    },
  };

  const pivoter = () => {
    if (!img) return;
    const r = pivoterImage(img);
    setCoins((cs) => pivoterCoins(cs, img.height));
    setImg(r);
  };

  const valider = async () => {
    if (!img) return;
    if (!quadValide(coins)) return setErreur("Coins croisés : replacez-les sur les bords du document.");
    setOccupe(true);
    setErreur(null);
    await new Promise((r) => setTimeout(r, 30)); // laisse s'afficher « Traitement… »
    try {
      finir(plafonner(await redresser(img, coins, format)));
    } catch {
      setOccupe(false);
      setErreur("Recadrage impossible : ajustez les coins.");
    }
  };

  const pts = vue ? coins.map((c) => versEcran(c, vue)) : [];
  const posLoupe = doigt ? placeLoupe(doigt, LOUPE, zoneW) : null;

  return (
    <DialogPrimitive.Root open onOpenChange={(o) => !o && finir(null)}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content
          data-outil-metier="cadrage-essai"
          aria-describedby="cadrage-essai-aide"
          className="fixed inset-0 z-[var(--z-modal,50)] flex flex-col bg-background outline-none"
        >
          <DialogPrimitive.Title className="sr-only">Cadrer le document</DialogPrimitive.Title>
          <DialogPrimitive.Description id="cadrage-essai-aide" className="sr-only">
            Placez les quatre coins sur les bords du document. Deux doigts pour zoomer, un doigt pour déplacer l'image.
          </DialogPrimitive.Description>
          <div
            ref={scene}
            data-testid="cadrage-scene"
            data-largeur={img?.width}
            data-hauteur={img?.height}
            data-detection={etat ?? "en-cours"}
            data-confiance={confiance == null ? undefined : confiance.toFixed(2)}
            className="relative min-h-0 flex-1 touch-none overflow-hidden bg-[#000] pt-[env(safe-area-inset-top)]"
            {...surFond}
          >
            <canvas
              ref={toile}
              aria-hidden="true"
              className="absolute top-0 left-0 origin-top-left"
              style={vue && img ? { transform: `translate(${vue.ox}px, ${vue.oy}px)`, width: img.width * vue.k, height: img.height * vue.k } : { visibility: "hidden" }}
            />
            {vue && pts.length === 4 && (
              <>
                <svg className="pointer-events-none absolute inset-0 size-full" aria-hidden="true">
                  <polygon points={pts.map((p) => `${p.x},${p.y}`).join(" ")} fill="rgba(253,128,8,0.15)" stroke="#FD8008" strokeWidth="2" />
                </svg>
                {pts.map((p, i) => (
                  <button
                    key={i}
                    type="button"
                    aria-label={`Coin ${NOMS_COINS[i]}`}
                    data-coin={i}
                    data-x={Math.round(coins[i]!.x)}
                    data-y={Math.round(coins[i]!.y)}
                    onPointerDown={saisirCoin(i)}
                    onKeyDown={(e) => {
                      const pas = 2 / vue.k;
                      const d = { ArrowLeft: [-pas, 0], ArrowRight: [pas, 0], ArrowUp: [0, -pas], ArrowDown: [0, pas] }[e.key];
                      if (!d || !img) return;
                      e.preventDefault();
                      setCoins((cs) => cs.map((c, j) => (j === i ? borner({ x: c.x + d[0]!, y: c.y + d[1]! }, img.width, img.height) : c)));
                    }}
                    className="absolute flex size-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-white"
                    style={{ left: p.x, top: p.y }}
                  >
                    <span aria-hidden="true" className={`block size-6 rounded-full border-2 border-white shadow ${actif === i ? "bg-brand" : "bg-brand/70"}`} />
                  </button>
                ))}
              </>
            )}
            {posLoupe && (
              <canvas
                ref={loupe}
                width={LOUPE}
                height={LOUPE}
                aria-hidden="true"
                data-testid="cadrage-loupe"
                className="pointer-events-none absolute rounded-full border-2 border-white shadow-lg"
                style={{ left: posLoupe.x, top: posLoupe.y, width: LOUPE, height: LOUPE }}
              />
            )}
            {(!img || etat === null || occupe) && !erreur && (
              <p role="status" className="absolute inset-0 flex items-center justify-center text-sm text-white">
                {occupe ? "Traitement…" : "Recherche des bords du document…"}
              </p>
            )}
          </div>
          {/* Croix discrète en haut à droite (Manu 10/12/2026), comme la visionneuse. */}
          <DialogPrimitive.Close className={CROIX} aria-label="Fermer" title="Fermer">
            <X className="size-5" aria-hidden="true" />
          </DialogPrimitive.Close>
          <div className="flex shrink-0 flex-col gap-2 border-t bg-surface-3 px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            {(erreur || etat === "doute" || etat === "bords") && (
              <p role="status" className="text-sm text-muted-foreground">
                {erreur ?? (etat === "doute" ? "Bords incertains : vérifiez les coins." : "Bords non trouvés : placez les coins à la main.")}
              </p>
            )}
            {/* Icônes seules, comme la prise de vue (Manu 10/12/2026 : « t'as pas gardé la emem
                logique pour l'ecran d'apres !! ppour les icone ») ; Valider, action principale, à droite. */}
            <div className="flex items-center justify-center gap-3">
              <InfoPopover label="boutons du cadrage" side="top">
                <ul className="flex flex-col gap-2 text-sm">
                  <li className="flex items-center gap-2"><Camera className="size-5 shrink-0" aria-hidden="true" />Reprendre : revenir à la prise de vue</li>
                  <li className="flex items-center gap-2"><RotateCw className="size-5 shrink-0" aria-hidden="true" />Pivoter : tourner d'un quart de tour</li>
                  <li className="flex items-center gap-2"><Check className="size-5 shrink-0" aria-hidden="true" />Valider : enregistrer le document cadré</li>
                </ul>
              </InfoPopover>
              <SecondaryButton aria-label="Reprendre" title="Reprendre" className={ICONE} onClick={() => (onReprendre ? onReprendre() : finir(null))}>
                <Camera aria-hidden="true" />
              </SecondaryButton>
              <SecondaryButton aria-label="Pivoter" title="Pivoter" className={ICONE} disabled={!img || occupe} onClick={pivoter}>
                <RotateCw aria-hidden="true" />
              </SecondaryButton>
              <BrandButton aria-label="Valider" title="Valider" className={ICONE} loading={occupe} disabled={!img || etat === null} onClick={() => void valider()}>
                <Check aria-hidden="true" />
              </BrandButton>
            </div>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
