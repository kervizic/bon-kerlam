import { expect, test } from "@playwright/test";

/**
 * Clavier logiciel (retour Manu 07/12/2026) : les barres fixes du bas sont
 * masquées pendant la saisie sur mobile. Playwright n'a pas de clavier iOS : on
 * simule le focus et window.visualViewport. La vérification réelle revient à
 * Manu sur son iPhone.
 */
test.beforeEach(async ({ page }) => {
  // visualViewport factice et pilotable (hauteur), même interface d'évènements.
  await page.addInitScript(() => {
    const t = new EventTarget() as EventTarget & { height: number; offsetTop: number; width: number };
    t.height = window.innerHeight;
    t.offsetTop = 0;
    t.width = window.innerWidth;
    Object.defineProperty(window, "visualViewport", { configurable: true, get: () => t });
    (window as unknown as { __vv: (h: number) => void }).__vv = (h: number) => {
      t.height = h;
      t.dispatchEvent(new Event("resize"));
    };
  });
});

async function ouvrir(page: import("@playwright/test").Page) {
  await page.goto("?demo=1#/mes-lv");
  await page.getByRole("button", { name: "Nouvelle lettre de voiture" }).click();
  await page.getByRole("heading", { level: 1, name: "Aujourd'hui" }).waitFor();
}

test("mobile : barres du bas masquées pendant la saisie, de retour ensuite", async ({ page, isMobile }) => {
  test.skip(!isMobile, "mobile seulement");
  await ouvrir(page);
  const nav = page.getByRole("navigation", { name: "Navigation rapide" });
  const action = page.getByRole("region", { name: "Action principale" });
  await expect(nav).toBeVisible();
  await expect(action).toBeVisible();
  const champ = page.getByLabel("Début du créneau 1");
  await champ.focus();
  await expect(nav).toBeHidden();
  await expect(action).toBeHidden();
  // Clavier ouvert (zone visible réduite) : toujours masquées, focus conservé.
  await page.evaluate(() => (window as unknown as { __vv: (h: number) => void }).__vv(window.innerHeight - 320));
  await expect(nav).toBeHidden();
  await expect(champ).toBeFocused();
  // Clavier refermé alors que le focus reste (Android, clavier physique) : de retour.
  await page.evaluate(() => (window as unknown as { __vv: (h: number) => void }).__vv(window.innerHeight));
  await expect(nav).toBeVisible();
  await expect(champ).toBeFocused();
  // Sortie du champ : de retour (et pas de saut : la page garde sa réserve en bas).
  await page.evaluate(() => (window as unknown as { __vv: (h: number) => void }).__vv(window.innerHeight - 320));
  await champ.focus();
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await expect(nav).toBeVisible();
  await expect(action).toBeVisible();
});

test("tiroir ouvert : rien ne change ; ordinateur : jamais masquées", async ({ page, isMobile }) => {
  await ouvrir(page);
  if (!isMobile) {
    // Ordinateur : la barre porte « Terminer le bon » dès qu'il y a un tour.
    await page.getByRole("button", { name: "Ajouter un tour" }).click();
    await page.getByRole("article", { name: "Tour n°1" }).waitFor();
    await page.getByLabel("Début du créneau 1").focus();
    await expect(page.getByRole("region", { name: "Action principale" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.dataset.clavier ?? null)).toBeNull();
    return;
  }
  const tour = page.getByRole("article", { name: "Tour n°1" });
  await tour.getByRole("button", { name: /Lieu de chargement/ }).click();
  await page.getByRole("searchbox", { name: "Rechercher un lieu" }).focus();
  expect(await page.evaluate(() => document.documentElement.dataset.clavier ?? null)).toBeNull();
});
