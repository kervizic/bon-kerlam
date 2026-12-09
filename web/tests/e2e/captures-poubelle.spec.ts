import { test } from "@playwright/test";
import { glisserAGauche } from "./helpers/glisser";

/** Poubelle « Annuler la lettre » (09/12) : PB_DIR=/chemin npx playwright test captures-poubelle --project=iphone. */
const DIR = process.env.PB_DIR;

test.describe("captures poubelle", () => {
  test.skip(!DIR, "PB_DIR non défini");
  for (const theme of ["clair", "sombre"] as const) {
    test(theme, async ({ page, isMobile }) => {
      test.skip(!isMobile, "mobile");
      await page.setViewportSize({ width: 393, height: 852 });
      const nom = (n: string) => `${DIR}/${n}-393-${theme}.png`;
      await page.goto(`?demo=1&theme=${theme}#/mes-lv`);
      await page.getByRole("listitem").filter({ hasText: "KER-03045" }).getByRole("button", { name: /^KER-03045/ }).click();
      await page.locator('button[title="Annuler la lettre"]').waitFor();
      await page.waitForTimeout(600);
      await page.screenshot({ path: nom("01-tete-du-bon"), clip: { x: 0, y: 0, width: 393, height: 220 } });
      await page.locator('button[title="Annuler la lettre"]').click();
      await page.getByRole("dialog").waitFor();
      await page.waitForTimeout(600);
      await page.screenshot({ path: nom("04-confirmation") });
      for (const [n, url] of [["02-liste-chauffeur-glissee", "#/mes-lv"], ["03-liste-bureau-glissee", "#/lv"]] as const) {
        await page.goto(`?demo=1&theme=${theme}${url}`);
        const row = page.getByRole("listitem").filter({ hasText: "KER-03042" }).first();
        await row.waitFor();
        await page.waitForTimeout(400);
        await glisserAGauche(page, row);
        await page.screenshot({ path: nom(n) });
      }
    });
  }
});
