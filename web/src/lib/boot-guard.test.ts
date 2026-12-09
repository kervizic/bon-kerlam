import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bootGuardScript } from "./boot-guard";
import { canAutoApplyUpdate, markBooted, markUpdateAttempt, settleUpdateAttempt } from "./app-update";
import { STORAGE } from "./storage-keys";

const KEY = STORAGE.session.blankRecovered;
type W = Window & { __bonBooted?: boolean };

function setup() {
  const reload = vi.fn();
  const unregisterReact = vi.fn(async () => true);
  const unregisterBeta = vi.fn(async () => true);
  const del = vi.fn(async () => true);
  Object.defineProperty(window, "location", { value: { ...window.location, reload }, configurable: true });
  Object.defineProperty(navigator, "serviceWorker", {
    value: {
      getRegistrations: async () => [
        { scope: "https://bon.kerlam.fr/", unregister: unregisterReact },
        { scope: "https://bon.kerlam.fr/sous-portee/", unregister: unregisterBeta },
      ],
    },
    configurable: true,
  });
  Object.defineProperty(window, "caches", {
    value: { keys: async () => [`${STORAGE.cachePrefix}-precache-v2-https://bon.kerlam.fr/`, "bon-kerlam-0.1.0-beta.38.2", "autre-cache"], delete: del },
    configurable: true,
  });
  // Après la bascule (09/12/2026) l'appli vit à la racine : portée « / ».
  new Function(bootGuardScript({ recoverKey: KEY, scope: "/", cachePrefix: STORAGE.cachePrefix, delayMs: 8000 }))();
  return { reload, unregisterReact, unregisterBeta, del };
}

describe("garde-fou anti page blanche (front/index.html, beta.25)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    sessionStorage.clear();
    (window as W).__bonBooted = false;
  });
  afterEach(() => vi.useRealTimers());

  it("pas démarré sous 8 s : désinscrit le SW de l'appli, vide NOS caches (bêta comprise), recharge une fois", async () => {
    const m = setup();
    await vi.advanceTimersByTimeAsync(8000);
    expect(m.unregisterReact).toHaveBeenCalledOnce();
    expect(m.unregisterBeta).toHaveBeenCalledOnce(); // à la racine, tout SW de l'origine est le nôtre
    expect(m.del).toHaveBeenCalledTimes(2); // precache Workbox + ancien cache de la bêta, jamais « autre-cache »
    expect(m.reload).toHaveBeenCalledOnce();
    expect(sessionStorage.getItem(KEY)).toBe("1");
  });

  it("anti-boucle : déjà tenté dans cet onglet -> aucun second rechargement", async () => {
    sessionStorage.setItem(KEY, "1");
    const m = setup();
    await vi.advanceTimersByTimeAsync(8000);
    expect(m.reload).not.toHaveBeenCalled();
  });

  it("démarrage réussi : rien n'est fait et le drapeau est effacé", async () => {
    const m = setup();
    markBooted();
    sessionStorage.setItem(KEY, "1");
    await vi.advanceTimersByTimeAsync(8000);
    expect(m.reload).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(KEY)).toBeNull();
  });

  it("un de nos fichiers échoue avant le démarrage : récupération après 1,2 s", async () => {
    const m = setup();
    const ev = new Event("error");
    Object.defineProperty(ev, "target", { value: { src: "https://bon.kerlam.fr/react/assets/index-abc.js" } });
    window.dispatchEvent(ev);
    await vi.advanceTimersByTimeAsync(1200);
    expect(m.reload).toHaveBeenCalledOnce();
  });
});

describe("garde anti-boucle de mise à jour (app-version.js : bon_update_target)", () => {
  beforeEach(() => sessionStorage.clear());

  it("première mise à jour : rechargement automatique permis", () => {
    expect(canAutoApplyUpdate("b1")).toBe(true);
  });

  it("déjà tenté de quitter ce build : plus de rechargement automatique", () => {
    markUpdateAttempt("b1");
    settleUpdateAttempt("b1");
    expect(canAutoApplyUpdate("b1")).toBe(false);
  });

  it("arrivé sur le nouveau build : drapeau effacé, prochaine mise à jour permise", () => {
    markUpdateAttempt("b1");
    settleUpdateAttempt("b2");
    expect(sessionStorage.getItem(STORAGE.session.updateTarget)).toBeNull();
    expect(canAutoApplyUpdate("b2")).toBe(true);
  });
});

describe("mise à jour : tests portés de app-version.test.mjs", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("signature intégrée ouverte -> on attend, puis on recharge à la fermeture", async () => {
    const { createUpdateScheduler, markBusy } = await import("./app-update");
    const apply = vi.fn();
    const release = markBusy("signature");
    const s = createUpdateScheduler(apply, { retryMs: 100 });
    s.request();
    await vi.advanceTimersByTimeAsync(300);
    expect(apply).not.toHaveBeenCalled();
    release();
    await vi.advanceTimersByTimeAsync(100);
    expect(apply).toHaveBeenCalledOnce();
    s.dispose();
  });

  it("champ en focus -> on attend, puis on recharge au focusout", async () => {
    const { createUpdateScheduler } = await import("./app-update");
    const input = document.createElement("input");
    document.body.append(input);
    input.focus();
    const apply = vi.fn();
    const s = createUpdateScheduler(apply, { retryMs: 10_000 });
    s.request();
    expect(apply).not.toHaveBeenCalled();
    input.blur();
    await vi.advanceTimersByTimeAsync(60);
    expect(apply).toHaveBeenCalledOnce();
    s.dispose();
    input.remove();
  });
});
