/**
 * Ancien interrupteur « Nouveau scanner (essai) » (10/12/2026). Le scanner est devenu le parcours
 * normal pour tous (Manu : « Vas y tu peux la deplyer pour tout le monde ») : l'interrupteur a
 * disparu des Réglages ; la valeur encore mémorisée sur un appareil n'a plus d'effet et est effacée
 * au démarrage de l'appli.
 */
import { readStorage, writeStorage } from "@/lib/safe-storage";
import { STORAGE } from "@/lib/storage-keys";

export function effacerAncienInterrupteurScanner(): void {
  if (readStorage(STORAGE.local.scannerEssai) !== null) writeStorage(STORAGE.local.scannerEssai, null);
}
