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

/** Utilisateur de la session enregistrée par supabase-js sur le téléphone (sans réseau). */
export function sessionLocale(): { user: { id: string; email: string | null } } | null {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || !/^sb-.+-auth-token$/.test(k)) continue;
      const o = JSON.parse(localStorage.getItem(k) ?? "null") as { user?: { id?: unknown; email?: unknown } } | null;
      const id = o?.user?.id;
      if (typeof id === "string" && id) return { user: { id, email: typeof o?.user?.email === "string" ? o.user.email : null } };
    }
  } catch {
    /* stockage illisible */
  }
  return null;
}
