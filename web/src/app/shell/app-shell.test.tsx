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
    boot("/react/");
    expect(await screen.findByRole("heading", { name: "Application indisponible" }, { timeout: 5000 })).toBeTruthy();
  });

  it("accueil chauffeur par défaut (#/mes-lv), menu chauffeur", async () => {
    boot("/react/?demo=1");
    await waitFor(() => expect(window.location.hash).toBe("#/mes-lv"));
    expect(await screen.findByRole("heading", { level: 1, name: "Mes lettres de voiture" }, { timeout: 5000 })).toBeTruthy();
    const nav = screen.getByRole("navigation", { name: "Sections chauffeur" });
    expect(within(nav).getByRole("link", { name: "Aujourd'hui" })).toBeTruthy();
    expect(within(nav).queryByRole("link", { name: "Clients" })).toBeNull();
    // une seule entrée active
    expect(within(nav).getAllByRole("link").filter((a) => a.getAttribute("aria-current") === "page")).toHaveLength(1);
  });

  it("une route bureau bascule la vue en Bureau et la mémorise", async () => {
    boot("/react/?demo=1#/planning");
    expect(await screen.findByRole("heading", { level: 1, name: "Planning" }, { timeout: 5000 })).toBeTruthy();
    expect(screen.getByRole("navigation", { name: "Sections bureau" })).toBeTruthy();
    await waitFor(() => expect(localStorage.getItem(STORAGE.local.viewMode)).toBe("bureau"));
  });

  it("le sélecteur Chauffeur | Bureau ouvre l'accueil du mode", async () => {
    boot("/react/?demo=1#/dashboard");
    const tab = (await screen.findAllByRole("tab", { name: "Chauffeur" }))[0]!; // en-tête (mobile) et menu (ordinateur) : même bascule
    fireEvent.mouseDown(tab, { button: 0 });
    fireEvent.click(tab);
    await waitFor(() => expect(window.location.hash).toBe("#/mes-lv"));
  });

  it("route inconnue : retour à l'accueil du mode", async () => {
    boot("/react/?demo=1#/nimporte-quoi");
    await waitFor(() => expect(window.location.hash).toBe("#/mes-lv"));
  });

  it("?screen= de front/ ouvre l'écran demandé", async () => {
    boot("/react/?demo=1&screen=tableau-de-bord");
    expect(await screen.findByRole("heading", { level: 1, name: "Tableau de bord" })).toBeTruthy();
  });

  it("états standard forcés en démo : chargement, vide, erreur", async () => {
    const { unmount } = boot("/react/?demo=1&etat=chargement#/camions");
    expect((await screen.findByRole("status")).getAttribute("aria-busy")).toBe("true");
    unmount();
    const r2 = boot("/react/?demo=1&etat=erreur#/camions");
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Réessayer" })).toBeTruthy();
    r2.unmount();
    boot("/react/?demo=1&etat=vide#/camions");
    expect(await screen.findByRole("heading", { name: "Aucun camion." })).toBeTruthy();
  });
});
