import { expect, test } from "@playwright/test";
import { expectNoAxeViolations } from "./helpers/axe";

test.describe("pages annexes (mêmes textes que front/)", () => {
  test("Conditions d'utilisation, sans connexion, lien vers la confidentialité, axe", async ({ page }) => {
    await page.goto("?demo=1&screen=connexion#/conditions");
    await expect(page.getByRole("heading", { level: 1, name: "Conditions d'utilisation" })).toBeVisible();
    await expect(page.getByText("au moyen du service de signature de KERLAM (sign.kerlam.fr)")).toBeVisible();
    await expectNoAxeViolations(page);
    await page.getByRole("link", { name: "politique de confidentialité" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Politique de confidentialité" })).toBeVisible();
    await expect(page.getByRole("table")).toContainText("arrêté du 9 novembre 1999");
    await expectNoAxeViolations(page);
    await page.getByRole("link", { name: "Retour à l'application" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Politique de confidentialité" })).toHaveCount(0);
  });
});
