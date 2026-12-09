import { test, type Page } from "@playwright/test";
import { glisserAGauche } from "./helpers/glisser";

/** Glisser et documents (09/12) : GD_DIR=/chemin npx playwright test captures-glisser-documents --project=iphone. */
const DIR = process.env.GD_DIR;

async function pret(page: Page, ms = 700) {
  await page.locator("main").waitFor();
  await page.waitForTimeout(ms);
}

test.describe("captures glisser et documents", () => {
  test.skip(!DIR, "GD_DIR non défini");
  for (const largeur of [393, 360] as const)
    for (const theme of ["clair", "sombre"] as const) {
      test(`${largeur} ${theme}`, async ({ page, isMobile }) => {
        test.skip(!isMobile, "mobile");
        await page.setViewportSize({ width: largeur, height: largeur === 393 ? 852 : 780 });
        const nom = (n: string) => `${DIR}/${n}-${largeur}-${theme}.png`;
        const t = `?demo=1&theme=${theme}`;
        await page.goto(`${t}#/mes-documents`);
        await page.getByText("Permis").first().waitFor();
        await pret(page);
        await page.screenshot({ path: nom("04-documents") });
        const ligne = page.getByRole("list", { name: "Documents" }).getByRole("listitem").first();
        await glisserAGauche(page, ligne);
        await page.screenshot({ path: nom("05-document-glisse") });
        await ligne.locator('[data-action="modifier"]').click();
        await pret(page);
        await page.screenshot({ path: nom("06-formulaire-document") });
        await page.goto(`${t}#/mes-documents?doc=nouveau`);
        await page.getByRole("button", { name: /^Autre/ }).click();
        await pret(page);
        await page.screenshot({ path: nom("07-formulaire-autre") });
        for (const [n, url] of [["01-lettres-chauffeur-glissee", "#/mes-lv"], ["02-lettres-bureau-glissee", "#/lv"]] as const) {
          await page.goto(`${t}${url}`);
          const row = page.getByRole("listitem").filter({ hasText: "KER-03042" }).first();
          await row.waitFor();
          await pret(page, 400);
          if (n.startsWith("02")) await page.screenshot({ path: nom("03-onglets-info-loupe"), clip: { x: 0, y: 0, width: largeur, height: 260 } });
          await glisserAGauche(page, row);
          await page.screenshot({ path: nom(n) });
        }
        await page.goto(`${t}#/mes-lv`);
        await page.getByRole("listitem").filter({ hasText: "KER-03042" }).getByRole("button", { name: /^KER-03042/ }).click();
        await page.getByRole("heading", { level: 2, name: "Informations" }).waitFor();
        await pret(page);
        await page.screenshot({ path: nom("08-tete-du-bon") });
      });
    }
});
