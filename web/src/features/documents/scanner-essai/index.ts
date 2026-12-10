/**
 * Essai du nouveau scanner (Manu 10/12/2026) : écrans chargés À LA DEMANDE (aucun poids au
 * démarrage), seulement quand l'interrupteur Réglages > « Nouveau scanner (essai) » est allumé.
 */
import { lazy } from "react";
import { toCanvas } from "../scanner-engine";
import { toJpegBlob } from "@/lib/logic/photo-watermark";

export const CadrageEssai = lazy(() => import("./cadrage-essai"));
export const CameraEssai = lazy(() => import("./camera-essai"));

// Build de DÉMO seulement (tests) : accès au moteur pour mesurer la détection sur des images
// fabriquées. Absent du build de production (constante remplacée à la compilation).
if (import.meta.env.VITE_DEMO === "1" && typeof window !== "undefined")
  (window as unknown as { __moteurEssai?: () => Promise<unknown> }).__moteurEssai = () => import("./moteur-scanic");

/** Image redressée -> fichier JPEG (pour le circuit des documents partagés, qui le reprépare). */
export async function versFichier(img: ImageData, nom = "document.jpg"): Promise<File> {
  return new File([await toJpegBlob(toCanvas(img), 0.92)], nom, { type: "image/jpeg" });
}

export type SorteFichier = "photos" | "fichiers";
/** Ce qu'accepte le sélecteur d'iOS : photos (photothèque) ou PDF (application Fichiers). */
export const ACCEPTE: Record<SorteFichier, string> = { photos: "image/*", fichiers: "application/pdf" };

/** Ouvre le sélecteur d'iOS pour une sorte de fichier (dans le geste de l'utilisateur). */
export function choisir(input: HTMLInputElement | null, sorte: SorteFichier): void {
  if (!input) return;
  input.accept = ACCEPTE[sorte];
  input.value = "";
  input.click();
}

/** Croix de fermeture des écrans de l'essai (Manu 10/12/2026 : croix discrète en haut à droite) :
 *  style de la croix de la visionneuse, cible de 48 px, sous l'encoche (zone sûre). */
export const CROIX =
  "absolute top-[max(0.5rem,env(safe-area-inset-top))] right-[max(0.5rem,env(safe-area-inset-right))] z-10 inline-flex size-12 items-center justify-center rounded-full bg-black/40 text-white outline-none hover:bg-white/15 active:bg-white/25 focus-visible:ring-2 focus-visible:ring-white";

/** Bouton icône seule des écrans du scanner : 56 px (cible ≥ 48 px), icône 24 px. */
export const ICONE = "size-14 p-0 [&_svg]:!size-6";
