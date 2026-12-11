/**
 * PHOTO D'ORIGINE EN SAUVEGARDE (Manu 10/12/2026 : « on peut garder aussi la photo d'origine en
 * backup ? », « stockage en BDD uniquement pas sur le tel », « backup que pur les developeur »,
 * « Attaché au doc que le chquffeur voit »). La photo avant cadrage est déposée côté serveur
 * (stockage privé « documents-originaux », migration 0055), au même chemin que le fichier cadré.
 * L'appli ne peut que la DÉPOSER : aucune lecture, aucune liste.
 *
 * Règle d'envoi : l'original ne doit JAMAIS bloquer ni faire échouer le document cadré.
 *   - réseau absent : l'erreur remonte, la file hors réseau réessaiera (comme pour la face) ;
 *   - déjà déposé (409) : succès ;
 *   - tout autre échec (refus, face remplacée entre-temps, panne serveur) : abandon silencieux.
 */
import { isDuplicate } from "./photo-queue";

/** Choix par défaut (modifiables) : 3000 px au plus, JPEG 85, orientation appliquée, sans métadonnées. */
export const ORIGINAL_MAX = 3000;
export const ORIGINAL_QUALITE = 0.85;

type ErreurLike = { status?: unknown; statusCode?: unknown; message?: unknown; name?: unknown } | null | undefined;

/** Vrai si l'échec vient du réseau absent (aucun statut HTTP, message de fetch du navigateur). */
export function estErreurReseau(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as ErreurLike & object;
  if (Number(e.status || 0) > 0 || Number(e.statusCode || 0) > 0) return false;
  return /failed to fetch|load failed|networkerror|network request failed|network error/i.test(String(e.message ?? ""));
}

export type ResultatOriginal = "depose" | "doublon" | "abandonne";

/** Dépose un original ; ne lève QUE si le réseau est absent. */
export async function envoyerOriginal(
  depot: (path: string, blob: Blob) => Promise<void>,
  path: string,
  blob: Blob,
): Promise<ResultatOriginal> {
  try {
    await depot(path, blob);
    return "depose";
  } catch (err) {
    if (isDuplicate(err)) return "doublon";
    if (estErreurReseau(err)) throw err;
    return "abandonne";
  }
}

/** Originaux des fichiers effectivement envoyés (images, hors vignettes) ; retirés de la réserve. */
export function prendreOriginaux(reserve: Record<string, Blob>, fichiers: Record<string, Blob>): Record<string, Blob> {
  const out: Record<string, Blob> = {};
  for (const p of Object.keys(fichiers)) {
    if (!/\.jpg$/.test(p) || /\.thumb\.jpg$/.test(p) || !reserve[p]) continue;
    out[p] = reserve[p];
    delete reserve[p];
  }
  return out;
}

/** Attente maximale de la préparation de l'original avant d'enregistrer la face sans lui. */
export const DELAI_ORIGINAL_MS = 3000;

/** L'original s'il est prêt à temps, sinon null : la face cadrée n'attend jamais plus. */
export function originalAuPlusTard(original: Promise<Blob | null>, ms = DELAI_ORIGINAL_MS): Promise<Blob | null> {
  return Promise.race([original.catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), ms))]);
}
