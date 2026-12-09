import { nouvelleLettre } from "./helpers/screens";
import { test } from "@playwright/test";

/** Captures du tour et de la fiche de lieu : LISIBILITE_DIR=/chemin npx playwright test captures-lisibilite --project=mobile */
const DIR = process.env.LISIBILITE_DIR;
test.describe("captures lisibilité", () => {
  test.skip(!DIR, "LISIBILITE_DIR non défini");
  for (const theme of ["clair", "sombre"] as const)
    test(`tour et lieu ${theme}`, async ({ page, isMobile }) => {
      const suffix = `${isMobile ? "mobile" : "bureau"}-${theme}`;
      await page.goto(`?demo=1&theme=${theme}#/mes-lv`);
      await nouvelleLettre(page);
      const tour = page.getByRole("article", { name: "Tour n°1" });
      await tour.getByRole("button", { name: /Lieu de chargement/ }).click();
      await page.getByRole("dialog").getByRole("listitem").first().getByRole("button").first().click();
      await tour.getByRole("button", { name: /Lieu de déchargement/ }).click();
      await page.getByRole("searchbox", { name: "Rechercher un lieu" }).fill("12 rue du Port, 93460 Gournay-sur-Marne");
      await page.getByRole("button", { name: /Utiliser cette adresse/ }).click();
      await tour.getByRole("button", { name: /^Ajouter un retour chargé vers / }).click();
      await page.waitForTimeout(450);
      // Bandeau et barres fixes hors champ : sinon ils recouvrent la carte capturée.
      await tour.screenshot({ path: `${DIR}/tour-${suffix}.png`, style: "header{position:static!important}.fixed.inset-x-0.bottom-0,[aria-label=\"Fin du bon\"]{display:none!important}" });
      await page.screenshot({ path: `${DIR}/entete-${suffix}.png` });
      await tour.getByRole("button", { name: /Lieu de déchargement/ }).click();
      await page.getByRole("dialog").waitFor();
      await page.waitForTimeout(450);
      await page.screenshot({ path: `${DIR}/lieu-${suffix}.png` });
      // Clavier simulé : zone visible réduite à 390 × 400, champ focalisé.
      await page.setViewportSize({ width: 390, height: 400 });
      await page.getByRole("searchbox", { name: "Rechercher un lieu" }).focus();
      await page.waitForTimeout(450);
      await page.screenshot({ path: `${DIR}/lieu-clavier-${suffix}.png` });
    });
});
