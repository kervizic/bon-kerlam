import { test, type Page } from "@playwright/test";

/** Passe impeccable du 08/12/2026 : IMP_DIR=/chemin PHASE=avant|apres npx playwright test captures-impeccable --project=iphone */
const DIR = process.env.IMP_DIR;
const PHASE = process.env.PHASE ?? "apres";
const shot = (page: Page, nom: string, fullPage = false) => page.screenshot({ path: `${DIR}/${nom}-${PHASE}.png`, fullPage });

async function nouveauBon(page: Page) {
  await page.goto("?demo=1#/mes-lv");
  await page.getByRole("button", { name: "Nouvelle lettre de voiture" }).click();
  await page.getByRole("heading", { level: 1, name: "Bon", exact: true }).locator("xpath=following-sibling::*[1]").filter({ hasText: /KER-/ }).waitFor();
  await page.getByRole("region", { name: "En-tête de la lettre" }).waitFor();
  await page.waitForTimeout(400);
}

test.describe("captures impeccable", () => {
  test.skip(!DIR, "IMP_DIR non défini");
  test("aujourd'hui", async ({ page, isMobile }) => {
    test.skip(!isMobile, "mobile");
    await nouveauBon(page);
    await shot(page, "01-fiche-depliee");
    await page.getByRole("button", { name: /^Ajouter un tour$/ }).click();
    await page.getByRole("article", { name: "Tour n°1" }).getByLabel("Article de la ligne 1").selectOption({ index: 4 });
    await page.getByRole("button", { name: /^Ajouter un tour$/ }).click();
    await page.getByRole("article", { name: "Tour n°2" }).waitFor();
    await page.waitForTimeout(400);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(300);
    await shot(page, "02-fiche-repliee");
    await page.getByRole("article", { name: "Tour n°1" }).scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    await shot(page, "03-tours");
  });
  test("mes lettres", async ({ page, isMobile }) => {
    test.skip(!isMobile, "mobile");
    await page.goto("?demo=1#/mes-lv");
    await page.getByRole("region", { name: "Sélection" }).waitFor();
    await page.waitForTimeout(300);
    await shot(page, "04-mes-lettres-aucune");
    await page.getByRole("checkbox", { name: /^Sélectionner/ }).nth(1).click();
    await page.waitForTimeout(300);
    await shot(page, "05-mes-lettres-une");
  });
  test("bureau", async ({ page, isMobile }) => {
    test.skip(!isMobile, "mobile");
    for (const [nom, url, pret] of [
      ["06-tableau-de-bord", "#/dashboard", "Camions actifs"],
      ["07-lettres-bureau", "#/lv", "KER-03042"],
      ["08-clients", "#/clients", null],
      ["09-sites-doublons", "#/sites", null],
      ["10-chauffeurs", "#/chauffeurs", null],
    ] as const) {
      await page.goto(`?demo=1${url}`);
      if (pret) await page.getByText(pret).first().waitFor();
      else await page.getByRole("button", { name: /^Ouvrir / }).first().waitFor();
      await page.waitForTimeout(400);
      await shot(page, nom);
    }
    await page.getByRole("button", { name: /^Ouvrir / }).first().click();
    await page.getByRole("dialog").waitFor();
    await page.waitForTimeout(500);
    await shot(page, "11-fiche-chauffeur");
  });
});
