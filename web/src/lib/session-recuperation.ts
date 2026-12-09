/**
 * Ancienne session de la phase de test sous /react/ (clés « bonr… », 06-09/12/2026) : si la
 * session définitive est absente, on la reprend UNE fois, puis on efface toutes les anciennes
 * clés « bonr… » du stockage local et de session (pas les bases IndexedDB : elles peuvent
 * contenir des envois de test non partis). Aucune valeur n'est lue ailleurs ni affichée.
 */
export const ANCIENNE_CLE_SESSION = "bonr-auth-token";

/** Clé par défaut de supabase-js v2 : `sb-<premier libellé de l'hôte>-auth-token`. */
export function cleSessionDefinitive(apiUrl: string): string | null {
  try {
    return `sb-${new URL(apiUrl).hostname.split(".")[0]}-auth-token`;
  } catch {
    return null;
  }
}

function anciennesCles(s: Storage): string[] {
  const out: string[] = [];
  for (let i = 0; i < s.length; i++) {
    const k = s.key(i);
    if (k && /^bonr[-_]/.test(k)) out.push(k);
  }
  return out;
}

/** Renvoie vrai si une ancienne session a été reprise. Ne lève jamais. */
export function recupererAncienneSession(cleDefinitive: string | null): boolean {
  let reprise = false;
  try {
    const ls = window.localStorage;
    const ancienne = ls.getItem(ANCIENNE_CLE_SESSION);
    if (cleDefinitive && ancienne && !ls.getItem(cleDefinitive)) {
      ls.setItem(cleDefinitive, ancienne);
      reprise = true;
    }
    for (const k of anciennesCles(ls)) ls.removeItem(k);
  } catch {
    /* stockage indisponible */
  }
  try {
    const ss = window.sessionStorage;
    for (const k of anciennesCles(ss)) ss.removeItem(k);
  } catch {
    /* stockage indisponible */
  }
  return reprise;
}
