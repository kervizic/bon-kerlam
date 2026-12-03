/* pdf-cache.ts — cache local des PDF de lettres de voiture pour l'usage hors
 * ligne (g). Logique pure + un petit magasin à backend injectable, pour pouvoir
 * tester sans IndexedDB (le backend réel vit dans app.js, adossé à IndexedDB).
 * Port TypeScript de front/assets/pdf-cache.js (logique identique).
 *
 * Règle métier : on entretient un PDF hors-ligne uniquement pour les lettres
 * NON signées appartenant au chauffeur connecté. Le cache est purgé à la
 * déconnexion (PdfCache.purge()).
 */

const PREFIX = "lv-pdf-";

export function pdfCacheKey(lvId: string | number): string {
  return PREFIX + lvId;
}

export interface PdfCacheLv {
  id?: string | number | null;
  statut?: string | null;
  chauffeur_id?: string | number | null;
}

/** Faut-il entretenir un PDF hors-ligne pour cette lettre ? */
export function shouldCachePdf(
  lv: PdfCacheLv | null | undefined,
  chauffeurId: string | number | null | undefined,
): boolean {
  if (!lv || lv.id == null) return false;
  if (lv.statut === "signee") return false;
  if (chauffeurId == null) return false;
  return lv.chauffeur_id === chauffeurId;
}

/** « généré le JJ/MM à HH:MM » à partir d'un timestamp (ms). */
export function formatGeneratedAt(ts: number | string | Date): string {
  const d = new Date(ts);
  const pad = (n: number): string => String(n).padStart(2, "0");
  return `généré le ${pad(d.getDate())}/${pad(d.getMonth() + 1)} à ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Valeur stockée pour une lettre. */
export interface PdfCacheEntry<B = Blob> {
  blob: B;
  generatedAt: number;
  lvId: string | number;
}

/** backend : { get(key)->val|undefined, put(key,val), delete(key), keys()->array } */
export interface PdfCacheBackend<B = Blob> {
  get(key: string): Promise<PdfCacheEntry<B> | undefined | null> | PdfCacheEntry<B> | undefined | null;
  put(key: string, value: PdfCacheEntry<B>): Promise<unknown> | unknown;
  delete(key: IDBValidKey): Promise<unknown> | unknown;
  keys(): Promise<readonly IDBValidKey[] | null | undefined> | readonly IDBValidKey[] | null | undefined;
}

/**
 * Les valeurs stockées : { blob, generatedAt, lvId }.
 */
export class PdfCache<B = Blob> {
  backend: PdfCacheBackend<B>;

  constructor(backend: PdfCacheBackend<B>) {
    this.backend = backend;
  }

  async put(lvId: string | number, blob: B, ts: number): Promise<void> {
    await this.backend.put(pdfCacheKey(lvId), { blob, generatedAt: ts, lvId });
  }

  async get(lvId: string | number): Promise<PdfCacheEntry<B> | null> {
    const v = await this.backend.get(pdfCacheKey(lvId));
    return v || null;
  }

  async purge(): Promise<void> {
    const keys = (await this.backend.keys()) || [];
    for (const k of keys) {
      if (String(k).startsWith(PREFIX)) await this.backend.delete(k);
    }
  }
}
