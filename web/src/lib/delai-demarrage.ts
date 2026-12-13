import { useEffect, useState } from "react";
/**
 * Démarrage sur réseau faible (Manu 13/12/2026 : « Avec un faible reseau data j'ai une page
 * blanche ») : les appels de démarrage (session, profil, ouverture du bon) ont un DÉLAI MAXIMAL.
 * Passé ce délai, l'appli s'ouvre sur ce que le téléphone connaît déjà, et la réponse du serveur
 * est prise en compte dès qu'elle arrive (la promesse d'origine n'est pas abandonnée).
 *
 * 6 s : au-delà, sur le terrain, l'utilisateur croit l'appli plantée (il a abandonné vers 10 s) ;
 * en dessous, une 4G correcte mais chargée (2 à 4 s) basculerait à tort sur le repli.
 */
export const DELAI_DEMARRAGE_MS = 6000;

/**
 * Session : 3 s seulement quand une session est enregistrée sur le téléphone ; sur un réseau
 * correct, la session répond bien avant (jeton valide : immédiat ; rafraîchi : moins d'une
 * seconde). L'écran utile ou le message arrive ainsi avant 6 s (13/12/2026, iPhone).
 */
export const DELAI_SESSION_CONNUE_MS = 3000;

export type ResultatDelai<T> = { ok: true; valeur: T } | { ok: false; delai: true };

/** La valeur si elle arrive avant `ms`, sinon « délai » ; une erreur avant le délai remonte. */
export function avecDelai<T>(promesse: Promise<T>, ms: number = DELAI_DEMARRAGE_MS): Promise<ResultatDelai<T>> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => resolve({ ok: false, delai: true }), ms);
    promesse.then(
      (valeur) => (clearTimeout(t), resolve({ ok: true, valeur })),
      (e) => (clearTimeout(t), reject(e)),
    );
  });
}

/**
 * Utilisateur de la session enregistrée par supabase-js sur le téléphone (sans réseau).
 * `cle` : clé réellement utilisée par le client (en production « undefined » : le client est créé
 * avec `storageKey: undefined` explicite, qui remplace la clé par défaut). À défaut, clés
 * `sb-…-auth-token`.
 */
export function sessionLocale(cle?: string | null): { user: { id: string; email: string | null } } | null {
  const lire = (k: string) => {
    const o = JSON.parse(localStorage.getItem(k) ?? "null") as { user?: { id?: unknown; email?: unknown } } | null;
    const id = o?.user?.id;
    return typeof id === "string" && id ? { user: { id, email: typeof o?.user?.email === "string" ? o.user.email : null } } : null;
  };
  try {
    if (cle) {
      const s = lire(cle);
      if (s) return s;
    }
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || !/^sb-.+-auth-token$/.test(k)) continue;
      const s = lire(k);
      if (s) return s;
    }
  } catch {
    /* stockage illisible */
  }
  return null;
}

/**
 * Démarrage dégradé : dès qu'un appel de démarrage a dû se replier sur le téléphone (réseau
 * absent ou muet), les appels suivants n'attendent plus 6 s chacun (une seule attente en tout).
 */
let degrade = false;
export const marquerDemarrageDegrade = (): void => void (degrade = true);
export const demarrageDegrade = (): boolean => degrade;
export const reinitialiserDemarrage = (): void => void (degrade = false);
/** Attente maximale d'un appel de démarrage : 6 s, ou 0,3 s en démarrage dégradé. */
export const delaiAppel = (): number => (degrade ? 300 : DELAI_DEMARRAGE_MS);

/** Vrai si le téléphone se déclare hors réseau (mode avion). Peu fiable dans l'autre sens. */
export const horsReseauDeclare = (): boolean => typeof navigator !== "undefined" && navigator.onLine === false;

/** Vrai une fois `ms` écoulées depuis le montage (repli d'un écran qui attend le serveur). */
export function useDelaiDepasse(ms: number = DELAI_DEMARRAGE_MS): boolean {
  const [depasse, setDepasse] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setDepasse(true), ms);
    return () => clearTimeout(t);
  }, [ms]);
  return depasse;
}
