import { expect, test } from "@playwright/test";
import { expectNoAxeViolations } from "./helpers/axe";

test.describe("bureau : tableau de bord, lettres, planning, réglages (mode démo)", () => {
  for (const theme of ["clair", "sombre"] as const) {
    test(`Tableau de bord : Bonjour, synthèse, alertes lisibles (${theme})`, async ({ page }) => {
      await page.goto(`?demo=1&theme=${theme}#/dashboard`);
      await expect(page.getByText("Bonjour Amine Cherif (démo).")).toBeVisible();
      await expect(page.getByText("Lettres de voiture aujourd'hui")).toBeVisible();
      await expect(page.getByText("Camions actifs")).toBeVisible();
      await expect(page.getByText("Chauffeurs actifs")).toBeVisible();
      await expect(page.getByRole("list", { name: "Alertes échéances" }).getByRole("listitem").first()).toBeVisible();
      await expect(page.getByRole("link", { name: /Lettre de voiture du jour/ })).toBeVisible();
      await expectNoAxeViolations(page);
    });
  }

  test("Tableau de bord d'un compte bureau seul : pas de cartes chauffeur", async ({ page }) => {
    await page.goto("?demo=1&role=bureau#/dashboard");
    await expect(page.getByText("Camions actifs")).toBeVisible();
    await expect(page.getByRole("link", { name: /Lettre de voiture du jour/ })).toHaveCount(0);
  });

  test("Lettres de voiture : toutes les lettres, recherche, axe", async ({ page }) => {
    await page.goto("?demo=1#/lv");
    await expect(page.getByRole("heading", { level: 1, name: "Lettres de voiture" })).toBeVisible();
    const list = page.getByRole("list", { name: "Lettres à signer" });
    await expect(list.getByRole("listitem").first()).toBeVisible();
    await page.getByRole("searchbox", { name: "Rechercher une lettre" }).fill("KER-03042");
    await expect(list.getByRole("listitem")).toHaveCount(1);
    await expectNoAxeViolations(page);
  });

  test("Planning : sélection, compteur, envoi groupé, champs à la volée", async ({ page }) => {
    await page.goto("?demo=1#/planning");
    await expect(page.getByRole("heading", { level: 1, name: "Planning" })).toBeVisible();
    const send = page.getByRole("button", { name: "Envoi groupé en signature" });
    const items = page.getByRole("list", { name: "Lettres préparées" }).getByRole("listitem");
    if ((await items.count()) === 0) {
      await expect(page.getByText("Aucune lettre de voiture préparée.")).toBeVisible();
      return;
    }
    await expect(send).toBeDisabled();
    await items.first().getByRole("checkbox").click();
    await expect(page.getByText("1 sélectionnée(s)")).toBeVisible();
    await send.click();
    await expect(page.getByText(/Envoi déclenché manuellement pour 1 lettre de voiture\./)).toBeVisible();
    await expectNoAxeViolations(page);
  });

  test("Réglages bureau : « Signature électronique », jamais « Documenso »", async ({ page }) => {
    await page.goto("?demo=1#/reglages");
    const s = page.getByRole("region", { name: "Réglages bureau" });
    await expect(s.getByLabel("Copie des mails de signature électronique (e-mail)")).toBeVisible();
    await expect(s.getByLabel("Alerte échéance (jours avant)")).toBeVisible();
    await expect(page.getByText(/Documenso/)).toHaveCount(0);
    await page.goto("?demo=1&role=chauffeur#/reglages");
    await expect(page.getByRole("region", { name: "Réglages bureau" })).toHaveCount(0);
  });
});
