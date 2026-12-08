import { expect, test, type Page } from "@playwright/test";

/**
 * Bugs de Manu du 08/12/2026 (iPhone) : le menu « ⋮ » d'une ligne ne se refermait plus et son
 * calque bloquait toute la page (onglets « À signer » morts). Gestes TACTILES (tap), pas de souris.
 */
const menu = (page: Page) => page.getByRole("menu");
const shield = (page: Page) => page.locator('[data-slot="popup-shield"]');

async function ouvrirMenu(page: Page, liste: string) {
  const ligne = page.getByRole("list", { name: liste }).getByRole("listitem").first();
  await ligne.getByRole("button", { name: /^Actions / }).tap();
  await expect(menu(page)).toBeVisible();
}

/** Toucher RÉEL aux coordonnées d'un élément, même recouvert (ce que fait le doigt de Manu). */
async function toucherA(page: Page, loc: import("@playwright/test").Locator) {
  const b = (await loc.boundingBox())!;
  await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
}

async function fermeTout(page: Page) {
  await expect(menu(page)).toHaveCount(0);
  await expect(shield(page)).toHaveCount(0); // plus rien par-dessus la page
}

test.describe("menus « ⋮ » au toucher (bugs du 08/12/2026)", () => {
  test.beforeEach(({ isMobile }) => test.skip(!isMobile, "écran tactile"));

  test("chauffeur : le menu se ferme par toucher extérieur, second toucher, Échap, défilement et choix", async ({ page }) => {
    await page.goto("?demo=1#/mes-lv");
    const liste = "Lettres à signer";
    // 1. toucher en dehors (sur un onglet) : le menu se ferme, puis l'onglet répond
    await ouvrirMenu(page, liste);
    await toucherA(page, page.getByRole("tab", { name: "Signées" }));
    await fermeTout(page);
    await page.getByRole("tab", { name: "Signées" }).tap();
    await expect(page.getByRole("list", { name: "Lettres signées" })).toBeVisible();
    await page.getByRole("tab", { name: "À signer" }).tap();
    await expect(page.getByRole("list", { name: liste })).toBeVisible();
    // 2. second toucher sur « ⋮ »
    await ouvrirMenu(page, liste);
    await toucherA(page, page.getByRole("list", { name: liste }).getByRole("listitem").first().getByRole("button", { name: /^Actions / }));
    await fermeTout(page);
    // 3. Échap
    await ouvrirMenu(page, liste);
    await page.keyboard.press("Escape");
    await fermeTout(page);
    // 4. défilement
    await ouvrirMenu(page, liste);
    await page.evaluate(() => window.dispatchEvent(new Event("touchmove")));
    await fermeTout(page);
    // 5. choix d'une entrée
    await ouvrirMenu(page, liste);
    await menu(page).getByRole("menuitem", { name: "Exporter en PDF" }).tap();
    await fermeTout(page);
  });

  test("bureau : Signées -> À signer -> Annulées, y compris après ouverture / fermeture d'un menu « ⋮ »", async ({ page }) => {
    await page.goto("?demo=1#/lv");
    await page.getByText("KER-03042").first().waitFor();
    await page.getByRole("tab", { name: "Signées" }).tap();
    await expect(page.getByRole("tab", { name: "Signées" })).toHaveAttribute("aria-selected", "true");
    await ouvrirMenu(page, "Lettres signées");
    await toucherA(page, page.getByRole("tab", { name: "À signer" })); // ferme le menu
    await fermeTout(page);
    await page.getByRole("tab", { name: "À signer" }).tap();
    await expect(page.getByRole("tab", { name: "À signer" })).toHaveAttribute("aria-selected", "true");
    await ouvrirMenu(page, "Lettres à signer");
    await page.keyboard.press("Escape");
    await fermeTout(page);
    await page.getByRole("tab", { name: "Annulées" }).tap();
    await expect(page.getByRole("tab", { name: "Annulées" })).toHaveAttribute("aria-selected", "true");
    await page.getByRole("tab", { name: "Signées" }).tap();
    await expect(page.getByRole("tab", { name: "Signées" })).toHaveAttribute("aria-selected", "true");
  });
});
