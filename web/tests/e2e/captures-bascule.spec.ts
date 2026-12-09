/** Bascule du 09/12/2026 : Liste, Bon, Documents à la RACINE (393 px, clair et sombre). BA_DIR requis. */
import { test } from "@playwright/test";

const DIR = process.env.BA_DIR;
test.skip(!DIR, "captures à la demande (BA_DIR)");

for (const theme of ["clair", "sombre"] as const)
  test(`racine ${theme}`, async ({ page, isMobile }) => {
    test.skip(!isMobile, "téléphone");
    await page.setViewportSize({ width: 393, height: 852 });
    await page.goto(`/?demo=1&theme=${theme}#/mes-lv`);
    await page.getByText("KER-03042").first().waitFor();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${DIR}/liste-393-${theme}.png` });
    await page.getByRole("listitem").filter({ hasText: "KER-03042" }).getByRole("button", { name: /^KER-03042/ }).click();
    await page.getByRole("article", { name: "Tour n°1" }).waitFor();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${DIR}/bon-393-${theme}.png` });
    await page.goto(`/?demo=1&theme=${theme}#/mes-documents`);
    await page.locator("[data-doc-id]").first().waitFor();
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${DIR}/documents-393-${theme}.png` });
  });

for (const theme of ["clair", "sombre"] as const)
  test(`barre cliquable ${theme}`, async ({ page, isMobile }) => {
    test.skip(!isMobile, "téléphone");
    await page.setViewportSize({ width: 393, height: 852 });
    await page.goto(`/?demo=1&theme=${theme}#/mes-lv`);
    const barre = page.getByRole("region", { name: "Sélection" });
    await barre.waitFor();
    const b = (await barre.boundingBox())!;
    const c = (await barre.getByRole("searchbox").boundingBox())!;
    await page.mouse.click(c.x + c.width / 2, b.y + 2); // zone vide -> curseur dans le champ
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${DIR}/barre-393-${theme}.png`, clip: { x: 0, y: 0, width: 393, height: 520 } });
  });

for (const theme of ["clair", "sombre"] as const)
  test(`tour sans « Aller » ${theme}`, async ({ page, isMobile }) => {
    test.skip(!isMobile, "téléphone");
    await page.setViewportSize({ width: 393, height: 852 });
    await page.goto(`/?demo=1&theme=${theme}#/mes-lv`);
    await page.getByRole("listitem").filter({ hasText: "KER-03042" }).getByRole("button", { name: /^KER-03042/ }).click();
    const tour = page.getByRole("article", { name: "Tour n°1" });
    await tour.waitFor();
    await tour.scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
    await tour.screenshot({ path: `${DIR}/tour-393-${theme}.png` });
  });
