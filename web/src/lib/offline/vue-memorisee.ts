/**
 * Dernière vue connue (Manu 09/12/2026 : « pourquoi on ne garde pas la dernière vue en
 * mémoire ? ») : à l'ouverture, les listes s'affichent tout de suite depuis l'appareil puis
 * se rafraîchissent en silence ; les squelettes ne restent qu'à la toute première ouverture.
 *
 * - Données : résultats des requêtes listées dans VUES (lettres, annulées, référentiels de la
 *   liste), copiés dans le stockage local à chaque succès réseau.
 * - Cloisonnement : clé = préfixe + empreinte de l'e-mail du compte (jamais l'e-mail en clair) ;
 *   à l'ouverture d'un compte, les vues des autres comptes sont effacées.
 * - Vidage : à la déconnexion (viderVuesMemorisees, appelé par la session).
 * - Réinjectées comme PÉRIMÉES (updatedAt = 1) : la requête repart aussitôt sur le réseau.
 */
import type { QueryClient, QueryKey } from "@tanstack/react-query";
import { readStorage, writeStorage } from "@/lib/safe-storage";
import { STORAGE } from "@/lib/storage-keys";

export const VUES: readonly QueryKey[] = [
  ["lettres-voiture"],
  ["lettres-voiture", "annulees"],
  ["clients"],
  ["contacts"],
  ["projets"],
  ["camions"],
  ["bureau", "chauffeurs"],
];
const TAILLE_MAX = 1_500_000; // caractères par vue (au-delà : pas mémorisée)

const prefixe = () => `${STORAGE.local.vueMemorisee}:`;

/** Empreinte FNV-1a (32 bits) de l'e-mail en minuscules : cloisonne sans stocker l'adresse. */
export function empreinteCompte(email: string): string {
  let h = 0x811c9dc5;
  for (const ch of email.trim().toLowerCase()) {
    h ^= ch.codePointAt(0)!;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

const cle = (compte: string, key: QueryKey) => `${prefixe()}${compte}:${JSON.stringify(key)}`;
/** Vues mémorisées : la liste VUES, plus les compteurs d'usage (« usages-habituels », 0050). */
const estVue = (key: QueryKey) => VUES.some((v) => JSON.stringify(v) === JSON.stringify(key)) || key[0] === "usages-habituels";

function clesStockees(): string[] {
  try {
    const out: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith(prefixe())) out.push(k);
    }
    return out;
  } catch {
    return [];
  }
}

/** Efface toutes les vues mémorisées (déconnexion), ou celles des AUTRES comptes. */
export function viderVuesMemorisees(saufCompte?: string): void {
  for (const k of clesStockees()) if (!saufCompte || !k.startsWith(`${prefixe()}${saufCompte}:`)) writeStorage(k, null);
}

/** Réinjecte les vues du compte dans le cache (périmées : rafraîchies aussitôt). */
export function hydraterVues(qc: QueryClient, email: string): void {
  const compte = empreinteCompte(email);
  viderVuesMemorisees(compte);
  const debut = `${prefixe()}${compte}:`;
  for (const k of clesStockees()) {
    if (!k.startsWith(debut)) continue;
    let key: QueryKey;
    try {
      key = JSON.parse(k.slice(debut.length)) as QueryKey;
    } catch {
      continue;
    }
    if (!Array.isArray(key) || !estVue(key) || qc.getQueryData(key) !== undefined) continue;
    const brut = readStorage(cle(compte, key));
    if (!brut) continue;
    try {
      const data = JSON.parse(brut) as unknown;
      if (Array.isArray(data)) qc.setQueryData(key, data, { updatedAt: 1 });
    } catch {
      writeStorage(cle(compte, key), null);
    }
  }
}

/** Copie chaque succès réseau des vues listées ; renvoie la fonction de désabonnement. */
export function memoriserVues(qc: QueryClient, email: string): () => void {
  const compte = empreinteCompte(email);
  return qc.getQueryCache().subscribe((ev) => {
    if (ev.type !== "updated" || ev.action.type !== "success" || !estVue(ev.query.queryKey)) return;
    const data = ev.query.state.data;
    if (!Array.isArray(data)) return;
    let texte: string;
    try {
      texte = JSON.stringify(data);
    } catch {
      return;
    }
    if (texte.length <= TAILLE_MAX) writeStorage(cle(compte, ev.query.queryKey), texte);
  });
}
