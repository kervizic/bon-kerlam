import { test, type Page } from "@playwright/test";

/** Captures « rien de flottant » (v3, Manu 08/12/2026) : FICHE_DIR=/chemin npx playwright test captures-fiche --project=iphone */
const DIR = process.env.FICHE_DIR;

async function nouveauBon(page: Page, theme: string) {
  await page.goto(`?demo=1&theme=${theme}#/mes-lv`);
  await page.getByRole("button", { name: "Nouvelle lettre de voiture" }).click();
  await page.getByRole("heading", { level: 1, name: "Bon", exact: true }).locator("xpath=following-sibling::*[1]").filter({ hasText: /KER-/ }).waitFor();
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

/** v4 (côte à côte) et captures de la critique impeccable : CRIT_DIR=/chemin. */
const CRIT = process.env.CRIT_DIR;
test.describe("captures v4 et critique", () => {
  test.skip(!DIR, "FICHE_DIR non défini");
  for (const theme of ["clair", "sombre"] as const) {
    test(`v4 ${theme}`, async ({ page, isMobile }) => {
      test.skip(!isMobile, "mobile");
      await nouveauBon(page, theme);
      for (const n of [1, 2]) {
        await page.getByRole("button", { name: "Ajouter un tour" }).click();
        await page.getByRole("article", { name: `Tour n°${n}` }).getByLabel("Article de la ligne 1").selectOption({ index: 3 + n });
      }
      await finDePage(page);
      await page.screenshot({ path: `${DIR}/v5-fin-de-page-egale-${theme}.png` });
    });
  }
  test("critique", async ({ page, isMobile }) => {
    test.skip(!isMobile || !CRIT, "mobile + CRIT_DIR");
    await nouveauBon(page, "clair");
    const fiche = page.getByRole("region", { name: "En-tête de la lettre" });
    await fiche.getByRole("button", { name: "Ajouter une prestation" }).click();
    await fiche.getByRole("list", { name: "Prestations de la lettre" }).getByRole("listitem").last().getByLabel(/^Prestation \d/).selectOption({ index: 1 });
    await page.getByText("Enregistré").first().waitFor();
    await page.screenshot({ path: `${CRIT}/b-fiche-depliee.png`, fullPage: true });
    for (const n of [1, 2]) {
      await page.getByRole("button", { name: "Ajouter un tour" }).click();
      await page.getByRole("article", { name: `Tour n°${n}` }).getByLabel("Article de la ligne 1").selectOption({ index: 3 + n });
    }
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${CRIT}/a-fiche-repliee-2-tours.png` });
    await finDePage(page);
    await page.screenshot({ path: `${CRIT}/c-fin-de-page.png` });
    for (const n of [3, 4, 5, 6]) {
      await page.getByRole("button", { name: "Ajouter un tour" }).click();
      await page.getByRole("article", { name: `Tour n°${n}` }).getByLabel("Article de la ligne 1").selectOption({ index: 2 + n });
    }
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${CRIT}/f-six-tours.png`, fullPage: true });
    // d : bon sans tour, date pas du jour.
    await nouveauBon(page, "clair");
    await page.locator("#f-date").fill("2026-12-05");
    await page.locator("#f-date").blur();
    await page.waitForTimeout(500);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: `${CRIT}/d-sans-tour-date-decalee.png`, fullPage: true });
    // e : Mes lettres, sélection vide puis une lettre cochée.
    await page.goto(`?demo=1&theme=clair#/mes-lv`);
    await page.getByRole("region", { name: "Sélection" }).waitFor();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${CRIT}/e1-mes-lettres-aucune.png` });
    await page.getByRole("checkbox", { name: /^Sélectionner/ }).nth(1).click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${CRIT}/e2-mes-lettres-une.png` });
  });
});

test.describe("captures v6", () => {
  test.skip(!DIR, "FICHE_DIR non défini");
  for (const theme of ["clair", "sombre"] as const) {
    test(`v6 ${theme}`, async ({ page, isMobile }) => {
      test.skip(!isMobile, "mobile");
      await nouveauBon(page, theme);
      await page.getByRole("button", { name: "Ajouter un tour" }).click();
      await page.getByRole("article", { name: "Tour n°1" }).waitFor();
      await page.getByRole("region", { name: "Tours" }).scrollIntoViewIfNeeded();
      await page.evaluate(() => window.scrollBy(0, -80));
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${DIR}/v6-entete-tours-orange-${theme}.png` });
      await page.getByRole("group", { name: "Fin du bon" }).getByRole("button", { name: "Signer" }).click();
      const sheet = page.getByRole("dialog", { name: "Signer" });
      await sheet.getByRole("tab", { name: "Par mail" }).click();
      await sheet.getByRole("checkbox").first().check();
      await sheet.getByRole("button", { name: "Envoyer par mail" }).click();
      await page.getByRole("status").filter({ hasText: "Envoyée en signature" }).waitFor();
      await page.waitForTimeout(4500); // messages temporaires refermés
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${DIR}/v6-lettre-envoyee-${theme}.png` });
    });
  }
});
