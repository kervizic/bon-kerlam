import { expect, test } from "@playwright/test";
import { expectNoAxeViolations } from "./helpers/axe";

test.describe("Aujourd'hui : en-tête de lettre (mode démo)", () => {
  test("nouvelle lettre : rien d'enregistré à l'ouverture, créée à la première saisie", async ({ page }) => {
    await page.goto("?demo=1#/mes-lv");
    const list = page.getByRole("list", { name: "Lettres à signer" });
    await expect(list.getByRole("listitem").first()).toBeVisible();
    const before = await list.getByRole("listitem").count();
    await page.getByRole("button", { name: "Nouvelle lettre de voiture" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Aujourd'hui" })).toBeVisible();
    await expect(page.getByText("Brouillon", { exact: true })).toBeVisible();
    // préremplie depuis le dernier bon : camion, client, contact, créneaux repris
    await expect(page.getByLabel("Début du créneau 1")).not.toHaveValue("");
    await expect(page.getByRole("button", { name: "Signer" })).toHaveCount(0); // pas encore enregistrée
    await page.locator("#f-date").fill("2026-12-02");
    await expect(page.getByRole("button", { name: "Signer" })).toBeVisible(); // créée à la 1re saisie
    // navigation sans rechargement (la base démo vit en mémoire)
    await page.evaluate(() => (window.location.hash = "#/mes-lv"));
    await expect(list.getByRole("listitem")).toHaveCount(before + 1);
  });

  test("signer avec des champs manquants : bandeau « À compléter » et champs en rouge", async ({ page }) => {
    await page.goto("?demo=1#/mes-lv");
    await page.getByRole("button", { name: "Nouvelle lettre de voiture" }).click();
    // « Autre destinataire » sans choisir de client : le destinataire manque
    await page.locator("#f-dest-mode").selectOption("autre_client");
    await page.getByRole("button", { name: "Signer" }).click();
    const box = page.getByRole("alert").filter({ hasText: "À compléter" });
    await expect(box).toContainText("Destinataire : à renseigner");
  });

  test("lettre numérotée ouverte depuis Mes lettres : numéro affiché", async ({ page }) => {
    await page.goto("?demo=1#/mes-lv");
    await page.getByRole("listitem").filter({ hasText: "KER-03042" }).getByRole("button", { name: /^KER-03042/ }).click();
    await expect(page.getByText("KER-03042")).toBeVisible();
    await expect(page.locator("#f_client_search")).not.toHaveValue("");
  });

  test("lettre signée : immuable", async ({ page }) => {
    await page.goto("?demo=1#/mes-lv");
    await page.getByRole("tab", { name: "Signées" }).click();
    await page.getByRole("list", { name: "Lettres signées" }).getByRole("listitem").first().getByRole("button").first().click();
    await expect(page.getByText("Lettre signée : elle n'est plus modifiable.")).toBeVisible();
    await expect(page.locator("#f-date")).toBeDisabled();
    await expect(page.getByRole("button", { name: "Signer" })).toHaveCount(0);
  });

  for (const theme of ["clair", "sombre"] as const) {
    test(`axe Aujourd'hui (${theme})`, async ({ page }) => {
      await page.goto(`?demo=1&theme=${theme}#/mes-lv`);
      await page.getByRole("listitem").filter({ hasText: "KER-03042" }).getByRole("button", { name: /^KER-03042/ }).click();
      await expect(page.getByText("KER-03042")).toBeVisible();
      await page.waitForTimeout(300);
      await expectNoAxeViolations(page);
    });
  }
});

test.describe("Sous-titre « Brouillon » -> numéro au premier tour (Manu 07/12/2026)", () => {
  test("le numéro remplace « Brouillon » sans recharger", async ({ page }) => {
    await page.goto("?demo=1#/mes-lv");
    await page.getByRole("button", { name: "Nouvelle lettre de voiture" }).click();
    const sousTitre = page.getByRole("heading", { level: 1, name: "Aujourd'hui" }).locator("xpath=following-sibling::*[1]");
    await expect(sousTitre).toHaveText("Brouillon");
    const tour = page.getByRole("article", { name: "Tour n°1" });
    await tour.getByRole("button", { name: /Lieu de chargement/ }).click();
    await page.getByRole("dialog").getByRole("listitem").first().getByRole("button").first().click();
    await expect(sousTitre).toHaveText(/^KER-\d+/);
    // Après rechargement : non testable en démo (données en mémoire remises à
    // zéro) ; avec le serveur, l'ouverture relit la lettre (getLv) et son numéro.
  });
});
