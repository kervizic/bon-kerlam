import { test, type Page } from "@playwright/test";

/** Captures de la fiche repliable (v2, retours Manu 08/12/2026) : FICHE_DIR=/chemin npx playwright test captures-fiche --project=iphone */
const DIR = process.env.FICHE_DIR;
const HIDE = 'header{position:static!important}';

async function nouveauBon(page: Page, theme: string) {
  await page.goto(`?demo=1&theme=${theme}#/mes-lv`);
  await page.getByRole("button", { name: "Nouvelle lettre de voiture" }).click();
  await page.getByRole("heading", { level: 1, name: "Aujourd'hui" }).locator("xpath=following-sibling::*[1]").filter({ hasText: /KER-/ }).waitFor();
  await page.getByRole("region", { name: "En-tête de la lettre" }).waitFor();
  await page.waitForTimeout(500);
}

test.describe("captures fiche repliable v2", () => {
  test.skip(!DIR, "FICHE_DIR non défini");
  for (const theme of ["clair", "sombre"] as const) {
    test(`iphone ${theme}`, async ({ page, isMobile }) => {
      test.skip(!isMobile, "mobile");
      await nouveauBon(page, theme);
      // Bon sans tour : « Terminer le bon » + « Signer » en bas, prestation dans la fiche.
      const fiche = page.getByRole("region", { name: "En-tête de la lettre" });
      await fiche.getByRole("button", { name: "Ajouter une prestation" }).click();
      await fiche.getByRole("list", { name: "Prestations de la lettre" }).getByRole("listitem").last().getByLabel(/^Prestation \d/).selectOption({ index: 1 });
      await page.getByText("Enregistré").first().waitFor();
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${DIR}/v2-bon-sans-tour-${theme}.png` });
      // Fiche dépliée sur les prestations.
      await fiche.getByRole("region", { name: "Prestations" }).scrollIntoViewIfNeeded();
      await page.evaluate(() => window.scrollBy(0, 120));
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${DIR}/v2-fiche-depliee-prestations-${theme}.png` });
      // Deux tours : fiche repliée avec la ligne Prestations, en-tête Tours avec « Ajouter un tour ».
      for (const n of [1, 2]) {
        await page.getByRole("button", { name: "Ajouter un tour" }).click();
        await page.getByRole("article", { name: `Tour n°${n}` }).getByLabel("Article de la ligne 1").selectOption({ index: 3 + n });
      }
      await page.waitForTimeout(500);
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${DIR}/v2-fiche-repliee-prestations-${theme}.png` });
      await page.getByRole("region", { name: "Tours" }).screenshot({ path: `${DIR}/v2-entete-tours-${theme}.png`, style: HIDE });
    });
  }
});
