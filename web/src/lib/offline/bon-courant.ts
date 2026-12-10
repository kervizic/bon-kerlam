/**
 * Client du BON EN COURS (Manu 10/12/2026 : « si un client est en cours on n'affiche que le
 * client si pas de client on n'affiche rien des clients ! »).
 * L'onglet Bon publie ici le bon qu'il ouvre (et son client, à chaque changement) ; l'onglet
 * Documents s'en sert pour n'afficher que le dossier de ce client. Filtre d'AFFICHAGE seulement.
 * - mémorisé sur l'appareil, par compte (même cloisonnement et même vidage à la déconnexion que
 *   les vues mémorisées : clé = préfixe des vues + empreinte de l'e-mail) => hors réseau aussi ;
 * - aucun bon publié (Bon jamais ouvert sur cet appareil) = pas de bon en cours.
 */
import { useSyncExternalStore } from "react";
import type { IdLike } from "@/lib/api/types";
import { readStorage, writeStorage } from "@/lib/safe-storage";
import { STORAGE } from "@/lib/storage-keys";
import { empreinteCompte } from "./vue-memorisee";

export interface BonCourant {
  lvId: IdLike | null;
  clientId: IdLike | null;
}

const cle = (email: string) => `${STORAGE.local.vueMemorisee}:${empreinteCompte(email)}:["bon-courant"]`;
const abonnes = new Set<() => void>();

/** Lu à chaque fois dans le stockage (vidé à la déconnexion avec les vues mémorisées). */
function lire(email: string): BonCourant | null {
  try {
    const o = JSON.parse(readStorage(cle(email)) ?? "null") as Partial<BonCourant> | null;
    return o && typeof o === "object" ? { lvId: o.lvId ?? null, clientId: o.clientId ?? null } : null;
  } catch {
    return null;
  }
}

/** Bon ouvert par l'onglet Bon (null : aucun). Sans effet si rien ne change. */
export function publierBonCourant(email: string | null | undefined, bon: BonCourant | null): void {
  if (!email) return;
  const avant = lire(email);
  if (String(avant?.lvId ?? "") === String(bon?.lvId ?? "") && String(avant?.clientId ?? "") === String(bon?.clientId ?? "") && !!avant === !!bon) return;
  writeStorage(cle(email), bon ? JSON.stringify(bon) : null);
  abonnes.forEach((f) => f());
}

/** Client du bon en cours (null : pas de bon en cours, ou bon sans client). Valeur simple :
 *  instantané stable pour React. */
export function useClientBonCourant(email: string | null | undefined): IdLike | null {
  return useSyncExternalStore(
    (f) => (abonnes.add(f), () => abonnes.delete(f)),
    () => (email ? (lire(email)?.clientId ?? null) : null),
  );
}

/* ------------------------------------------- fiche chauffeur du compte (vue chauffeur) -- */
const cleFiche = (email: string) => `${STORAGE.local.vueMemorisee}:${empreinteCompte(email)}:["ma-fiche"]`;

/** Fiche chauffeur liée au compte (même e-mail), mémorisée pour le hors réseau ; null : aucune. */
export function publierMaFiche(email: string | null | undefined, ficheId: IdLike | null): void {
  if (!email) return;
  const v = ficheId == null ? "null" : JSON.stringify(ficheId);
  if (readStorage(cleFiche(email)) === v) return;
  writeStorage(cleFiche(email), v);
  abonnes.forEach((f) => f());
}

/** Fiche chauffeur du compte ; null : aucune ou pas encore connue (on ne montre alors aucune
 *  attestation nominative). */
export function useMaFiche(email: string | null | undefined): IdLike | null {
  return useSyncExternalStore(
    (f) => (abonnes.add(f), () => abonnes.delete(f)),
    () => {
      if (!email) return null;
      try {
        return (JSON.parse(readStorage(cleFiche(email)) ?? "null") as IdLike | null) ?? null;
      } catch {
        return null;
      }
    },
  );
}
