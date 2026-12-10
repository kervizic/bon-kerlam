/**
 * Lieux préremplis d'un NOUVEAU tour d'après le précédent (Manu 10/12/2026 : « si il y a un
 * retour ça doit être comme l'aller. Si il n'y a pas de retour ça doit être inversé »).
 * Captures à la demande : SR_DIR=/chemin npx playwright test tour-lieux-suivant --project=iphone
 */
import { expect, test, type Locator, type Page } from "@playwright/test";
import { nouvelleLettre } from "./helpers/screens";

async function lieu(page: Page, tour: Locator, quoi: "chargement" | "déchargement", texte: string) {
  await tour.getByRole("button", { name: new RegExp(`Lieu de ${quoi}`) }).click();
  await page.getByLabel("Rechercher un lieu").fill(texte);
  await page.getByRole("button", { name: /Utiliser cette adresse/ }).first().click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
}
const valeur = async (tour: Locator, quoi: "chargement" | "déchargement") =>
  ((await tour.getByRole("button", { name: new RegExp(`Lieu de ${quoi}`) }).getAttribute("aria-label")) ?? "") +
  " " + ((await tour.getByRole("button", { name: new RegExp(`Lieu de ${quoi}`) }).textContent()) ?? "");

const DIR = process.env.SR_DIR;

for (const avecRetour of [true, false]) {
  test(`nouveau tour après un tour ${avecRetour ? "AVEC" : "SANS"} retour`, async ({ page }) => {
    await page.goto("?demo=1#/mes-lv");
    await nouvelleLettre(page);
    const t1 = page.getByRole("article", { name: "Tour n°1" });
    await lieu(page, t1, "chargement", "8 rue de Lagny, 77400 Lagny-sur-Marne");
    await lieu(page, t1, "déchargement", "12 rue du Port, 93460 Gournay-sur-Marne");
    if (avecRetour) {
      await t1.getByRole("button", { name: /^Ajouter un retour chargé vers / }).click();
      await expect(t1.getByRole("heading", { name: "Retour" })).toBeVisible();
    }
    await page.getByRole("button", { name: "Ajouter un tour" }).click();
    const t2 = page.getByRole("article", { name: "Tour n°2" });
    await expect(t2).toBeVisible();
    await expect.poll(() => valeur(t2, "chargement")).toMatch(avecRetour ? /Lagny/ : /Port/);
    expect(await valeur(t2, "chargement")).toMatch(avecRetour ? /Lagny/ : /Port/);
    expect(await valeur(t2, "déchargement")).toMatch(avecRetour ? /Port/ : /Lagny/);
  });
}

test.describe("captures 393 sombre", () => {
  test.skip(!DIR, "SR_DIR non défini");
  test.beforeEach(async ({ page, isMobile }) => {
    test.skip(!isMobile, "téléphone");
    await page.setViewportSize({ width: 393, height: 852 });
  });
  test("signature du client en plein écran", async ({ page }) => {
    await page.goto("?demo=1&theme=sombre#/mes-lv");
    await page.getByRole("listitem").filter({ hasText: "KER-03042" }).getByRole("checkbox").click();
    await page.getByRole("region", { name: "Sélection" }).getByRole("button", { name: /^Signer/ }).click();
    await page.getByRole("dialog", { name: "Signer" }).getByRole("button", { name: /^Signer sur place/ }).first().click();
    await page.getByRole("dialog", { name: "Signature du client" }).getByRole("article").first().waitFor();
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${DIR}/signature-plein-ecran-393-sombre.png` });
  });
  for (const avecRetour of [true, false])
    test(`tour 2 après un tour ${avecRetour ? "avec" : "sans"} retour`, async ({ page }) => {
      await page.goto("?demo=1&theme=sombre#/mes-lv");
      await nouvelleLettre(page);
      const t1 = page.getByRole("article", { name: "Tour n°1" });
      await lieu(page, t1, "chargement", "8 rue de Lagny, 77400 Lagny-sur-Marne");
      await lieu(page, t1, "déchargement", "12 rue du Port, 93460 Gournay-sur-Marne");
      if (avecRetour) await t1.getByRole("button", { name: /^Ajouter un retour chargé vers / }).click();
      await page.getByRole("button", { name: "Ajouter un tour" }).click();
      const t2 = page.getByRole("article", { name: "Tour n°2" });
      await expect.poll(() => valeur(t2, "chargement")).toMatch(avecRetour ? /Lagny/ : /Port/);
      await t2.scrollIntoViewIfNeeded();
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${DIR}/tour-2-${avecRetour ? "avec" : "sans"}-retour-393-sombre.png` });
    });
});
