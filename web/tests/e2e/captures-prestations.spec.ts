import { test, type Page } from "@playwright/test";

/** Captures des lignes répétées (prestations, articles, horaires) :
 *  NUM_DIR=/chemin PHASE=avant|apres npx playwright test captures-prestations --project=iphone */
const DIR = process.env.NUM_DIR;
const PHASE = process.env.PHASE ?? "apres";
const HIDE = 'header{position:static!important}.fixed.inset-x-0.bottom-0,[aria-label="Action principale"]{display:none!important}';

async function bonAvecLignes(page: Page, theme: string) {
  await page.goto(`?demo=1&theme=${theme}#/mes-lv`);
  await page.getByRole("button", { name: "Nouvelle lettre de voiture" }).click();
  const list = page.getByRole("list", { name: "Prestations de la lettre" });
  for (const i of [1, 2]) {
    await page.getByRole("button", { name: "Ajouter une prestation" }).click();
    await list.getByRole("listitem").last().getByLabel(/^Prestation \d/).selectOption({ index: i });
    await page.getByText("Enregistré").first().waitFor();
  }
  const tour = page.getByRole("article", { name: "Tour n°1" });
  await tour.getByLabel(/^Article de la ligne 1/).selectOption({ label: "Enrobé à chaud 0/10" });
  await tour.getByRole("button", { name: /Ajouter une ligne/ }).click();
  await tour.getByLabel(/^Article de la ligne 2/).selectOption({ index: 3 });
  await page.getByText("Enregistré").first().waitFor();
}

test.describe("captures lignes répétées", () => {
  test.skip(!DIR, "NUM_DIR non défini");
  for (const theme of ["clair", "sombre"] as const) {
    test(`prestations ${theme}`, async ({ page }) => {
      await bonAvecLignes(page, theme);
      await page.waitForTimeout(400);
      await page.getByRole("region", { name: "Prestations" }).screenshot({ path: `${DIR}/prestations-${PHASE}-${theme}.png`, style: HIDE });
      await page.getByRole("article", { name: "Tour n°1" }).screenshot({ path: `${DIR}/tour-lignes-${PHASE}-${theme}.png`, style: HIDE });
    });
  }
});
