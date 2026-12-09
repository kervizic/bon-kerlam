import { StateToggles } from "@/components/app/list-toolbar";
import { SecondaryButton } from "@/components/app/secondary-button";
/**
 * Mode scanner (port de front/assets/my-documents.js « scanner » +
 * doc-scanner.js) : détection automatique des 4 coins, recadrage manuel par
 * poignées en secours, « Auto » / « Page entière », rendu Couleur / N&B,
 * redressement perspective, JPEG 0,85 + miniature 360 px. Moteur maison
 * (décision Manu 05/12 : essai jscanify + OpenCV.js abandonné, cf. docs/DECISIONS.md).
 */
import { Check, Maximize, ScanLine, X } from "lucide-react";
import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { BrandButton } from "@/components/app/brand-button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { defaultCorners, fullCorners, type EnhanceMode, type Point, type RasterImage } from "@/lib/logic/doc-scanner";
import { toJpegBlob } from "@/lib/logic/photo-watermark";
import { notifyError } from "@/lib/notify";
import { fileToImageData, maisonEngine, toCanvas, type ScannerEngine } from "./scanner-engine";

export const THUMB_SIDE = 360;

export interface ScanResult {
  blob: Blob;
  thumb: Blob;
  width: number;
  height: number;
}

/** Produit le JPEG final et sa miniature à partir de l'image redressée. */
export async function exportScan(out: RasterImage): Promise<ScanResult> {
  const c = toCanvas(out);
  const blob = await toJpegBlob(c, 0.85);
  const k = Math.min(1, THUMB_SIDE / Math.max(c.width, c.height));
  const t = document.createElement("canvas");
  t.width = Math.max(1, Math.round(c.width * k));
  t.height = Math.max(1, Math.round(c.height * k));
  t.getContext("2d")?.drawImage(c, 0, 0, t.width, t.height);
  const thumb = await toJpegBlob(t, 0.75);
  return { blob, thumb, width: out.width, height: out.height };
}

interface ScannerProps {
  file: File;
  engine?: ScannerEngine;
  onDone: (r: ScanResult | null) => void;
}

export function ScannerDialog({ file, engine = maisonEngine, onDone }: ScannerProps) {
  const [img, setImg] = useState<RasterImage | null>(null);
  const [corners, setCorners] = useState<Point[]>([]);
  const [mode, setMode] = useState<EnhanceMode>("couleur");
  const [busy, setBusy] = useState(false);
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  const stage = useRef<HTMLDivElement | null>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const finished = useRef(false);

  const finish = (r: ScanResult | null) => {
    if (finished.current) return;
    finished.current = true;
    onDone(r);
  };

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const data = await fileToImageData(file);
        if (!alive) return;
        setImg(data);
        setCorners((await engine.detect(data)) ?? defaultCorners(data.width, data.height));
      } catch {
        notifyError("Image illisible.");
        finish(null);
      }
    })();
    return () => {
      alive = false;
    };
    // un seul fichier par ouverture
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file]);

  // Image affichée et dimension de la zone (pour placer les poignées).
  useEffect(() => {
    if (!img || !canvas.current) return;
    const c = canvas.current;
    c.width = img.width;
    c.height = img.height;
    c.getContext("2d")?.drawImage(toCanvas(img), 0, 0);
    const measure = () => {
      const r = stage.current?.getBoundingClientRect();
      if (r) setBox({ w: r.width, h: r.height });
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [img]);

  const layout =
    img && box
      ? (() => {
          // Marge de 24 px : les poignées (44 px) restent entières au bord de l'image.
          const m = 24;
          const k = Math.min((box.w - 2 * m) / img.width, (box.h - 2 * m) / img.height);
          const dw = img.width * k;
          const dh = img.height * k;
          return { k, ox: (box.w - dw) / 2, oy: (box.h - dh) / 2, dw, dh };
        })()
      : null;
  const toScreen = (p: Point) => (layout ? { x: layout.ox + p.x * layout.k, y: layout.oy + p.y * layout.k } : p);

  const drag = (i: number) => (e: RPointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    if (!img || !layout || !stage.current) return;
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    const rect = stage.current.getBoundingClientRect();
    const move = (ev: PointerEvent) => {
      const x = (ev.clientX - rect.left - layout.ox) / layout.k;
      const y = (ev.clientY - rect.top - layout.oy) / layout.k;
      setCorners((cs) => cs.map((c, j) => (j === i ? { x: Math.max(0, Math.min(img.width, x)), y: Math.max(0, Math.min(img.height, y)) } : c)));
    };
    const up = () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
  };

  const validate = async () => {
    if (!img) return;
    setBusy(true);
    await new Promise((r) => setTimeout(r, 30)); // laisse s'afficher « Traitement… »
    try {
      finish(await exportScan(await engine.warp(img, corners, mode)));
    } catch {
      setBusy(false);
      notifyError("Recadrage impossible : ajustez les coins.");
    }
  };

  const pts = corners.map(toScreen);
  const names = ["haut gauche", "haut droit", "bas droit", "bas gauche"];

  return (
    <Dialog open onOpenChange={(o) => !o && finish(null)}>
      <DialogContent size="xl" className="flex h-[min(94dvh,56rem)] flex-col gap-3" data-outil-metier="recadrage">
        <DialogHeader>
          <DialogTitle>Recadrer le document</DialogTitle>
          <DialogDescription>Ajustez les 4 coins sur les bords du document, puis validez.</DialogDescription>
        </DialogHeader>
        <div ref={stage} className="relative min-h-0 flex-1 touch-none overflow-hidden rounded-lg bg-black" data-testid="scanner-stage">
          <canvas
            ref={canvas}
            aria-hidden="true"
            className="absolute"
            style={layout ? { left: layout.ox, top: layout.oy, width: layout.dw, height: layout.dh } : { visibility: "hidden" }}
          />
          {layout && pts.length === 4 && (
            <>
              <svg className="pointer-events-none absolute inset-0 size-full" aria-hidden="true">
                <polygon points={pts.map((p) => `${p.x},${p.y}`).join(" ")} fill="rgba(253,128,8,0.15)" stroke="#FD8008" strokeWidth="2" />
              </svg>
              {pts.map((p, i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={`Coin ${names[i]}`}
                  data-vaul-no-drag=""
                  onPointerDown={drag(i)}
                  className="absolute size-11 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-brand/80 shadow outline-none focus-visible:ring-2 focus-visible:ring-white"
                  style={{ left: p.x, top: p.y }}
                />
              ))}
            </>
          )}
          {(!img || busy) && <p className="absolute inset-0 flex items-center justify-center text-sm text-white">{busy ? "Traitement…" : "Analyse de l'image…"}</p>}
        </div>
        {/* Mobile : grille régulière (outils 2 × 2, puis Annuler / Valider) ; ordinateur : une ligne. */}
        <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
          <div className="grid grid-cols-2 gap-2 md:flex md:gap-1" role="group" aria-label="Réglages du recadrage">
            <SecondaryButton leadingIcon={ScanLine} disabled={!img} onClick={async () => img && setCorners((await engine.detect(img)) ?? defaultCorners(img.width, img.height))}>
              Auto
            </SecondaryButton>
            <SecondaryButton leadingIcon={Maximize} disabled={!img} onClick={() => img && setCorners(fullCorners(img.width, img.height))}>
              Pleine image
            </SecondaryButton>
            {/* Choix du rendu : mêmes interrupteurs que les états de la Liste. */}
            <StateToggles label="Rendu" items={[{ id: "couleur" as const, label: "Couleur" }, { id: "nb" as const, label: "N&B" }]} actifs={[mode]} onBasculer={setMode} />
          </div>
          <div className="grid grid-cols-2 gap-2 md:flex">
            <SecondaryButton leadingIcon={X} onClick={() => finish(null)}>
              Annuler
            </SecondaryButton>
            <BrandButton leadingIcon={Check} loading={busy} disabled={!img} onClick={() => void validate()}>
              Valider
            </BrandButton>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
