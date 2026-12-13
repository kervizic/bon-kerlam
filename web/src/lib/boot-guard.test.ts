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
  // Écran de démarrage écrit dans la page (index.html) : message « réseau lent » caché.
  document.body.innerHTML = `<div id="root"><div id="demarrage"><p>Ouverture…</p><div id="demarrage-lent" hidden><p>Le réseau est lent.</p><button type="button" id="demarrage-reessayer">Réessayer</button></div></div></div>`;
  // Après la bascule (09/12/2026) l'appli vit à la racine : portée « / ».
  new Function(bootGuardScript({ recoverKey: KEY, scope: "/", cachePrefix: STORAGE.cachePrefix, delayMs: 6000 }))();
  return { reload, unregisterReact, unregisterBeta, del };
}

const erreurFichier = (src: string) => {
  const ev = new Event("error");
  Object.defineProperty(ev, "target", { value: { src } });
  window.dispatchEvent(ev);
};

describe("garde-fou au démarrage (13/12/2026 : plus jamais d'effacement parce que le réseau traîne)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    sessionStorage.clear();
    (window as W).__bonBooted = false;
  });
  afterEach(() => vi.useRealTimers());

  it("pas démarré sous 6 s : RIEN n'est supprimé ni rechargé ; message « réseau lent » et bouton", async () => {
    const m = setup();
    expect(document.getElementById("demarrage-lent")!.hidden).toBe(true);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(m.unregisterReact).not.toHaveBeenCalled();
    expect(m.del).not.toHaveBeenCalled();
    expect(m.reload).not.toHaveBeenCalled();
    expect(document.getElementById("demarrage-lent")!.hidden).toBe(false);
  });

  it("« Réessayer » recharge la page, sans rien vider", async () => {
    const m = setup();
    await vi.advanceTimersByTimeAsync(6000);
    document.getElementById("demarrage-reessayer")!.click();
    await vi.advanceTimersByTimeAsync(2000);
    expect(m.reload).toHaveBeenCalledOnce();
    expect(m.del).not.toHaveBeenCalled();
    expect(m.unregisterReact).not.toHaveBeenCalled();
  });

  it("configuration injoignable (hors ligne) : rien n'est supprimé", async () => {
    const m = setup();
    erreurFichier("https://bon.kerlam.fr/assets/config.js");
    await vi.advanceTimersByTimeAsync(10_000);
    expect(m.del).not.toHaveBeenCalled();
    expect(m.reload).not.toHaveBeenCalled();
  });

  it("vraie erreur sur un de nos fichiers d'appli : désinscrit le SW, vide NOS caches, recharge une fois", async () => {
    const m = setup();
    erreurFichier("https://bon.kerlam.fr/assets/index-abc.js");
    await vi.advanceTimersByTimeAsync(1200);
    expect(m.unregisterReact).toHaveBeenCalledOnce();
    expect(m.unregisterBeta).toHaveBeenCalledOnce();
    expect(m.del).toHaveBeenCalledTimes(2); // precache Workbox + ancien cache de la bêta, jamais « autre-cache »
    expect(m.reload).toHaveBeenCalledOnce();
    expect(sessionStorage.getItem(KEY)).toBe("1");
  });

  it("erreur d'exécution d'un de nos scripts au démarrage : même récupération", async () => {
    const m = setup();
    const ev = new ErrorEvent("error", { filename: "https://bon.kerlam.fr/assets/index-abc.js", message: "boom" });
    window.dispatchEvent(ev);
    await vi.advanceTimersByTimeAsync(1200);
    expect(m.reload).toHaveBeenCalledOnce();
    expect(m.del).toHaveBeenCalledTimes(2);
  });

  it("anti-boucle : déjà tenté dans cet onglet -> aucun second rechargement", async () => {
    sessionStorage.setItem(KEY, "1");
    const m = setup();
    erreurFichier("https://bon.kerlam.fr/assets/index-abc.js");
    await vi.advanceTimersByTimeAsync(2000);
    expect(m.reload).not.toHaveBeenCalled();
  });

  it("démarrage réussi : rien n'est fait, message jamais montré, drapeau effacé", async () => {
    const m = setup();
    markBooted();
    sessionStorage.setItem(KEY, "1");
    erreurFichier("https://bon.kerlam.fr/assets/index-abc.js");
    await vi.advanceTimersByTimeAsync(8000);
    expect(m.reload).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(KEY)).toBeNull();
    expect(document.getElementById("demarrage-lent")!.hidden).toBe(true);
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
