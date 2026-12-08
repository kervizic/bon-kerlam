import { test, type Page } from "@playwright/test";

/** Retouches du 08/12 au soir : RET_DIR=/chemin PHASE=avant|apres npx playwright test captures-retouches --project=iphone. */
const DIR = process.env.RET_DIR;
const PHASE = process.env.PHASE ?? "apres";

async function attendre(page: Page) {
  await page.getByRole("heading", { level: 1 }).first().waitFor();
  await page.waitForTimeout(600);
}

test.describe("captures retouches", () => {
  test.skip(!DIR, "RET_DIR non défini");
  for (const theme of ["clair", "sombre"] as const) {
    test(`iphone ${theme}`, async ({ page, isMobile }) => {
      test.skip(!isMobile, "mobile");
      const shot = (nom: string) => page.screenshot({ path: `${DIR}/${nom}-${theme}-${PHASE}.png` });
      await page.goto(`?demo=1&theme=${theme}#/mes-lv`);
      await attendre(page);
      await shot("03-liste");
      await page.getByRole("navigation", { name: "Navigation rapide" }).screenshot({ path: `${DIR}/06-barre-du-bas-${theme}-${PHASE}.png` });
      await page.locator("header").screenshot({ path: `${DIR}/07-en-tete-${theme}-${PHASE}.png` });
      // Première lettre « À signer » : bon rempli, tours repliés.
      await page.getByRole("list", { name: "Lettres à signer" }).getByRole("listitem").first().getByRole("button").filter({ hasText: /KER-|Bon du/ }).click();
      await page.getByRole("region", { name: "En-tête de la lettre" }).waitFor();
      await page.waitForTimeout(800);
      await shot("01-bon");
      // Tour replié réaliste : nouveau bon, tour 1 rempli, puis « Ajouter un tour » le replie.
      await page.goto(`?demo=1&theme=${theme}#/mes-lv`);
      await page.getByRole("button", { name: "Nouvelle lettre de voiture" }).click();
      await page.getByRole("region", { name: "En-tête de la lettre" }).waitFor();
      const tour = page.getByRole("article", { name: "Tour n°1" });
      await tour.getByRole("button", { name: /Lieu de chargement/ }).click();
      await page.getByRole("dialog").getByRole("button", { name: /Site Nord Valoris/ }).first().click();
      await tour.getByLabel("Quantité de la ligne 1").fill("7");
      await tour.getByLabel("Quantité de la ligne 1").blur();
      await tour.getByRole("button", { name: /Lieu de déchargement/ }).click();
      await page.getByLabel("Rechercher un lieu").fill("12 rue du Port, 93460 Gournay-sur-Marne");
      await page.getByRole("button", { name: /Utiliser cette adresse/ }).click();
      await page.getByRole("button", { name: "Ajouter un tour" }).click();
      await page.getByRole("article", { name: "Tour n°2" }).waitFor();
      await tour.scrollIntoViewIfNeeded();
      await page.evaluate(() => window.scrollBy(0, -120));
      await page.waitForTimeout(500);
      await shot("02-tour-replie");
      for (const [nom, url] of [["04-reglages", "#/reglages"], ["05-documents", "#/mes-documents"], ["08-bureau-lettres", "#/lv"]] as const) {
        await page.goto(`?demo=1&theme=${theme}${url}`);
        await attendre(page);
        await shot(nom);
      }
      await page.locator("header").screenshot({ path: `${DIR}/09-en-tete-bureau-${theme}-${PHASE}.png` });
    });
  }
});
