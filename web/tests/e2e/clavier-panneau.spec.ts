/**
 * Panneau du bas avec clavier (simulé : visualViewport réduit de 340 px par le bas).
 * La hauteur suit la zone visible : la liste va jusqu'au bord du clavier, sans bande morte,
 * et le champ de recherche reste visible. Seul un vrai iPhone confirme le rendu iOS.
 */
import { expect, test } from "@playwright/test";
import { nouvelleLettre } from "./helpers/screens";

const CLAVIER = 340;

test("panneau Chargement : hauteur = zone visible, liste jusqu'au clavier, champ visible", async ({ page, isMobile }) => {
  test.skip(!isMobile, "téléphone");
  // iPhone 15, appli installée (plein écran) ; clavier français + barre de saisie ≈ 340 px.
  await page.setViewportSize({ width: 393, height: 852 });
  await page.addInitScript(() => {
    class FausseZone extends EventTarget {
      get height() { return window.innerHeight - ((window as unknown as { __clavier?: number }).__clavier ?? 0); }
      get width() { return window.innerWidth; }
      offsetTop = 0; offsetLeft = 0; pageTop = 0; pageLeft = 0; scale = 1;
      onresize = null; onscroll = null;
    }
    const zone = new FausseZone();
    Object.defineProperty(window, "visualViewport", { configurable: true, get: () => zone });
    (window as unknown as { __zone: FausseZone }).__zone = zone;
  });
  await page.goto("?demo=1#/mes-lv");
  await page.getByText("KER-03042").first().waitFor();
  await nouvelleLettre(page);
  await page.getByRole("article", { name: "Tour n°1" }).getByRole("button", { name: /Lieu de chargement/ }).click();
  const fen = page.getByRole("dialog", { name: /^Chargement - tour n°1/ });
  await fen.waitFor();
  const champ = fen.getByRole("searchbox", { name: "Rechercher un lieu" });
  await champ.click();
  // Le clavier s'ouvre.
  await page.evaluate((h) => {
    (window as unknown as { __clavier: number }).__clavier = h;
    (window as unknown as { __zone: EventTarget }).__zone.dispatchEvent(new Event("resize"));
  }, CLAVIER);
  await page.waitForTimeout(500);
  const m = await page.evaluate(() => {
    const dlg = document.querySelector('[role="dialog"]')!.getBoundingClientRect();
    const corps = document.querySelector("[data-panneau-corps]")!.getBoundingClientRect();
    const liste = document.querySelector("[data-lieu-liste]")! as HTMLElement;
    const champ = document.querySelector('input[type="search"][name="lieu_search"]')!.getBoundingClientRect();
    const l = liste.getBoundingClientRect();
    return { h: window.innerHeight, dlgBas: dlg.bottom, dlgHaut: dlg.top, corpsBas: corps.bottom, listeBas: l.bottom, listeHaut: l.top, defile: liste.scrollHeight > liste.clientHeight, champHaut: champ.top, champBas: champ.bottom };
  });
  const bordClavier = m.h - CLAVIER;
  expect(Math.abs(m.dlgBas - bordClavier)).toBeLessThanOrEqual(2); // posé sur le clavier
  expect(m.corpsBas - m.listeBas).toBeLessThanOrEqual(10); // pas de bande morte sous la liste (marge de liste seule)
  expect(m.champHaut).toBeGreaterThanOrEqual(0);
  expect(m.champBas).toBeLessThanOrEqual(bordClavier); // champ visible
  expect(m.listeBas - m.listeHaut).toBeGreaterThan(120); // la liste garde de la place pour défiler
  expect(m.defile).toBe(true);
  // La liste défile jusqu'au bout, au bord du clavier.
  const dernier = await page.evaluate(() => {
    const liste = document.querySelector("[data-lieu-liste]")! as HTMLElement;
    liste.scrollTop = liste.scrollHeight;
    const items = liste.querySelectorAll("button, li");
    return { dernierBas: items[items.length - 1]!.getBoundingClientRect().bottom, listeBas: liste.getBoundingClientRect().bottom };
  });
  expect(dernier.dernierBas).toBeLessThanOrEqual(dernier.listeBas + 1);
});
