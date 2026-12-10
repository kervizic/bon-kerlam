/**
 * Moteur de l'essai (Manu 10/12/2026) : Scanic 1.8.0 (MIT), détection classique seulement.
 * - Jamais le détecteur « ml » (il irait chercher 2 Mo sur un CDN : interdit par la CSP).
 * - Le cœur WebAssembly de Scanic est refusé par la CSP du site (script-src 'self', sans
 *   'wasm-unsafe-eval') : Scanic bascule alors de lui-même sur son implémentation JavaScript.
 * - Plusieurs passes (image brute, lissée, seuils variés) ; chaque candidat est noté (appui sur de
 *   vrais bords, format carte ou A4, taille) et le meilleur est retenu (`scanner-note.ts`).
 * - Doute : meilleur candidat rentré de 2 % ; rien de plausible ou délai dépassé : coins aux bords.
 * Chargé à la demande avec l'écran de cadrage (aucun poids au démarrage).
 */
import { scanDocument } from "scanic";
import { warpPerspective } from "@/lib/logic/doc-scanner";
import { tailleSortie, type Format } from "@/lib/logic/format-document";
import { aireQuad, coinsBords, coinsDepuisScanic, type Pt } from "@/lib/logic/scanner-essai";
import { gradientCouleur, lisser, noter, rentrer } from "@/lib/logic/scanner-note";
import { droites, quadsDepuisDroites } from "@/lib/logic/scanner-lignes";

/** Côté long de l'image de travail (détection et note). */
export const COTE_TRAVAIL = 800;
/** Note au-delà de laquelle le document est considéré comme trouvé ; entre les deux : doute. */
export const NOTE_TROUVE = 0.45;
export const NOTE_DOUTE = 0.2;

/** Délai maximal de la détection automatique (les passes s'arrêtent au-delà). */
export const DELAI_DETECTION_MS = 4000;

export type Etat = "trouve" | "doute" | "bords";

export interface Detection {
  coins: Pt[];
  /** trouve : coins sûrs ; doute : meilleur candidat, rentré de 2 % (à vérifier) ; bords : rien. */
  etat: Etat;
  /** Compatibilité : vrai seulement si « trouve ». */
  trouve: boolean;
  /** Note du candidat retenu (0 à 1), null sans candidat. */
  confiance: number | null;
}

/** Passes successives : seuils de Scanic et image brute ou lissée (fouillis fin effacé). */
const PASSES: { lisse: boolean; opts: Record<string, number> }[] = [
  { lisse: false, opts: {} },
  { lisse: true, opts: {} },
  { lisse: false, opts: { lowThreshold: 8, highThreshold: 24 } }, // faible contraste
  { lisse: true, opts: { lowThreshold: 20, highThreshold: 60 } },
  { lisse: true, opts: { lowThreshold: 8, highThreshold: 24 } },
  { lisse: true, opts: { lowThreshold: 40, highThreshold: 110 } },
];
/** Passes toujours jouées (les autres seulement sans candidat excellent). */
const PASSES_TOUJOURS = 3;

function reduire(img: ImageData, cote: number): { data: ImageData; k: number } {
  const k = Math.min(1, cote / Math.max(img.width, img.height));
  if (k === 1) return { data: img, k };
  const src = document.createElement("canvas");
  src.width = img.width;
  src.height = img.height;
  src.getContext("2d")!.putImageData(img, 0, 0);
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(img.width * k));
  c.height = Math.max(1, Math.round(img.height * k));
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(src, 0, 0, c.width, c.height);
  return { data: ctx.getImageData(0, 0, c.width, c.height), k };
}

export async function detecter(img: ImageData, delai = DELAI_DETECTION_MS): Promise<Detection> {
  const bords: Detection = { coins: coinsBords(img.width, img.height), etat: "bords", trouve: false, confiance: null };
  const fin = Date.now() + delai;
  try {
    const { data: travail, k } = reduire(img, COTE_TRAVAIL);
    const lisse = new ImageData(lisser(travail.data, travail.width, travail.height, 2), travail.width, travail.height);
    // Contours en COULEUR sur l'image lissée : note des candidats et recherche de droites.
    const carte = gradientCouleur(lisse.data, lisse.width, lisse.height);
    carte.rgba = lisse.data;
    const choix: { meilleur: { coins: Pt[]; note: number } | null } = { meilleur: null };
    const part = (q: Pt[]) => aireQuad(q) / (travail.width * travail.height);
    // Note de sélection : la note du candidat, un document plus grand l'emporte à note égale.
    const garder = (coins: Pt[]) => {
      const n = noter(carte, coins).total * (0.7 + 0.3 * Math.min(1, part(coins) / 0.35));
      if (!choix.meilleur || n > choix.meilleur.note) choix.meilleur = { coins, note: n };
      return n;
    };
    // 1. Droites de l'image lissée (Hough) -> quadrilatères candidats.
    {
      const ds = droites(carte.mag, carte.gx, carte.gy, lisse.width, lisse.height, carte.seuil, 64);
      // Tous les quadrilatères formés par les droites sont notés ; les 16 meilleurs sont gardés.
      const notes = quadsDepuisDroites(ds, lisse.width, lisse.height, Math.min(lisse.width, lisse.height) * 0.15)
        .map((q) => ({ q, n: noter(carte, q, 16).total })) // note rapide pour classer
        .sort((a, b) => b.n - a.n)
        .slice(0, 16);
      for (const { q } of notes) garder(q);
    }
    // 2. Passes de Scanic : les trois premières (image brute, lissée, faible contraste) toujours,
    //    les suivantes seulement si aucun candidat n'est encore excellent.
    for (const [rang, passe] of PASSES.entries()) {
      if (rang >= PASSES_TOUJOURS && (choix.meilleur?.note ?? 0) >= 0.8) break;
      const reste = fin - Date.now();
      if (reste <= 0) break;
      const r = await Promise.race([
        scanDocument(passe.lisse ? lisse : travail, { mode: "detect", maxProcessingDimension: COTE_TRAVAIL, ...passe.opts }).catch(() => null),
        new Promise<null>((ok) => setTimeout(() => ok(null), reste)),
      ]);
      const coins = r?.success ? coinsDepuisScanic(r.corners) : null;
      if (!coins) continue;
      garder(coins);
    }
    const meilleur = choix.meilleur;
    if (!meilleur || meilleur.note < NOTE_DOUTE) return { ...bords, confiance: meilleur?.note ?? null };
    const pleine = meilleur.coins.map((p) => ({ x: p.x / k, y: p.y / k }));
    if (meilleur.note >= NOTE_TROUVE) return { coins: pleine, etat: "trouve", trouve: true, confiance: meilleur.note };
    return { coins: rentrer(pleine, 0.02), etat: "doute", trouve: false, confiance: meilleur.note };
  } catch {
    return bords;
  }
}

/** Redresse et recadre l'image selon les 4 coins (perspective), AUX PROPORTIONS DU FORMAT du type
 *  de document (Manu 10/12/2026 : « j'ai l'impression que ca a applati mes docs ! »). La taille
 *  n'est plus tirée des côtés vus en biais (qui écrasaient le document) : seuls l'orientation et,
 *  pour un CACES, le choix A4 ou bande viennent de la géométrie (cf. lib/logic/format-document). */
export async function redresser(img: ImageData, coins: Pt[], format: Format): Promise<ImageData> {
  const r = warpPerspective(img, coins, tailleSortie(format, coins, img.width, img.height));
  return new ImageData(new Uint8ClampedArray(r.data), r.width, r.height);
}

/** Pivot de 90° (sens horaire) d'une image. */
export function pivoterImage(img: ImageData): ImageData {
  const src = document.createElement("canvas");
  src.width = img.width;
  src.height = img.height;
  src.getContext("2d")!.putImageData(img, 0, 0);
  const c = document.createElement("canvas");
  c.width = img.height;
  c.height = img.width;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.translate(c.width, 0);
  ctx.rotate(Math.PI / 2);
  ctx.drawImage(src, 0, 0);
  return ctx.getImageData(0, 0, c.width, c.height);
}
