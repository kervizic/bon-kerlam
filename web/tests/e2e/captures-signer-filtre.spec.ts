/** Captures à la demande (Manu 10/12/2026) : panneau « Signer » à une action et filtre des états.
 *  SF_DIR=/chemin npx playwright test captures-signer-filtre --project=iphone */
import { test } from "@playwright/test";

const DIR = process.env.SF_DIR;
test.describe("captures signer et filtre", () => {
  test.skip(!DIR, "SF_DIR non défini");
  test.beforeEach(async ({ page, isMobile }) => {
    test.skip(!isMobile, "téléphone");
    await page.setViewportSize({ width: 393, height: 852 });
  });
  test("signer un bon", async ({ page }) => {
    await page.goto("?demo=1&theme=sombre#/mes-lv");
    await page.getByRole("listitem").filter({ hasText: "KER-03042" }).getByRole("checkbox").click();
    await page.getByRole("region", { name: "Sélection" }).getByRole("button", { name: "Signer" }).click();
    await page.getByRole("dialog", { name: "Signer" }).waitFor();
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${DIR}/signer-un-bon-393-sombre.png` });
  });
  test("signer plusieurs bons", async ({ page }) => {
    await page.goto("?demo=1&theme=sombre#/mes-lv");
    await page.getByRole("checkbox", { name: "Tout sélectionner" }).click();
    await page.getByRole("region", { name: "Sélection" }).getByRole("button", { name: /^Signer \d+ lettres$/ }).click();
    await page.getByRole("dialog", { name: "Signer" }).waitFor();
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${DIR}/signer-plusieurs-bons-393-sombre.png` });
  });
  test("filtre fermé puis ouvert", async ({ page }) => {
    await page.goto("?demo=1&theme=sombre#/mes-lv");
    await page.getByRole("button", { name: /^États affichés : / }).waitFor();
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${DIR}/filtre-ferme-393-sombre.png` });
    await page.getByRole("button", { name: /^États affichés : / }).click();
    await page.getByRole("dialog", { name: "États affichés" }).getByRole("checkbox", { name: "Signées", exact: true }).click();
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${DIR}/filtre-ouvert-393-sombre.png` });
  });
});
