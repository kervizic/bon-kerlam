import { test, type Page } from "@playwright/test";

/** Captures de la visionneuse : VIS_DIR=/chemin npx playwright test captures-visionneuse --project=iphone (et --project=bureau). */
const DIR = process.env.VIS_DIR;

async function voir(page: Page, theme: string, doc: string, largeur?: number) {
  if (largeur) await page.setViewportSize({ width: largeur, height: 640 });
  await page.goto(`?demo=1&role=admin&theme=${theme}#/chauffeurs`);
  await page.getByRole("button", { name: /^Ouvrir Marc Dubreuil/ }).click();
  await page.getByRole("button", { name: `Voir ${doc}` }).click();
  await page.getByTestId("viewer-stage").waitFor();
  await page.waitForTimeout(900);
}

test.describe("captures visionneuse", () => {
  test.skip(!DIR, "VIS_DIR non défini");
  for (const theme of ["clair", "sombre"] as const) {
    test(`iphone ${theme}`, async ({ page, isMobile }) => {
      test.skip(!isMobile, "mobile");
      await voir(page, theme, "Permis de conduire");
      await page.screenshot({ path: `${DIR}/01-image-plusieurs-fichiers-${theme}.png` });
      await page.getByRole("dialog", { name: /Permis/ }).getByRole("button", { name: "Télécharger", exact: true }).click();
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${DIR}/02-menu-telechargement-${theme}.png` });
      await voir(page, theme, "Attestation de formation");
      await page.screenshot({ path: `${DIR}/03-pdf-fichier-unique-${theme}.png` });
      await page.getByTestId("viewer-stage").evaluate((el) => el.scrollTo(0, el.scrollHeight / 2));
      await page.waitForTimeout(700);
      await page.screenshot({ path: `${DIR}/04-pdf-pages-${theme}.png` });
      await voir(page, theme, "Permis de conduire", 320);
      await page.screenshot({ path: `${DIR}/05-fenetre-etroite-320-${theme}.png` });
    });
  }
  test("ordinateur", async ({ page, isMobile }) => {
    test.skip(isMobile, "ordinateur");
    await voir(page, "clair", "Permis de conduire");
    await page.screenshot({ path: `${DIR}/06-ordinateur-clair.png` });
  });
});
