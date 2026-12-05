/**
 * Export PDF d'une lettre (port de front/assets/app.js exportLvPdf / sharePdf) :
 * en ligne, PDF du worker (mis en cache local si c'est une lettre non signée du
 * chauffeur connecté) ; hors ligne ou en échec, dernière version en cache avec
 * la mention « Généré le … ». Puis visionneuse intégrée.
 */
import { useSyncExternalStore } from "react";
import { notifyError } from "@/lib/notify";
import { idbDelete, idbGet, idbKeys, idbSet } from "@/lib/offline/local-db";
import { PdfCache, formatGeneratedAt, shouldCachePdf } from "@/lib/logic/pdf-cache";
import type { LettreVoiture } from "@/lib/api/types";
import { onLogout } from "@/app/session";

export const pdfCache = new PdfCache<Blob>({
  get: (k) => idbGet("pdfcache", k),
  put: (k, v) => idbSet("pdfcache", k, v),
  delete: (k) => idbDelete("pdfcache", k),
  keys: () => idbKeys("pdfcache") as Promise<string[]>,
});

export interface PdfView {
  blob: Blob;
  filename: string;
  note: string | null;
}

// Cache PDF local purgé à la déconnexion (front/ logout : pdfCache.purge()).
onLogout(() => {
  if (refreshTimer) clearTimeout(refreshTimer);
  refreshTimer = null;
  return pdfCache.purge();
});

/* Régénération du PDF hors ligne (port de front/ schedulePdfCacheRefresh) :
   2,5 s après la dernière modification de la lettre ouverte, si elle est non
   signée, du chauffeur connecté et qu'on est en ligne ; silencieux en échec. */
export const PDF_REFRESH_DELAY_MS = 2500;
let refreshTimer: ReturnType<typeof setTimeout> | null = null;

export function schedulePdfCacheRefresh(
  lv: Pick<LettreVoiture, "id" | "statut" | "chauffeur_id"> | null,
  chauffeurId: number | null,
  online = navigator.onLine,
): boolean {
  if (!lv || lv.id == null || !shouldCachePdf(lv, chauffeurId) || !online) return false;
  if (refreshTimer) clearTimeout(refreshTimer);
  refreshTimer = setTimeout(async () => {
    refreshTimer = null;
    try {
      const { workerLvPdf } = await import("@/lib/api/data");
      await pdfCache.put(lv.id, await workerLvPdf(lv.id), Date.now());
    } catch {
      /* au mieux : silencieux */
    }
  }, PDF_REFRESH_DELAY_MS);
  return true;
}

let current: PdfView | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function closePdfViewer(): void {
  current = null;
  emit();
}

export function usePdfView(): PdfView | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
    () => null,
  );
}

export async function exportLvPdf(
  lv: Pick<LettreVoiture, "id" | "numero" | "statut" | "chauffeur_id"> | null,
  chauffeurId: number | null = null,
  online = navigator.onLine,
): Promise<void> {
  if (!lv || lv.id == null) {
    notifyError("Cette lettre n'est pas encore enregistrée : saisissez au moins un champ.");
    return;
  }
  const filename = `lettre-de-voiture-${lv.numero || lv.id}.pdf`;
  let blob: Blob | null = null;
  let note: string | null = null;
  if (online) {
    try {
      const { workerLvPdf } = await import("@/lib/api/data");
      blob = await workerLvPdf(lv.id);
      if (shouldCachePdf(lv, chauffeurId)) await pdfCache.put(lv.id, blob, Date.now()).catch(() => {});
    } catch {
      /* on tente le cache local */
    }
  }
  if (!blob) {
    const cached = await pdfCache.get(lv.id).catch(() => null);
    if (cached?.blob) {
      blob = cached.blob;
      note = formatGeneratedAt(cached.generatedAt);
    }
  }
  if (!blob) {
    notifyError("PDF indisponible hors ligne : aucune version enregistrée sur ce téléphone pour cette lettre.");
    return;
  }
  current = { blob, filename, note };
  emit();
}

/** Partage natif (iOS : « Enregistrer dans Fichiers », AirDrop…) sinon téléchargement. */
export async function sharePdf({ blob, filename }: PdfView): Promise<void> {
  const file = new File([blob], filename, { type: "application/pdf" });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: filename });
      return;
    } catch {
      /* annulé : repli téléchargement */
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
