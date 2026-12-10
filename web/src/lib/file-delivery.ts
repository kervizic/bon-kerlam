/*
 * Remise d'un fichier SANS JAMAIS QUITTER LA PAGE (repris de kertec.fr : app/src/lib/file-delivery.ts
 * et la décision pure de app/src/legacy/file-delivery.js, 08/12/2026 ; correctif « Télécharger »
 * du 10/12/2026, kertec.fr de6042e). Le fichier est d'abord en MÉMOIRE (blob), puis :
 *   - « share »    : MOBILE / TABLETTE seulement (iPhone, iPad, Android) : feuille de partage du
 *                    système (« Enregistrer l'image », « Enregistrer dans Fichiers »…) ;
 *   - « download » : ORDINATEUR (macOS, Windows, Linux, ChromeOS) ou appareil inconnu : lien
 *                    `download` sur le blob, le fichier arrive dans Téléchargements, la page reste.
 * Racine du correctif : « partage de fichiers possible » n'implique PAS « mobile » (Safari macOS,
 * Chrome Windows / ChromeOS savent partager ; la feuille macOS n'offre aucun « Enregistrer sur le
 * Mac »). L'appareil est lu à UN SEUL endroit (`currentDeviceEnv`) et jugé par `isMobileDevice`
 * (pure). Jamais d'URL ouverte, jamais d'onglet.
 */

/** Environnement de l'appareil (lu par `currentDeviceEnv`, seul lecteur du navigateur). */
export interface DeviceEnv {
  userAgent?: string;
  maxTouchPoints?: number;
  /** `(pointer: coarse)` : pointeur principal grossier (doigt). */
  coarsePointer?: boolean;
  /** `(hover: none)` : pas de survol. */
  noHover?: boolean;
  /** navigator.userAgentData.mobile (Chromium), quand il est fourni. */
  uaDataMobile?: boolean;
}

/**
 * Téléphone ou tablette ? Décision PURE :
 * - userAgentData.mobile vrai -> mobile ;
 * - UA Android / iPhone / iPad / iPod / « Mobi » -> mobile ;
 * - UA « Macintosh » ET écran tactile (maxTouchPoints > 1) -> iPad (iPadOS 13+ se présente en Mac ;
 *   un vrai Mac a maxTouchPoints = 0) ;
 * - sinon mobile seulement si pointeur grossier ET pas de survol (un PC portable tactile garde
 *   souris / pavé en principal : ordinateur).
 */
export function isMobileDevice(env: DeviceEnv | null | undefined): boolean {
  const e = env ?? {};
  if (e.uaDataMobile === true) return true;
  const ua = String(e.userAgent ?? "");
  if (/Android|iPhone|iPad|iPod|Mobi/i.test(ua)) return true;
  if (/Macintosh/.test(ua) && Number(e.maxTouchPoints ?? 0) > 1) return true;
  return !!(e.coarsePointer && e.noHover);
}

/** SEUL endroit qui lit l'environnement réel de l'appareil (aucun sniffing chez les appelants). */
export function currentDeviceEnv(): DeviceEnv {
  if (typeof navigator === "undefined") return {};
  const mq = (q: string) => {
    try {
      return typeof window !== "undefined" && !!window.matchMedia?.(q).matches;
    } catch {
      return false;
    }
  };
  const uaData = (navigator as Navigator & { userAgentData?: { mobile?: boolean } }).userAgentData;
  return {
    userAgent: navigator.userAgent ?? "",
    maxTouchPoints: navigator.maxTouchPoints ?? 0,
    coarsePointer: mq("(pointer: coarse)"),
    noHover: mq("(hover: none)"),
    uaDataMobile: uaData ? uaData.mobile === true : undefined,
  };
}

/** Décision pure : partage seulement si blob en main ET mobile ET partage de fichiers possible ;
 *  sinon téléchargement. `mobile` absent = ordinateur. */
export function chooseDelivery(caps: { hasBlob: boolean; hasShare: boolean; canShareFiles: boolean; mobile?: boolean }): "share" | "download" {
  return caps.hasBlob && caps.mobile === true && caps.canShareFiles && caps.hasShare ? "share" : "download";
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

/** Mode de remise de fichiers en mémoire sur cet appareil : LA décision unique (fichier courant,
 *  « tout télécharger »…). Aucun appelant ne teste canShare en direct. */
export function deliveryModeFiles(files: File[]): "share" | "download" {
  return chooseDelivery({
    hasBlob: files.length > 0,
    hasShare: typeof navigator !== "undefined" && typeof navigator.share === "function",
    canShareFiles: files.length > 0 && typeof navigator?.canShare === "function" && navigator.canShare({ files }),
    mobile: isMobileDevice(currentDeviceEnv()),
  });
}

/** Mode de remise d'un blob sur cet appareil. */
export function deliveryMode(blob: Blob, name: string): "share" | "download" {
  const file = asFile(blob, name);
  return file ? deliveryModeFiles([file]) : "download";
}

/**
 * Remet un blob déjà en mémoire. À appeler SYNCHRONEMENT dans le toucher : iOS exige un geste
 * pour navigator.share. Feuille annulée = rien ; autre échec = téléchargement.
 */
export function shareOrSave(blob: Blob, name: string) {
  const file = asFile(blob, name);
  if (file && deliveryMode(blob, name) === "share") {
    partagerOuEnregistrer([file], name, () => saveBlob(blob, name));
    return;
  }
  saveBlob(blob, name);
}

/** Feuille de partage (appelée SYNCHRONEMENT dans le toucher) ; annulation (AbortError) = rien ;
 *  tout autre échec, même immédiat = `repli` (téléchargement). */
export function partagerOuEnregistrer(files: File[], title: string, repli: () => void | Promise<void>) {
  const echec = (err: unknown) => {
    if ((err as { name?: string } | null)?.name !== "AbortError") void repli();
  };
  try {
    navigator.share({ files, title }).catch(echec);
  } catch (err) {
    echec(err);
  }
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
