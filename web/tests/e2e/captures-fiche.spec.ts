import { test, type Page } from "@playwright/test";

/** Captures de la fiche repliable : FICHE_DIR=/chemin npx playwright test captures-fiche --project=iphone (et --project=bureau). */
const DIR = process.env.FICHE_DIR;
const ONLY = process.env.FICHE_ONLY;

async function nouveauBon(page: Page, theme: string) {
  await page.goto(`?demo=1&theme=${theme}#/mes-lv`);
  await page.getByRole("button", { name: "Nouvelle lettre de voiture" }).click();
  await page.getByRole("heading", { level: 1, name: "Aujourd'hui" }).locator("xpath=following-sibling::*[1]").filter({ hasText: /KER-/ }).waitFor();
  await page.getByRole("region", { name: "En-tête de la lettre" }).waitFor();
  await page.waitForTimeout(500);
}

async function deuxTours(page: Page) {
  const bar = page.getByRole("region", { name: "Action principale" });
  for (const n of [1, 2]) {
    await bar.getByRole("button", { name: "Ajouter un tour" }).click();
    await page.getByRole("article", { name: `Tour n°${n}` }).getByLabel("Article de la ligne 1").selectOption({ index: 3 + n });
  }
  await page.waitForTimeout(500);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(300);
}

test.describe("captures fiche repliable", () => {
  test.skip(!DIR, "FICHE_DIR non défini");
  for (const theme of ["clair", "sombre"] as const) {
    test(`iphone ${theme}`, async ({ page, isMobile }) => {
      test.skip(!isMobile, "mobile");
      await nouveauBon(page, theme);
      if (!ONLY || ONLY === "matin") await page.screenshot({ path: `${DIR}/matin-fiche-depliee-${theme}.png` });
      if (ONLY === "matin") return;
      await deuxTours(page);
      await page.screenshot({ path: `${DIR}/fiche-repliee-2-tours-${theme}.png` });
      await page.getByRole("article", { name: "Tour n°1" }).getByText(/→/).first().click();
      await page.waitForTimeout(400);
      await page.getByRole("article", { name: "Tour n°1" }).scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${DIR}/tour-ancien-deplie-${theme}.png` });
    });

    test(`iphone champ manquant ${theme}`, async ({ page, isMobile }) => {
      test.skip(!isMobile, "mobile");
      await nouveauBon(page, theme);
      await page.locator("#f-dest-mode").selectOption("autre_client");
      await page.locator("#f-dest-mode").blur();
      await page.getByRole("region", { name: "Action principale" }).getByRole("button", { name: "Ajouter un tour" }).click();
      await page.getByRole("article", { name: "Tour n°1" }).waitFor();
      await page.getByRole("button", { name: "Terminer le bon" }).click();
      await page.locator("#f_dest_client_search").blur();
      await page.getByRole("region", { name: "En-tête de la lettre" }).getByRole("button", { name: "Replier" }).click();
      await page.waitForTimeout(600);
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(300);
      await page.screenshot({ path: `${DIR}/champ-manquant-${theme}.png` });
    });
  }
  test("ordinateur deux colonnes", async ({ page, isMobile }) => {
    test.skip(isMobile, "ordinateur");
    await nouveauBon(page, "clair");
    await page.getByRole("button", { name: "Ajouter un tour" }).click();
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${DIR}/ordinateur-deux-colonnes-clair.png` });
  });
});
