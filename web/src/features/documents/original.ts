/**
 * Photo d'origine (avant cadrage) à garder en sauvegarde côté serveur (cf. lib/logic/originaux) :
 * l'image telle que prise ou choisie, orientation appliquée, ramenée à 3000 px au plus, JPEG 85,
 * SANS métadonnées (réencodage + segment EXIF retiré : ni position, ni appareil).
 * Rien n'est écrit dans la photothèque ; null si l'image est illisible (jamais bloquant).
 */
import { ORIGINAL_MAX, ORIGINAL_QUALITE } from "@/lib/logic/originaux";
import { toJpegBlob } from "@/lib/logic/photo-watermark";
import { fileToImageData, toCanvas } from "./scanner-engine";

export async function preparerOriginal(file: Blob): Promise<Blob | null> {
  try {
    return await toJpegBlob(toCanvas(await fileToImageData(file, ORIGINAL_MAX)), ORIGINAL_QUALITE);
  } catch {
    return null;
  }
}
