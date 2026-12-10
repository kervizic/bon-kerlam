import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { App } from "@/App";
import { AppProviders } from "@/app/providers";
import { STORAGE } from "@/lib/storage-keys";
import { mockMatchMedia } from "@/test/match-media";

function boot(url: string) {
  window.history.replaceState(null, "", url);
  return render(
    <AppProviders>
      <App />
    </AppProviders>,
  );
}

describe("coquille (mode démo)", () => {
  beforeEach(() => mockMatchMedia(() => false)); // écran large, thème clair, animations normales

  it("hors démo sans /assets/config.js : écran « Application indisponible » (pas de plantage)", async () => {
    boot("/");
    expect(await screen.findByRole("heading", { name: "Application indisponible" }, { timeout: 5000 })).toBeTruthy();
  });

  it("accueil chauffeur par défaut : Bon (#/today) la première fois, menu chauffeur", async () => {
    boot("/?demo=1");
    await waitFor(() => expect(window.location.hash).toBe("#/today"));
    const nav = screen.getByRole("navigation", { name: "Menus chauffeur" });
    expect(within(nav).getByRole("link", { name: "Bon" })).toBeTruthy();
    expect(within(nav).queryByRole("link", { name: "Clients" })).toBeNull();
    // une seule entrée active
    expect(within(nav).getAllByRole("link").filter((a) => a.getAttribute("aria-current") === "page")).toHaveLength(1);
  });

  it("une route bureau bascule la vue en Bureau et la mémorise", async () => {
    boot("/?demo=1#/clients");
    expect(await screen.findByRole("heading", { level: 1, name: "Clients" }, { timeout: 5000 })).toBeTruthy();
    const nav = screen.getByRole("navigation", { name: "Menus bureau" });
    expect(within(nav).getAllByRole("link").map((a) => a.textContent)).toEqual(["Lettres", "Clients", "Entreprise", "Réglages"]);
    await waitFor(() => expect(localStorage.getItem(STORAGE.local.viewMode)).toBe("bureau"));
  });

  it("le sélecteur Chauffeur | Bureau ouvre l'accueil du mode", async () => {
    boot("/?demo=1#/lv");
    const tab = (await screen.findAllByRole("tab", { name: "Chauffeur" }))[0]!; // en-tête (mobile) et menu (ordinateur) : même bascule
    fireEvent.mouseDown(tab, { button: 0 });
    fireEvent.click(tab);
    await waitFor(() => expect(window.location.hash).toBe("#/mes-lv"));
  });

  it("route inconnue : retour à l'accueil du mode", async () => {
    boot("/?demo=1#/nimporte-quoi");
    await waitFor(() => expect(window.location.hash).toBe("#/today"));
  });

  it("?screen= de front/ ouvre l'écran demandé (ancien Tableau de bord : Lettres)", async () => {
    boot("/?demo=1&screen=tableau-de-bord");
    await waitFor(() => expect(window.location.hash).toBe("#/lv"));
  });

  it("anciennes adresses du bureau : redirigées vers leur section", async () => {
    boot("/?demo=1#/planning");
    await waitFor(() => expect(window.location.hash).toBe("#/lv"));
  });

  it("états standard forcés en démo : chargement, vide, erreur", async () => {
    const { unmount } = boot("/?demo=1&etat=chargement#/camions");
    await waitFor(() => expect(screen.getAllByRole("status").some((s) => s.getAttribute("aria-busy") === "true")).toBe(true));
    unmount();
    const r2 = boot("/?demo=1&etat=erreur#/camions");
    expect((await screen.findAllByRole("alert")).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: "Réessayer" }).length).toBeGreaterThan(0);
    r2.unmount();
    boot("/?demo=1&etat=vide#/camions");
    expect(await screen.findByRole("heading", { name: "Aucun camion." })).toBeTruthy();
  });
});
