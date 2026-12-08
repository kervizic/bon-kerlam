import { test, type Page } from "@playwright/test";
import { glisserAGauche } from "./helpers/glisser";

/** Documents et listes (08/12 nuit) : DOC_DIR=/chemin PHASE=avant|apres npx playwright test captures-documents --project=iphone. */
const DIR = process.env.DOC_DIR;
const PHASE = process.env.PHASE ?? "apres";

async function pret(page: Page) {
  await page.getByRole("heading", { level: 1 }).first().waitFor();
  await page.waitForTimeout(700);
}

test.describe("captures documents et listes", () => {
  test.skip(!DIR, "DOC_DIR non défini");
  for (const largeur of [393, 360] as const)
    for (const theme of ["clair", "sombre"] as const) {
      test(`${largeur} ${theme}`, async ({ page, isMobile }) => {
        test.skip(!isMobile, "mobile");
        await page.setViewportSize({ width: largeur, height: largeur === 393 ? 852 : 780 });
        const shot = (nom: string) => page.screenshot({ path: `${DIR}/${nom}-${largeur}-${theme}-${PHASE}.png` });
        const docs = `?demo=1&theme=${theme}#/mes-documents`;
        await page.goto(docs);
        await pret(page);
        await page.getByText(/Permis/).first().waitFor();
        await page.waitForTimeout(500);
        await shot("01-documents-liste");
        const ligne = page.getByRole("listitem").filter({ hasText: /Permis/ }).first();
        if (PHASE === "apres") {
          await glisserAGauche(page, ligne);
          await shot("02-documents-ligne-glissee");
          await ligne.locator('[data-action="modifier"]').click();
        } else {
          await ligne.locator("button").first().click();
        }
        await page.waitForTimeout(700);
        await shot("03-document-modification");
        await page.goto(docs);
        await pret(page);
        await page.getByRole("button", { name: /Ajouter un document/ }).first().click();
        await page.waitForTimeout(700);
        await shot("04-document-ajout");
        for (const [nom, url] of [["05-lettres-chauffeur-glissee", "#/mes-lv"], ["06-lettres-bureau-glissee", "#/lv"]] as const) {
          await page.goto(`?demo=1&theme=${theme}${url}`);
          await page.getByText("KER-03042").first().waitFor();
          await page.waitForTimeout(500);
          const row = page.getByRole("listitem").filter({ hasText: "KER-03042" }).first();
          await glisserAGauche(page, row);
          await shot(nom);
        }
      });
    }
});
