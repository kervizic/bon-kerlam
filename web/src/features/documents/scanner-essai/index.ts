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
