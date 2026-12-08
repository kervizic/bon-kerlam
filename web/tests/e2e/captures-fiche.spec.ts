import { test, type Page } from "@playwright/test";

/** Captures « rien de flottant » (v3, Manu 08/12/2026) : FICHE_DIR=/chemin npx playwright test captures-fiche --project=iphone */
const DIR = process.env.FICHE_DIR;

async function nouveauBon(page: Page, theme: string) {
  await page.goto(`?demo=1&theme=${theme}#/mes-lv`);
  await page.getByRole("button", { name: "Nouvelle lettre de voiture" }).click();
  await page.getByRole("heading", { level: 1, name: "Aujourd'hui" }).locator("xpath=following-sibling::*[1]").filter({ hasText: /KER-/ }).waitFor();
  await page.getByRole("region", { name: "En-tête de la lettre" }).waitFor();
  await page.waitForTimeout(500);
}
const finDePage = async (page: Page) => {
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(400);
};

test.describe("captures v3", () => {
  test.skip(!DIR, "FICHE_DIR non défini");
  for (const theme of ["clair", "sombre"] as const) {
    test(`iphone ${theme}`, async ({ page, isMobile }) => {
      test.skip(!isMobile, "mobile");
      await nouveauBon(page, theme);
      await page.screenshot({ path: `${DIR}/v3-haut-de-page-${theme}.png` });
      await finDePage(page);
      await page.screenshot({ path: `${DIR}/v3-bon-sans-tour-${theme}.png` });
      for (const n of [1, 2]) {
        await page.getByRole("button", { name: "Ajouter un tour" }).click();
        await page.getByRole("article", { name: `Tour n°${n}` }).getByLabel("Article de la ligne 1").selectOption({ index: 3 + n });
      }
      await finDePage(page);
      await page.screenshot({ path: `${DIR}/v3-fin-de-page-signer-terminer-${theme}.png` });
      await page.goto(`?demo=1&theme=${theme}#/mes-lv`);
      await page.getByRole("checkbox", { name: /^Sélectionner/ }).first().click();
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${DIR}/v3-mes-lettres-selection-${theme}.png` });
    });
  }
});
