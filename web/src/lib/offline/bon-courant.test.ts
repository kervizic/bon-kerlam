import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { publierBonCourant, useClientBonCourant } from "./bon-courant";
import { viderVuesMemorisees } from "./vue-memorisee";

describe("client du bon en cours (onglet Documents)", () => {
  beforeEach(() => localStorage.clear());

  it("aucun bon publié : pas de client", () => {
    const { result } = renderHook(() => useClientBonCourant("a@kerlam.fr"));
    expect(result.current).toBeNull();
  });

  it("suit le client du bon, mémorisé par compte, sans e-mail en clair", () => {
    const { result } = renderHook(() => useClientBonCourant("A@kerlam.fr"));
    act(() => publierBonCourant("a@kerlam.fr", { lvId: 10, clientId: 6 }));
    expect(result.current).toBe(6);
    act(() => publierBonCourant("a@kerlam.fr", { lvId: 10, clientId: 2 }));
    expect(result.current).toBe(2);
    act(() => publierBonCourant("a@kerlam.fr", { lvId: 10, clientId: null }));
    expect(result.current).toBeNull();
    expect(JSON.stringify({ ...localStorage })).not.toContain("kerlam.fr");
    // Autre compte : rien.
    expect(renderHook(() => useClientBonCourant("b@kerlam.fr")).result.current).toBeNull();
  });

  it("vidé à la déconnexion avec les vues mémorisées", () => {
    publierBonCourant("a@kerlam.fr", { lvId: 1, clientId: 6 });
    viderVuesMemorisees();
    expect(renderHook(() => useClientBonCourant("a@kerlam.fr")).result.current).toBeNull();
  });
});
