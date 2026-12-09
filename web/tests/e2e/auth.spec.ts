import { expect, test } from "@playwright/test";
import { expectNoAxeViolations } from "./helpers/axe";

test.describe("connexion (mode démo)", () => {
  test("code par mail en 2 étapes puis ouverture de l'appli", async ({ page }) => {
    await page.goto("?demo=1&screen=connexion");
    await page.getByRole("button", { name: "Recevoir un code par mail" }).click();
    await page.getByLabel("Adresse e-mail").fill("demo.chauffeur@kerlam.fr");
    await page.getByRole("button", { name: "Recevoir le code" }).click();
    await expect(page.getByText("Code envoyé à demo.chauffeur@kerlam.fr")).toBeVisible();
    await expect(page.getByRole("button", { name: /Renvoyer le code \(\d+ s\)/ })).toBeDisabled();
    await page.getByLabel("Code reçu par e-mail").fill("123456");
    await page.getByRole("button", { name: "Valider" }).click();
    // Après connexion, première ouverture : Bon (Manu 09/12/2026).
    await expect(page).toHaveURL(/#\/today$/);
  });

  test("Face ID en premier quand disponible ; erreur métier si aucune clé", async ({ page }) => {
    await page.goto("?demo=1&screen=connexion&faceid=1");
    const buttons = page.getByRole("button");
    await expect(buttons.first()).toHaveText("Se connecter avec Face ID");
    await page.getByRole("button", { name: "Se connecter avec Face ID" }).click();
    await expect(page.getByRole("alert")).toContainText("Aucune clé d'accès trouvée");
  });

  test("accès non autorisé : e-mail affiché, déconnexion vers la connexion", async ({ page }) => {
    await page.goto("?demo=1&screen=non-autorise");
    await expect(page.getByRole("heading", { level: 1, name: "Accès non autorisé" })).toBeVisible();
    await expect(page.getByText("ancien.compte@kerlam.fr")).toBeVisible();
    await page.getByRole("button", { name: "Se déconnecter" }).click();
    await expect(page.getByRole("button", { name: "Recevoir un code par mail" })).toBeVisible();
  });

  for (const theme of ["clair", "sombre"] as const) {
    test(`axe connexion et non autorisé (${theme})`, async ({ page }) => {
      await page.goto(`?demo=1&screen=connexion&faceid=1&theme=${theme}`);
      await expect(page.getByRole("button", { name: "Se connecter avec Face ID" })).toBeVisible();
      await expectNoAxeViolations(page);
      await page.getByRole("button", { name: "Recevoir un code par mail" }).click();
      await expectNoAxeViolations(page);
      await page.goto(`?demo=1&screen=non-autorise&theme=${theme}`);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expectNoAxeViolations(page);
    });
  }
});
