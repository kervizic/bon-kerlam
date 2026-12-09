import { test, type Page } from "@playwright/test";

/** Retouches du 09/12 : R9_DIR=/chemin PHASE=avant|apres npx playwright test captures-retouches-0912 --project=iphone. */
const DIR = process.env.R9_DIR;
const PHASE = process.env.PHASE ?? "apres";

async function tirerPoigneeVersLeHaut(page: Page) {
  const h = page.locator("[data-poignee]");
  if (!(await h.count())) return false;
  const b = (await h.boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y - 200, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(600);
  return true;
}

test.describe("captures retouches 09/12", () => {
  test.skip(!DIR, "R9_DIR non défini");
  for (const largeur of [393, 360] as const)
    for (const theme of ["clair", "sombre"] as const) {
      test(`${largeur} ${theme}`, async ({ page, isMobile }) => {
        test.skip(!isMobile, "mobile");
        await page.setViewportSize({ width: largeur, height: largeur === 393 ? 852 : 780 });
        const nom = (n: string) => `${DIR}/${n}-${largeur}-${theme}-${PHASE}.png`;
        const t = `?demo=1&theme=${theme}`;
        await page.goto(`${t}#/mes-lv`);
        await page.getByRole("listitem").filter({ hasText: "KER-03045" }).getByRole("button", { name: /^KER-03045/ }).click();
        await page.locator('button[title="Annuler la lettre"]').waitFor();
        await page.waitForTimeout(600);
        await page.screenshot({ path: nom("01-tete-du-bon"), clip: { x: 0, y: 0, width: largeur, height: 230 } });
        await page.goto(`${t}#/mes-lv`);
        const sel = page.getByRole("region", { name: "Sélection" });
        await sel.waitFor();
        await page.waitForTimeout(500);
        await sel.screenshot({ path: nom("02-selection-vide") });
        await page.getByRole("checkbox", { name: "Tout sélectionner" }).click();
        await page.waitForTimeout(400);
        await sel.screenshot({ path: nom("03-selection-active") });
        await page.goto(`${t}#/mes-documents`);
        await page.getByText("Permis").first().waitFor();
        await page.waitForTimeout(500);
        await page.screenshot({ path: nom("04-ligne-documents"), clip: { x: 0, y: 0, width: largeur, height: 260 } });
        await page.goto(`${t}#/lv`);
        await page.getByText("KER-03042").first().waitFor();
        await page.getByRole("checkbox", { name: "Tout sélectionner" }).click();
        await page.getByRole("button", { name: "Annuler la sélection" }).click();
        await page.getByRole("dialog").waitFor();
        await page.waitForTimeout(900);
        await page.screenshot({ path: nom("05-panneau-annulation") });
        if (await tirerPoigneeVersLeHaut(page)) await page.screenshot({ path: nom("06-panneau-annulation-agrandi") });
        await page.goto(`${t}#/mes-documents`);
        await page.getByRole("button", { name: /^Partager/ }).first().click();
        await page.getByRole("dialog").waitFor();
        await page.waitForTimeout(900);
        await page.screenshot({ path: nom("07-panneau-partage") });
      });
    }
});
