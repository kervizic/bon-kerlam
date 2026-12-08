import { test, type Page } from "@playwright/test";

/** Barre du bas, titres, icônes (08/12 nuit) : BT_DIR=/chemin PHASE=avant|apres npx playwright test captures-barre-titres --project=iphone. */
const DIR = process.env.BT_DIR;
const PHASE = process.env.PHASE ?? "apres";

async function pret(page: Page) {
  await page.locator("main").waitFor();
  await page.waitForTimeout(900);
}

test.describe("captures barre et titres", () => {
  test.skip(!DIR, "BT_DIR non défini");
  for (const largeur of [393, 360] as const)
    for (const theme of ["clair", "sombre"] as const) {
      test(`${largeur} ${theme}`, async ({ page, isMobile }) => {
        test.skip(!isMobile, "mobile");
        await page.setViewportSize({ width: largeur, height: largeur === 393 ? 852 : 780 });
        const nom = (n: string) => `${DIR}/${n}-${largeur}-${theme}-${PHASE}.png`;
        const barre = () => page.getByRole("navigation", { name: "Navigation rapide" }).screenshot({ path: nom(`barre-${page.url().split("#/")[1]?.split("?")[0]}`) });
        // Bon : ouvrir une lettre numérotée.
        await page.goto(`?demo=1&theme=${theme}#/mes-lv`);
        await page.getByRole("listitem").filter({ hasText: "KER-03042" }).getByRole("button", { name: /^KER-03042/ }).click();
        await page.getByRole("article", { name: "Tour n°1" }).waitFor();
        await page.waitForTimeout(700);
        await page.screenshot({ path: nom("01-bon") });
        await barre();
        await page.locator("header").first().screenshot({ path: nom("07-en-tete-chauffeur") });
        // Bon modifiable (KER-03045, préparé) : icône « Annuler la lettre ».
        await page.goto(`?demo=1&theme=${theme}#/mes-lv`);
        await page.getByRole("listitem").filter({ hasText: "KER-03045" }).getByRole("button", { name: /^KER-03045/ }).click();
        await page.locator('button[title="Annuler la lettre"]').waitFor();
        await page.waitForTimeout(600);
        await page.screenshot({ path: nom("01b-bon-modifiable") });
        for (const [n, url] of [["02-liste", "#/mes-lv"], ["03-documents", "#/mes-documents"], ["04-reglages", "#/reglages"]] as const) {
          await page.goto(`?demo=1&theme=${theme}${url}`);
          await pret(page);
          await page.screenshot({ path: nom(n) });
          await barre();
        }
        await page.goto(`?demo=1&theme=${theme}#/lv`);
        await pret(page);
        await page.screenshot({ path: nom("05-bureau-lettres") });
        await page.locator("header").first().screenshot({ path: nom("08-en-tete-bureau") });
        await page.getByRole("navigation", { name: "Navigation rapide" }).screenshot({ path: nom("06-barre-bureau") });
      });
    }
});
