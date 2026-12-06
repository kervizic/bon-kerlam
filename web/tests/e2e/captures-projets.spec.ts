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
      await page.locator("#f_client_search, #f-client").first().locator("xpath=ancestor::*[.//button][1]").getByRole("button", { name: /^(Clear|Effacer)/ }).first().click();
      await shot("projets-sans-client");
      await pickClient(page, "Travaux Publics Chantereine");
      await shot("projets-vide");
      await page.locator("#f_projets").or(page.getByRole("button", { name: "Projets du bon…" })).first().click();
      const fiche = page.getByRole("dialog");
      await fiche.waitFor();
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${DIR}/projets-fiche-mobile-${theme}.png` });
      for (const nom of ["Réfection voirie Chantereine", "Enrobés parking mairie"]) await fiche.getByRole("checkbox", { name: new RegExp(nom) }).or(fiche.getByRole("button", { name: new RegExp(nom) })).first().click();
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${DIR}/projets-fiche-coches-mobile-${theme}.png` });
      await page.keyboard.press("Escape");
      await fiche.waitFor({ state: "hidden" });
      await shot("projets-deux");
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
