import { expect, test } from "@playwright/test";
import { expectNoAxeViolations } from "./helpers/axe";

test.describe("Réglages (mode démo)", () => {
  test("appli de navigation mémorisée, lien Mes documents, liens utiles", async ({ page }) => {
    await page.goto("?demo=1#/reglages");
    await page.getByRole("radio", { name: "Waze" }).click();
    await page.reload();
    await expect(page.getByRole("radio", { name: "Waze" })).toHaveAttribute("aria-checked", "true");
    for (const name of ["Guide d'installation", "Confidentialité", "Conditions", "Licences"]) {
      await expect(page.getByRole("link", { name })).toBeVisible();
    }
    await page.locator("main").getByRole("link", { name: /Mes documents/ }).click();
    await expect(page).toHaveURL(/#\/mes-documents$/);
  });

  test("déconnexion confirmée (Annuler garde la session)", async ({ page }) => {
    await page.goto("?demo=1#/reglages");
    await expect(page.getByText("demo.directeur@kerlam.fr")).toBeVisible();
    await page.getByRole("button", { name: "Se déconnecter" }).click();
    const dialog = page.getByRole("alertdialog", { name: "Se déconnecter ?" });
    await expect(dialog).toContainText("Face ID conservé");
    await dialog.getByRole("button", { name: "Annuler" }).click();
    await expect(dialog).toBeHidden();
    await page.getByRole("button", { name: "Se déconnecter" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Se déconnecter" }).click();
    await expect(page.getByRole("button", { name: "Recevoir un code par mail" })).toBeVisible();
  });

  for (const theme of ["clair", "sombre"] as const) {
    test(`axe Réglages (${theme})`, async ({ page }) => {
      await page.goto(`?demo=1&theme=${theme}#/reglages`);
      await expect(page.getByRole("heading", { level: 1, name: "Réglages" })).toBeVisible();
      await page.waitForTimeout(300);
      await expectNoAxeViolations(page);
    });
  }
});
