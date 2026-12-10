/**
 * Essai du nouveau scanner (Manu 10/12/2026) : écrans chargés À LA DEMANDE (aucun poids au
 * démarrage), seulement quand l'interrupteur Réglages > « Nouveau scanner (essai) » est allumé.
 */
import { lazy } from "react";
import { toCanvas } from "../scanner-engine";
import { toJpegBlob } from "@/lib/logic/photo-watermark";

export const CadrageEssai = lazy(() => import("./cadrage-essai"));
export const CameraEssai = lazy(() => import("./camera-essai"));

/** Image redressée -> fichier JPEG (pour le circuit des documents partagés, qui le reprépare). */
export async function versFichier(img: ImageData, nom = "document.jpg"): Promise<File> {
  return new File([await toJpegBlob(toCanvas(img), 0.92)], nom, { type: "image/jpeg" });
}
