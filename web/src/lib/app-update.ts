/**
 * Mise à jour de l'application au « moment calme », portée de
 * front/assets/app-version.js : on ne recharge JAMAIS pendant une saisie
 * (champ focalisé), une signature ouverte, un envoi en cours ou avec des
 * écritures en file hors ligne, ni onglet masqué. Sinon on réessaie toutes les
 * 4 s, et aussi dès qu'un champ perd le focus ou que la synchro change.
 */
import { getSyncSnapshot, subscribeSync } from "./sync-status";
import { STORAGE } from "./storage-keys";
import { readStorage, writeStorage } from "./safe-storage";

/** app-version.js : RETRY_WHEN_BUSY_MS. */
export const RETRY_WHEN_BUSY_MS = 4000;

/* Activités qui interdisent le rechargement (ex. « signature » : feuille de
   signature ouverte, équivalent de #embed-sign-sheet visible dans front/). */
const busy = new Set<string>();

export function markBusy(reason: string): () => void {
  busy.add(reason);
  return () => {
    busy.delete(reason);
  };
}

export function isBusy(): boolean {
  return busy.size > 0;
}

export function isFieldFocused(el: Element | null = typeof document === "undefined" ? null : document.activeElement): boolean {
  if (!el) return false;
  const tag = el.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  return (el as HTMLElement).isContentEditable === true;
}

export function isCalmMoment(): boolean {
  const s = getSyncSnapshot();
  return (
    s.queueLength === 0 &&
    s.pendingSaves === 0 &&
    !isBusy() &&
    !isFieldFocused() &&
    (typeof document === "undefined" || document.visibilityState !== "hidden")
  );
}

/** Après le rechargement : toast « Application mise à jour. » (front : bon_updated). */
export function markJustUpdated(): void {
  writeStorage(STORAGE.session.updated, "1", "session");
}

export function consumeJustUpdated(): boolean {
  if (readStorage(STORAGE.session.updated, "session") !== "1") return false;
  writeStorage(STORAGE.session.updated, null, "session");
  return true;
}

export interface UpdateScheduler {
  /** Demande l'application de la mise à jour dès le prochain moment calme. */
  request(): void;
  /** Vrai si une mise à jour attend un moment calme. */
  readonly pending: boolean;
  dispose(): void;
}

/**
 * Planificateur : `apply` (ex. `updateServiceWorker(true)`) n'est appelé qu'au
 * moment calme, une seule fois. `isCalm` est injectable pour les tests.
 */
export function createUpdateScheduler(
  apply: () => void | Promise<void>,
  { isCalm = isCalmMoment, retryMs = RETRY_WHEN_BUSY_MS }: { isCalm?: () => boolean; retryMs?: number } = {},
): UpdateScheduler {
  let pending = false;
  let done = false;
  let timer: ReturnType<typeof setInterval> | null = null;

  const clear = () => {
    if (timer) clearInterval(timer);
    timer = null;
  };
  const attempt = () => {
    if (!pending || done) return;
    if (!isCalm()) {
      timer ??= setInterval(attempt, retryMs);
      return;
    }
    clear();
    done = true;
    pending = false;
    markJustUpdated();
    void apply();
  };
  const onFocusOut = () => {
    if (pending) setTimeout(attempt, 50);
  };
  const unsubscribe = subscribeSync(() => {
    if (pending) attempt();
  });
  if (typeof document !== "undefined") document.addEventListener("focusout", onFocusOut, true);

  return {
    request() {
      if (done) return;
      pending = true;
      attempt();
    },
    get pending() {
      return pending;
    },
    dispose() {
      clear();
      unsubscribe();
      if (typeof document !== "undefined") document.removeEventListener("focusout", onFocusOut, true);
    },
  };
}

/* ------------------------------------------------------------------------
 * Garde anti-boucle (front/ app-version.js : bon_update_target /
 * bon_update_version). Avant d'appliquer une mise à jour, on mémorise le build
 * qu'on quitte. Si, après rechargement, on tourne TOUJOURS sur ce build et
 * qu'une mise à jour est encore annoncée, on ne recharge plus tout seul (le
 * bouton du toast reste disponible). Arrivé sur un autre build : drapeau effacé.
 * ---------------------------------------------------------------------- */

/** Build courant (injecté par vite.config.ts ; « dev » hors build). */
export const BUILD_ID: string = String(import.meta.env.VITE_BUILD_ID ?? "dev");

export function markUpdateAttempt(buildId: string = BUILD_ID): void {
  writeStorage(STORAGE.session.updateTarget, buildId, "session");
}

/** Faux si on a déjà tenté de quitter ce build : pas de second rechargement automatique. */
export function canAutoApplyUpdate(buildId: string = BUILD_ID): boolean {
  return readStorage(STORAGE.session.updateTarget, "session") !== buildId;
}

/** Au démarrage : arrivé sur un autre build, la tentative précédente a réussi. */
export function settleUpdateAttempt(buildId: string = BUILD_ID): void {
  const target = readStorage(STORAGE.session.updateTarget, "session");
  if (target != null && target !== buildId) writeStorage(STORAGE.session.updateTarget, null, "session");
}

/** Démarrage réussi : désarme le garde-fou anti page blanche (boot-guard.js). */
export function markBooted(): void {
  (window as Window & { __bonBooted?: boolean }).__bonBooted = true;
  writeStorage(STORAGE.session.blankRecovered, null, "session");
}
