import { expect, test } from "@playwright/test";
import { expectNoAxeViolations } from "./helpers/axe";

test.describe("bureau : lettres, réglages (mode démo) ; Tableau de bord et Planning retirés le 10/12/2026", () => {
  test("Lettres de voiture : tableau sur ordinateur (colonnes, tri, sélection, actions), cartes sur mobile", async ({ page, isMobile }) => {
    await page.goto("?demo=1#/lv");
    await expect(page.getByRole("heading", { level: 1, name: "Lettres de voiture" })).toBeVisible();
    if (isMobile) {
      const list = page.getByRole("list", { name: "Lettres à signer" });
      await expect(list.getByRole("listitem").first()).toBeVisible();
      await expect(list.getByRole("listitem").filter({ hasText: "KER-03042" })).toContainText("Travaux Publics Chantereine");
      // Manu 09/12/2026 (remplace l'épure du 06/12) : le chauffeur sous le client ; pas de camion.
      await expect(list.getByRole("listitem").filter({ hasText: "KER-03042" })).toContainText("Fatou Diallo");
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
    await expect(sel.getByRole("button", { name: "Signer 1 lettre" })).toBeVisible();
    // Actions DANS la ligne (icônes), plus de menu « ⋮ » flottant (Manu 08/12/2026).
    await expect(row.getByRole("button", { name: /^Exporter en PDF : / })).toBeVisible();
    await expect(row.getByRole("button", { name: /^Actions/ })).toHaveCount(0);
    await page.getByRole("searchbox", { name: "Rechercher une lettre" }).fill("KER-03042");
    await expect(table.getByRole("row")).toHaveCount(2); // en-tête + 1 lettre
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
