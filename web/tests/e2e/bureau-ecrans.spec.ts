import { expect, test } from "@playwright/test";
import { expectNoAxeViolations } from "./helpers/axe";

test.describe("bureau : tableau de bord, lettres, planning, réglages (mode démo)", () => {
  for (const theme of ["clair", "sombre"] as const) {
    test(`Tableau de bord : Bonjour, synthèse, alertes lisibles (${theme})`, async ({ page }) => {
      await page.goto(`?demo=1&theme=${theme}#/dashboard`);
      await expect(page.getByText("Bonjour Amine Cherif.")).toBeVisible();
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

  test("Lettres de voiture : tableau sur ordinateur (colonnes, tri, sélection, actions), cartes sur mobile", async ({ page, isMobile }) => {
    await page.goto("?demo=1#/lv");
    await expect(page.getByRole("heading", { level: 1, name: "Lettres de voiture" })).toBeVisible();
    if (isMobile) {
      const list = page.getByRole("list", { name: "Lettres à signer" });
      await expect(list.getByRole("listitem").first()).toBeVisible();
      await expect(list.getByRole("listitem").filter({ hasText: "KER-03042" })).toContainText("Travaux Publics Chantereine");
      // Épure (Manu 06/12/2026) : ni chauffeur ni camion sur les cartes mobiles ; statut en simple texte.
      await expect(list.getByRole("listitem").filter({ hasText: "KER-03042" })).not.toContainText("Fatou Diallo");
      await page.getByRole("button", { name: "Rechercher une lettre" }).click();
      await page.getByRole("searchbox", { name: "Rechercher une lettre" }).fill("KER-03042");
      await expect(list.getByRole("listitem")).toHaveCount(1);
      await expectNoAxeViolations(page);
      return;
    }
    const table = page.getByRole("region", { name: "Lettres à signer" }).getByRole("table");
    for (const h of ["N°", "Date", "Client", "Chauffeur", "Camion", "Statut"]) await expect(table.getByRole("columnheader", { name: new RegExp(`^${h}`) })).toBeVisible();
    const row = table.getByRole("row").filter({ hasText: "KER-03042" });
    await expect(row).toContainText("Travaux Publics Chantereine");
    await expect(row).toContainText("À signer");
    await table.getByRole("columnheader", { name: /^Date/ }).getByRole("button").click();
    await expect(table.getByRole("columnheader", { name: /^Date/ })).toHaveAttribute("aria-sort", "ascending");
    await expect(row.getByRole("checkbox")).toBeVisible(); // toujours visible, sans survol
    await expect(page.getByText(/Sort ascending|Freeze|Select all|No results/)).toHaveCount(0);
    await row.getByRole("checkbox").click();
    await expect(page.getByText("Tout sélectionner", { exact: true })).toHaveCount(0); // seule la case d'en-tête
    const sel = page.getByRole("region", { name: "Sélection" });
    await expect(sel).toContainText("1 lettre sélectionnée");
    await expect(sel.getByRole("button", { name: "Signer" })).toBeVisible();
    // Actions DANS la ligne (icônes), plus de menu « ⋮ » flottant (Manu 08/12/2026).
    await expect(row.getByRole("button", { name: /^Exporter en PDF : / })).toBeVisible();
    await expect(row.getByRole("button", { name: /^Actions/ })).toHaveCount(0);
    await page.getByRole("searchbox", { name: "Rechercher une lettre" }).fill("KER-03042");
    await expect(table.getByRole("row")).toHaveCount(2); // en-tête + 1 lettre
    await expectNoAxeViolations(page);
  });

  test("Planning : sélection, compteur, envoi groupé, champs à la volée", async ({ page }) => {
    await page.goto("?demo=1#/planning");
    await expect(page.getByRole("heading", { level: 1, name: "Planning" })).toBeVisible();
    const send = page.getByRole("button", { name: "Envoi groupé en signature" });
    const items = page.getByRole("list", { name: "Lettres préparées" }).getByRole("listitem");
    await expect(items.first()).toBeVisible(); // la démo contient une lettre préparée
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
