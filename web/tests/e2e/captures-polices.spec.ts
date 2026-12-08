import { test, type Page } from "@playwright/test";

/** Échelle typographique (08/12/2026) : POL_DIR=/chemin PHASE=avant|apres npx playwright test captures-polices --project=iphone (et --project=bureau). */
const DIR = process.env.POL_DIR;
const PHASE = process.env.PHASE ?? "apres";

async function nouveauBon(page: Page, theme: string) {
  await page.goto(`?demo=1&theme=${theme}#/mes-lv`);
  await page.getByRole("button", { name: "Nouvelle lettre de voiture" }).click();
  await page.getByRole("region", { name: "En-tête de la lettre" }).waitFor();
  await page.waitForTimeout(400);
}

test.describe("captures polices", () => {
  test.skip(!DIR, "POL_DIR non défini");
  for (const theme of ["clair", "sombre"] as const) {
    test(`mobile ${theme}`, async ({ page, isMobile }) => {
      test.skip(!isMobile, "mobile");
      const shot = (nom: string) => page.screenshot({ path: `${DIR}/${nom}-${theme}-${PHASE}.png` });
      await nouveauBon(page, theme);
      await shot("01-fiche-ouverte");
      await page.getByRole("button", { name: /^Ajouter un tour$/ }).click();
      await page.getByRole("article", { name: "Tour n°1" }).waitFor();
      await page.getByRole("region", { name: "Tours" }).scrollIntoViewIfNeeded();
      await page.evaluate(() => window.scrollBy(0, -60));
      await page.waitForTimeout(300);
      await shot("02-tours");
      await page.getByRole("group", { name: "Fin du bon" }).getByRole("button", { name: "Signer" }).click();
      const sheet = page.getByRole("dialog", { name: "Signer" });
      await sheet.getByRole("tab", { name: "Par mail" }).click();
      await sheet.getByRole("checkbox").first().check();
      await sheet.getByRole("button", { name: "Envoyer par mail" }).click();
      await page.getByRole("status").filter({ hasText: "Envoyée en signature" }).waitFor();
      await page.waitForTimeout(4500);
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await page.waitForTimeout(300);
      await shot("03-bon-envoye");
      await page.goto(`?demo=1&theme=${theme}#/mes-lv`);
      await page.getByRole("region", { name: "Sélection" }).waitFor();
      await page.waitForTimeout(300);
      await shot("04-mes-lettres");
      await page.getByRole("navigation", { name: "Navigation rapide" }).screenshot({ path: `${DIR}/05-barre-du-bas-${theme}-${PHASE}.png` });
      for (const [nom, url] of [["06-tableau-de-bord", "#/dashboard"], ["07-clients", "#/clients"], ["08-chauffeurs", "#/chauffeurs"]] as const) {
        await page.goto(`?demo=1&theme=${theme}${url}`);
        await page.getByRole("heading", { level: 1 }).first().waitFor();
        await page.waitForTimeout(600);
        await shot(nom);
      }
    });
  }
  test("ordinateur", async ({ page, isMobile }) => {
    test.skip(isMobile, "ordinateur");
    await nouveauBon(page, "clair");
    await page.getByRole("button", { name: /^Ajouter un tour$/ }).click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${DIR}/09-ordinateur-aujourdhui-${PHASE}.png` });
    await page.goto("?demo=1#/lv");
    await page.getByText("KER-03042").first().waitFor();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${DIR}/10-ordinateur-lettres-${PHASE}.png` });
  });
});
