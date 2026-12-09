import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it } from "vitest";
import { empreinteCompte, hydraterVues, memoriserVues, viderVuesMemorisees } from "./vue-memorisee";

const lettres = [{ id: 1, numero: "KER-1" }];

describe("dernière vue mémorisée", () => {
  beforeEach(() => localStorage.clear());

  it("succès réseau mémorisé puis réinjecté (périmé) pour le même compte", async () => {
    const a = new QueryClient();
    const stop = memoriserVues(a, "Chauffeur.A@kerlam.fr");
    await a.fetchQuery({ queryKey: ["lettres-voiture"], queryFn: async () => lettres });
    stop();
    const b = new QueryClient();
    hydraterVues(b, "chauffeur.a@kerlam.fr");
    expect(b.getQueryData(["lettres-voiture"])).toEqual(lettres);
    expect(b.getQueryState(["lettres-voiture"])!.dataUpdatedAt).toBe(1); // rafraîchie aussitôt
  });

  it("changement de compte : aucune donnée de l'ancien compte, et ses vues sont effacées", async () => {
    const a = new QueryClient();
    const stop = memoriserVues(a, "a@kerlam.fr");
    await a.fetchQuery({ queryKey: ["lettres-voiture"], queryFn: async () => lettres });
    stop();
    const b = new QueryClient();
    hydraterVues(b, "b@kerlam.fr");
    expect(b.getQueryData(["lettres-voiture"])).toBeUndefined();
    expect(Object.keys(localStorage).some((k) => k.includes(empreinteCompte("a@kerlam.fr")))).toBe(false);
  });

  it("l'e-mail n'est jamais stocké en clair ; déconnexion = tout vidé ; valeur illisible ignorée", async () => {
    const a = new QueryClient();
    const stop = memoriserVues(a, "a@kerlam.fr");
    await a.fetchQuery({ queryKey: ["clients"], queryFn: async () => [{ id: 9 }] });
    await a.fetchQuery({ queryKey: ["articles"], queryFn: async () => [{ id: 1 }] }); // non listée
    stop();
    expect(Object.keys(localStorage).join(" ")).not.toContain("kerlam.fr");
    expect(Object.keys(localStorage).filter((k) => k.includes('["articles"]'))).toHaveLength(0);
    localStorage.setItem(Object.keys(localStorage)[0]!, "{illisible");
    const b = new QueryClient();
    hydraterVues(b, "a@kerlam.fr");
    expect(b.getQueryData(["clients"])).toBeUndefined();
    viderVuesMemorisees();
    expect(Object.keys(localStorage).filter((k) => k.includes("vue_memorisee"))).toHaveLength(0);
  });
});
