import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DELAI_DEMARRAGE_MS, avecDelai, sessionLocale } from "./delai-demarrage";

describe("délai maximal des appels de démarrage", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("6 s", () => expect(DELAI_DEMARRAGE_MS).toBe(6000));

  it("réponse à temps : la valeur", async () => {
    const r = avecDelai(Promise.resolve(42), 6000);
    await expect(r).resolves.toEqual({ ok: true, valeur: 42 });
  });

  it("réponse trop lente : « délai » au bout de 6 s, la promesse d'origine continue", async () => {
    let fin!: (v: number) => void;
    const lente = new Promise<number>((r) => (fin = r));
    const r = avecDelai(lente, 6000);
    await vi.advanceTimersByTimeAsync(5999);
    let res: unknown = "en cours";
    void r.then((x) => (res = x));
    await vi.advanceTimersByTimeAsync(0);
    expect(res).toBe("en cours");
    await vi.advanceTimersByTimeAsync(1);
    expect(res).toEqual({ ok: false, delai: true });
    fin(7);
    await expect(lente).resolves.toBe(7);
  });

  it("échec avant le délai : l'erreur remonte (repli habituel)", async () => {
    await expect(avecDelai(Promise.reject(new Error("Failed to fetch")), 6000)).rejects.toThrow("Failed to fetch");
  });
});

describe("session enregistrée sur le téléphone (repli quand le serveur traîne)", () => {
  beforeEach(() => localStorage.clear());
  it("lit l'utilisateur de la session supabase enregistrée", () => {
    localStorage.setItem("sb-api-auth-token", JSON.stringify({ access_token: "x", user: { id: "u1", email: "Marc@kerlam.fr" } }));
    expect(sessionLocale()).toEqual({ user: { id: "u1", email: "Marc@kerlam.fr" } });
  });
  it("aucune session ou illisible : null", () => {
    expect(sessionLocale()).toBeNull();
    localStorage.setItem("sb-api-auth-token", "{pas du json");
    expect(sessionLocale()).toBeNull();
  });
});

describe("session enregistrée sous la clé réelle du client (13/12/2026, iPhone hors réseau)", () => {
  beforeEach(() => localStorage.clear());
  it("clé donnée par le client (en production : « undefined ») : lue en priorité", () => {
    localStorage.setItem("undefined", JSON.stringify({ user: { id: "u2", email: "manu@kerlam.fr" } }));
    expect(sessionLocale("undefined")).toEqual({ user: { id: "u2", email: "manu@kerlam.fr" } });
  });
  it("clé inconnue : repli sur les clés sb-…-auth-token", () => {
    localStorage.setItem("sb-api-auth-token", JSON.stringify({ user: { id: "u3", email: null } }));
    expect(sessionLocale(null)).toEqual({ user: { id: "u3", email: null } });
  });
});

describe("démarrage dégradé : une seule attente, pas une par appel", () => {
  it("drapeau posé une fois, relu partout", async () => {
    const m = await import("./delai-demarrage");
    expect(m.demarrageDegrade()).toBe(false);
    m.marquerDemarrageDegrade();
    expect(m.demarrageDegrade()).toBe(true);
    expect(m.delaiAppel()).toBeLessThan(1000);
    m.reinitialiserDemarrage();
    expect(m.delaiAppel()).toBe(6000);
  });
});
