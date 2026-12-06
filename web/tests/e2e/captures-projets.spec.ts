import { test, type Page } from "@playwright/test";

/** Captures projets- / contact- : PROJETS_DIR=/chemin npx playwright test captures-projets --project=iphone */
const DIR = process.env.PROJETS_DIR;
const HIDE = 'header{position:static!important}.fixed.inset-x-0.bottom-0,[aria-label="Action principale"]{display:none!important}';

async function pickClient(page: Page, nom: string) {
  const input = page.locator("#f_client_search, #f-client").first();
  await input.click();
  await input.fill(nom);
  await page.getByRole("listbox").getByRole("option", { name: nom, exact: true }).first().click();
  await page.waitForTimeout(400);
}

test.describe("captures projets et contact", () => {
  test.skip(!DIR, "PROJETS_DIR non défini");
  for (const theme of ["clair", "sombre"] as const)
    test(`projets et contact ${theme}`, async ({ page }) => {
      const shot = async (name: string, el = page.getByRole("region", { name: "En-tête de la lettre" })) => {
        await page.waitForTimeout(350);
        await el.screenshot({ path: `${DIR}/${name}-mobile-${theme}.png`, style: HIDE });
      };
      await page.goto(`?demo=1&theme=${theme}#/mes-lv`);
      await page.getByRole("button", { name: "Nouvelle lettre de voiture" }).click();
      await page.getByRole("region", { name: "En-tête de la lettre" }).waitFor();
      await pickClient(page, "Travaux Publics Chantereine");
      await shot("projets-champ-vide");
      const champ = page.locator("#f_projet_search");
      await champ.click();
      await champ.fill("Trottoirs");
      await page.getByRole("listbox").waitFor();
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${DIR}/projets-champ-saisie-mobile-${theme}.png`, style: HIDE });
      await page.keyboard.press("Escape");
      for (const q of ["réfection", "enrob"]) {
        await champ.click();
        await champ.fill(q);
        await page.getByRole("listbox").getByRole("option").first().click();
        await page.waitForTimeout(300);
      }
      await shot("projets-champ-deux-projets");
      // Liste Contact ouverte
      await page.locator("#f_interlocuteur_search, #f-contact").first().click();
      await page.getByRole("listbox").waitFor();
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${DIR}/contact-liste-mobile-${theme}.png`, style: HIDE });
      await page.keyboard.press("Escape");
      // Client sans contact : liste vide
      await pickClient(page, "Veolia");
      await page.locator("#f_interlocuteur_search, #f-contact").first().click();
      await page.waitForTimeout(500);
      await page.screenshot({ path: `${DIR}/contact-vide-mobile-${theme}.png`, style: HIDE });
    });
});
