import { expect, test } from "@playwright/test";
import { signerLeBon } from "./helpers/fiche";
import { expectNoAxeViolations } from "./helpers/axe";

test.describe("Aujourd'hui : en-tête de lettre (mode démo)", () => {
  test("nouvelle lettre : numérotée dès l'ouverture, un seul bon vierge (0039)", async ({ page }) => {
    await page.goto("?demo=1#/mes-lv");
    const list = page.getByRole("list", { name: "Lettres à signer" });
    await expect(list.getByRole("listitem").first()).toBeVisible();
    const before = await list.getByRole("listitem").count();
    await page.getByRole("button", { name: "Nouvelle lettre de voiture" }).click();
    const sousTitre = page.getByRole("heading", { level: 1, name: "Bon", exact: true }).locator("xpath=following-sibling::*[1]");
    await expect(sousTitre).toHaveText(/^KER-\d+$/);
    const numero = await sousTitre.textContent();
    await expect(page.getByText("Brouillon", { exact: true })).toHaveCount(0);
    // préremplie depuis le dernier bon : créneaux repris ; le matin (aucun tour), fiche dépliée
    await expect(page.getByLabel("Début du créneau 1")).not.toHaveValue("");
    await expect(page.getByRole("button", { name: "Ajouter un tour" })).toBeVisible();
    // navigation sans rechargement (la base démo vit en mémoire)
    await page.evaluate(() => (window.location.hash = "#/mes-lv"));
    await expect(list.getByRole("listitem")).toHaveCount(before + 1);
    // Bon vierge (sans tour) : pas de seconde « Nouvelle lettre » (un seul bon vierge).
    await expect(page.getByRole("button", { name: "Nouvelle lettre de voiture" })).toHaveCount(0);
    await expect(list.getByRole("listitem").filter({ hasText: numero ?? "" })).toHaveCount(1);
  });

  test("date qui n'est pas celle du jour : orange + « Aujourd'hui »", async ({ page }) => {
    await page.goto("?demo=1#/mes-lv");
    await page.getByRole("button", { name: "Nouvelle lettre de voiture" }).click();
    const date = page.locator("#f-date");
    await expect(page.getByText("Ce n'est pas la date du jour.")).toHaveCount(0);
    await date.fill("2026-12-02");
    await expect(page.getByText("Ce n'est pas la date du jour.")).toBeVisible();
    await expect(date).toHaveAttribute("aria-describedby", "f-date-decalee");
    await expectNoAxeViolations(page);
    await page.getByRole("button", { name: "Aujourd'hui", exact: true }).click();
    await expect(page.getByText("Ce n'est pas la date du jour.")).toHaveCount(0);
    const d = new Date();
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    await expect(date).toHaveValue(iso);
  });

  test("Terminer le bon : à signer, rien envoyé, nouveau bon ; Rouvrir pour corriger (0040)", async ({ page }) => {
    await page.goto("?demo=1#/mes-lv");
    await page.getByRole("button", { name: "Nouvelle lettre de voiture" }).click();
    const sousTitre = page.getByRole("heading", { level: 1, name: "Bon", exact: true }).locator("xpath=following-sibling::*[1]");
    await expect(sousTitre).toHaveText(/^KER-\d+$/);
    const numero = (await sousTitre.textContent()) ?? "";
    // Sans tour : « Terminer le bon » présent (0044, journée en régie).
    await expect(page.getByRole("button", { name: "Terminer le bon" })).toBeVisible();
    const tour = page.getByRole("article", { name: "Tour n°1" });
    await tour.getByRole("button", { name: /Lieu de chargement/ }).click();
    await page.getByRole("dialog").getByRole("listitem").first().getByRole("button").first().click();
    await page.getByRole("button", { name: "Terminer le bon" }).click();
    const fiche = page.getByRole("dialog", { name: `Terminer ${numero} ?` });
    await expect(fiche).toContainText("rien n'est envoyé au client");
    await expectNoAxeViolations(page);
    await fiche.getByRole("button", { name: "Terminer", exact: true }).click();
    await expect(page.getByText(`${numero} terminé : à signer quand vous voulez.`)).toBeVisible();
    // Bon suivant : un autre numéro.
    await expect(sousTitre).toHaveText(/^KER-\d+$/);
    await expect(sousTitre).not.toHaveText(numero);
    // Le bon terminé : « À signer » dans Mes lettres, lecture seule, rouvrable.
    await page.evaluate(() => (window.location.hash = "#/mes-lv"));
    const ligne = page.getByRole("list", { name: "Lettres à signer" }).getByRole("listitem").filter({ hasText: numero });
    await expect(ligne).toContainText("À signer");
    await ligne.getByRole("button", { name: new RegExp(`^${numero}`) }).click();
    await expect(page.getByText("Bon terminé, à signer. Rien n'a été envoyé au client.")).toBeVisible();
    await expect(page.locator("#f-date")).toBeDisabled();
    await page.getByRole("button", { name: "Rouvrir pour corriger" }).click();
    await expect(page.getByText(`${numero} rouvert : vous pouvez le corriger.`)).toBeVisible();
    await expect(page.locator("#f-date")).toBeEnabled();
  });

  test("signer avec des champs manquants : bandeau « À compléter » et champs en rouge", async ({ page }) => {
    await page.goto("?demo=1#/mes-lv");
    await page.getByRole("button", { name: "Nouvelle lettre de voiture" }).click();
    // « Autre destinataire » sans choisir de client : le destinataire manque
    await page.locator("#f-dest-mode").selectOption("autre_client");
    await signerLeBon(page);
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
