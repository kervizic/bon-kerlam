// Repris de kertec.fr (app/src/features/viewer/viewer-types.ts, 08/12/2026), commentaires adaptés.
/*
 * Types et utilitaires LÉGERS de la visionneuse : importés par les écrans sans charger la
 * visionneuse elle-même (chargée à la demande, cf. viewer-lazy.tsx).
 */
export interface ViewerItem {
  id: string;
  /** Nom du fichier d'ORIGINE (téléchargement, mention discrète). */
  name: string;
  /** Charge l'ORIGINAL (seul fichier jamais remis à l'utilisateur). */
  load: () => Promise<Blob | null>;
  /** Aperçu PDF (affichage seulement), si disponible ; télécharger remet TOUJOURS l'original. */
  loadApercu?: (() => Promise<Blob | null>) | null;
  /** Titre propre à l'élément (photos : « Avant · Tour n°1 ») ; sinon le titre du groupe. */
  title?: string;
  /** Vignette affichée tout de suite (photos). */
  thumb?: string | null;
  /** Original déjà en mémoire (photo en attente d'envoi). */
  blob?: Blob | null;
  /** Continuité vignette -> plein écran (photos). */
  layoutId?: string;
  deletable?: boolean;
}

export interface ViewerProps {
  open: boolean;
  items: ViewerItem[];
  startId: string | null;
  /** Titre du groupe (type de document, ligne de tour…). */
  title: string;
  noun: "photo" | "document";
  /** Nom de l'archive « Tous » (sans extension). */
  zipName: string;
  onClose: () => void;
  /** Suppression confirmée (éléments `deletable`) ; renvoie un message d'erreur ou null. */
  onDelete?: (item: ViewerItem) => Promise<string | null>;
  /** Élément qui reprend le focus à la fermeture. */
  returnFocus?: (id: string) => HTMLElement | null;
}


/**
 * Élément qui ouvre la visionneuse (icône, ligne) : Safari ne donne pas le focus au bouton touché,
 * on le mémorise donc au toucher pour lui rendre le focus à la fermeture.
 */
let pendingOpener: HTMLElement | null = null;
export function rememberOpener(el: HTMLElement | null) { pendingOpener = el; }
export function takeOpener(): HTMLElement | null { const el = pendingOpener; pendingOpener = null; return el; }
