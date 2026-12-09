import { beforeEach, describe, expect, it } from "vitest";
import { cleSessionDefinitive, recupererAncienneSession } from "./session-recuperation";
import { consommerDeconnexionVolontaire, lireJournalConnexion, noterArriveeConnexion, noterDeconnexionVolontaire } from "./journal-connexion";

describe("reprise de l'ancienne session de test (bonr)", () => {
  beforeEach(() => (localStorage.clear(), sessionStorage.clear()));
  const cle = cleSessionDefinitive("https://api.kerlam.fr")!;

  it("clé définitive = celle de supabase-js", () => expect(cle).toBe("sb-api-auth-token"));

  it("session définitive absente : reprise UNE fois, puis anciennes clés effacées", () => {
    localStorage.setItem("bonr-auth-token", "S");
    localStorage.setItem("bonr_theme", "sombre");
    sessionStorage.setItem("bonr_updated", "1");
    expect(recupererAncienneSession(cle)).toBe(true);
    expect(localStorage.getItem(cle)).toBe("S");
    expect(Object.keys(localStorage).filter((k) => k.startsWith("bonr"))).toEqual([]);
    expect(Object.keys(sessionStorage).filter((k) => k.startsWith("bonr"))).toEqual([]);
    expect(recupererAncienneSession(cle)).toBe(false);
  });

  it("session définitive présente : jamais écrasée", () => {
    localStorage.setItem(cle, "DEF");
    localStorage.setItem("bonr-auth-token", "ANCIENNE");
    expect(recupererAncienneSession(cle)).toBe(false);
    expect(localStorage.getItem(cle)).toBe("DEF");
    expect(localStorage.getItem("bonr-auth-token")).toBeNull();
  });
});

describe("journal local des arrivées sur la connexion", () => {
  beforeEach(() => (localStorage.clear(), sessionStorage.clear()));
  it("date + raison seulement, 20 entrées au plus", () => {
    for (let i = 0; i < 25; i++) noterArriveeConnexion("pas-de-session");
    const j = lireJournalConnexion();
    expect(j).toHaveLength(20);
    expect(Object.keys(j[0]!).sort()).toEqual(["le", "raison"]);
  });
  it("déconnexion volontaire notée une seule fois", () => {
    noterDeconnexionVolontaire();
    expect(lireJournalConnexion().map((e) => e.raison)).toEqual(["deconnexion-volontaire"]);
    expect(consommerDeconnexionVolontaire()).toBe(true);
    expect(consommerDeconnexionVolontaire()).toBe(false);
  });
});
