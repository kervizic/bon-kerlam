/*
 * Remise d'un fichier SANS JAMAIS QUITTER LA PAGE (repris de kertec.fr : app/src/lib/file-delivery.ts
 * et la décision pure de app/src/legacy/file-delivery.js, 08/12/2026). Le fichier est d'abord en
 * MÉMOIRE (blob), puis :
 *   - « share »    : feuille de partage du système (iOS / Android : « Enregistrer… »), par-dessus la page ;
 *   - « download » : lien `download` sur le blob, la page reste affichée.
 * Jamais d'URL ouverte, jamais d'onglet.
 */

/** Décision pure (testable) : blob en main + partage de fichiers possible -> partage, sinon téléchargement. */
export function chooseDelivery(caps: { hasBlob: boolean; hasShare: boolean; canShareFiles: boolean }): "share" | "download" {
  return caps.hasBlob && caps.canShareFiles && caps.hasShare ? "share" : "download";
}

export function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function asFile(blob: Blob, name: string): File | null {
  try {
    return new File([blob], name, { type: blob.type || "application/octet-stream" });
  } catch {
    return null;
  }
}

/** Mode de remise d'un blob sur cet appareil. */
export function deliveryMode(blob: Blob, name: string): "share" | "download" {
  const file = asFile(blob, name);
  return chooseDelivery({
    hasBlob: true,
    hasShare: typeof navigator.share === "function",
    canShareFiles: !!(file && typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })),
  });
}

/**
 * Remet un blob déjà en mémoire. À appeler SYNCHRONEMENT dans le toucher : iOS exige un geste
 * pour navigator.share. Feuille annulée = rien ; autre échec = téléchargement.
 */
export function shareOrSave(blob: Blob, name: string) {
  const file = asFile(blob, name);
  if (file && deliveryMode(blob, name) === "share") {
    navigator.share({ files: [file], title: name }).catch((err: { name?: string }) => {
      if (err?.name !== "AbortError") saveBlob(blob, name);
    });
    return;
  }
  saveBlob(blob, name);
}

/** Le toucher est-il encore « actif » (iOS : navigator.share autorisé) ? Inconnu = oui. */
export function gestureStillActive(): boolean {
  const ua = (navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation;
  return ua ? ua.isActive : true;
}

/** Charge une URL (signée ou d'objet) en mémoire, sans jamais l'ouvrir. */
export async function fetchBlob(url: string | null | undefined): Promise<Blob | null> {
  if (!url) return null;
  try {
    const resp = await fetch(url);
    return resp.ok ? await resp.blob() : null;
  } catch {
    return null;
  }
}
