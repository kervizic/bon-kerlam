import { test, type Page } from "@playwright/test";

/** Captures du chantier numérotation : NUM_DIR=/chemin npx playwright test captures-numerotation --project=iphone */
const DIR = process.env.NUM_DIR;
const HIDE = 'header{position:static!important}.fixed.inset-x-0.bottom-0,[aria-label="Action principale"]{display:none!important}';

async function nouveauBon(page: Page, theme: string) {
  await page.goto(`?demo=1&theme=${theme}#/mes-lv`);
  await page.getByRole("button", { name: "Nouvelle lettre de voiture" }).click();
  await page.getByRole("heading", { level: 1, name: "Aujourd'hui" }).locator("xpath=following-sibling::*[1]").filter({ hasText: /KER-/ }).waitFor();
}

test.describe("captures numérotation", () => {
  test.skip(!DIR, "NUM_DIR non défini");
  for (const theme of ["clair", "sombre"] as const) {
    test(`aujourd'hui, date, terminer ${theme}`, async ({ page }) => {
      await nouveauBon(page, theme);
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${DIR}/aujourdhui-numero-mobile-${theme}.png` });
      await page.locator("#f-date").fill("2026-12-02");
      await page.getByText("Ce n'est pas la date du jour.").waitFor();
      await page.waitForTimeout(300);
      await page.getByRole("region", { name: "En-tête de la lettre" }).screenshot({ path: `${DIR}/date-orange-mobile-${theme}.png`, style: HIDE });
      const tour = page.getByRole("article", { name: "Tour n°1" });
      await tour.getByRole("button", { name: /Lieu de chargement/ }).click();
      await page.getByRole("dialog").getByRole("listitem").first().getByRole("button").first().click();
      await page.getByRole("button", { name: "Terminer le bon" }).click();
      await page.getByRole("dialog", { name: /^Terminer KER-/ }).waitFor();
      await page.waitForTimeout(450);
      await page.screenshot({ path: `${DIR}/terminer-confirmation-mobile-${theme}.png` });
    });

    test(`annulation et annulées ${theme}`, async ({ page }) => {
      await page.goto(`?demo=1&theme=${theme}#/mes-lv`);
      const ligne = page.getByRole("list", { name: "Lettres à signer" }).getByRole("listitem").filter({ hasText: /KER-/ }).first();
      await ligne.getByRole("checkbox").click();
      await page.getByRole("region", { name: "Sélection" }).getByRole("button", { name: "Annuler la sélection" }).click();
      const fiche = page.getByRole("dialog", { name: /^Annuler KER-/ });
      await fiche.getByRole("radio", { name: "Erreur" }).click();
      await fiche.getByLabel("Précision (facultatif)").fill("mauvais client");
      await page.waitForTimeout(450);
      await page.screenshot({ path: `${DIR}/annulation-motif-mobile-${theme}.png` });
      await fiche.getByRole("button", { name: "Annuler la lettre" }).click();
      await page.getByRole("tab", { name: "Annulées" }).click();
      await page.getByRole("list", { name: "Lettres annulées" }).waitFor();
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${DIR}/onglet-annulees-mobile-${theme}.png` });
    });

    test(`doublons ${theme}`, async ({ page }) => {
      await page.goto(`?demo=1&theme=${theme}#/sites`);
      const alerte = page.getByRole("region", { name: /^Doublons possibles/ });
      await alerte.waitFor();
      await page.waitForTimeout(400);
      await alerte.screenshot({ path: `${DIR}/doublons-pas-un-doublon-mobile-${theme}.png`, style: HIDE });
      await alerte.getByRole("button", { name: "Pas un doublon" }).first().click();
      await page.getByRole("button", { name: /^Paires écartées/ }).click();
      await page.getByRole("list", { name: "Paires écartées" }).waitFor();
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${DIR}/doublons-paires-ecartees-mobile-${theme}.png` });
    });
  }
});
