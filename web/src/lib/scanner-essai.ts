/**
 * Interrupteur « Nouveau scanner (essai) » (Manu 10/12/2026 : « Le truc pour cadrer n'est pas fou
 * ... rien n'existe deja fait ? » puis « ok »). Visible et actif seulement pour un compte qui a le
 * rôle bureau, éteint par défaut, mémorisé sur l'appareil. Éteint : scanner actuel inchangé.
 */
import { useSyncExternalStore } from "react";
import { useProfile } from "@/app/session";
import { readStorage, writeStorage } from "@/lib/safe-storage";
import { STORAGE } from "@/lib/storage-keys";

const abonnes = new Set<() => void>();
const lire = () => readStorage(STORAGE.local.scannerEssai) === "1";

export function setScannerEssai(on: boolean): void {
  writeStorage(STORAGE.local.scannerEssai, on ? "1" : null);
  abonnes.forEach((f) => f());
}

/** Valeur mémorisée de l'interrupteur (sans tenir compte du rôle). */
export function useScannerEssaiInterrupteur(): boolean {
  return useSyncExternalStore((f) => (abonnes.add(f), () => abonnes.delete(f)), lire);
}

/** L'essai est-il actif ici : rôle bureau ET interrupteur allumé sur cet appareil. */
export function useScannerEssai(): boolean {
  const roles = useProfile()?.roles ?? [];
  const on = useScannerEssaiInterrupteur();
  return on && roles.includes("bureau");
}
