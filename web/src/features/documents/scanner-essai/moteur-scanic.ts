/**
 * Moteur de l'essai (Manu 10/12/2026) : Scanic 1.8.0 (MIT), détection classique seulement.
 * - Jamais le détecteur « ml » (il irait chercher 2 Mo sur un CDN : interdit par la CSP).
 * - Le cœur WebAssembly de Scanic est refusé par la CSP du site (script-src 'self', sans
 *   'wasm-unsafe-eval') : Scanic bascule alors de lui-même sur son implémentation JavaScript.
 * - Détection bornée dans le temps ; échec ou délai dépassé : coins aux bords (jamais de blocage).
 * Chargé à la demande avec l'écran de cadrage (aucun poids au démarrage).
 */
import { extractDocument, scanDocument } from "scanic";
import { aireQuad, coinsBords, coinsDepuisScanic, versScanic, type Pt } from "@/lib/logic/scanner-essai";

/** En dessous : coins aux bords plutôt qu'un quadrilatère douteux (Scanic : un document net
 *  se situe en général entre 0,55 et 1). */
export const SEUIL_CONFIANCE = 0.65;
/** Aire minimale du document (part de l'image) : écarte les petits quadrilatères parasites. */
export const AIRE_MIN = 0.08;

/** Délai maximal de la détection automatique. */
export const DELAI_DETECTION_MS = 4000;

export interface Detection {
  coins: Pt[];
  /** false : coins posés aux bords (détection ratée, douteuse ou trop lente). */
  trouve: boolean;
  /** Confiance donnée par Scanic (0 à 1), null sans détection. */
  confiance: number | null;
}

export async function detecter(img: ImageData, delai = DELAI_DETECTION_MS): Promise<Detection> {
  const bords: Detection = { coins: coinsBords(img.width, img.height), trouve: false, confiance: null };
  const fin = Date.now() + delai;
  let meilleure: number | null = null;
  // 1re passe : seuils de contours automatiques ; 2e passe (faible contraste) : seuils bas.
  for (const seuils of [{}, { lowThreshold: 8, highThreshold: 24 }]) {
    const reste = fin - Date.now();
    if (reste <= 0) break;
    try {
      const r = await Promise.race([
        scanDocument(img, { mode: "detect", maxProcessingDimension: 800, ...seuils }),
        new Promise<null>((ok) => setTimeout(() => ok(null), reste)),
      ]);
      if (!r) break; // délai dépassé
      const confiance = r.confidence ?? null;
      if (confiance != null) meilleure = Math.max(meilleure ?? 0, confiance);
      const coins = r.success && r.isValid !== false ? coinsDepuisScanic(r.corners) : null;
      // Le cadre de l'image elle-même n'est pas un document trouvé (= coins aux bords).
      const cadreImage = coins?.every((p, i) => Math.abs(p.x - bords.coins[i]!.x) <= img.width * 0.02 && Math.abs(p.y - bords.coins[i]!.y) <= img.height * 0.02);
      if (coins && !cadreImage && (confiance == null || confiance >= SEUIL_CONFIANCE) && aireQuad(coins) >= AIRE_MIN * img.width * img.height)
        return { coins, trouve: true, confiance };
    } catch {
      /* passe suivante, sinon bords */
    }
  }
  return { ...bords, confiance: meilleure };
}

/** Redresse et recadre l'image selon les 4 coins (perspective). */
export async function redresser(img: ImageData, coins: Pt[]): Promise<ImageData> {
  const r = await extractDocument(img, versScanic(coins), { output: "imagedata" });
  if (!r.success || !(r.output instanceof ImageData)) throw new Error("redressement");
  return r.output;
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
