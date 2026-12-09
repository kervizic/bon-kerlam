import { nouvelleLettre } from "./helpers/screens";
import { expect, test, type Page } from "@playwright/test";
import { expectNoAxeViolations } from "./helpers/axe";

/** Fiche de choix d'un lieu : modifier un site / un projet (droits migration 0018). */
async function newLetter(page: Page, role: string) {
  await page.goto(`?demo=1&role=${role}#/mes-lv`);
  await nouvelleLettre(page);
  await page.getByRole("article", { name: "Tour n°1" }).waitFor();
}
const tour = (page: Page) => page.getByRole("article", { name: "Tour n°1" });
const choix = (page: Page) => page.getByRole("dialog", { name: /^Chargement - tour n°1/ });
async function ouvrirChoix(page: Page) {
  await tour(page).getByRole("button", { name: /Lieu de chargement/ }).click();
  await choix(page).waitFor();
}

test.describe("Modifier un site ou un projet depuis la fiche de lieu", () => {
  test("chauffeur : crayon sur SON site seulement ; modifier nom et adresse ; le tour suit", async ({ page, isMobile }) => {
    if (isMobile) await page.setViewportSize({ width: 360, height: 780 });
    await newLetter(page, "chauffeur");
    await ouvrirChoix(page);
    await page.getByRole("searchbox", { name: "Rechercher un lieu" }).fill("Dépôt Martin");
    await choix(page).getByRole("button", { name: "Créer un site" }).click();
    const nouveau = page.getByRole("dialog", { name: "Nouveau site" });
    await nouveau.getByLabel("Adresse, CP et ville").fill("1 rue des Lilas, 77410 Claye-Souilly");
    await expect(nouveau.getByText("Enregistré")).toBeVisible();
    await nouveau.getByRole("button", { name: "Fermer" }).click();
    await expect(tour(page).getByRole("button", { name: /Lieu de chargement : Dépôt Martin/ })).toBeVisible();

    await ouvrirChoix(page);
    await expect(choix(page).getByRole("button", { name: "Modifier le site Dépôt Martin" })).toBeVisible();
    await expect(choix(page).getByRole("button", { name: /^Modifier le site Asten/ })).toHaveCount(0);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(over).toBeLessThanOrEqual(0);
    await choix(page).getByRole("button", { name: "Modifier le site Dépôt Martin" }).click();
    const fiche = page.getByRole("dialog", { name: "Modifier le site" });
    await fiche.getByLabel("Nom du site").fill("Dépôt Martin Nord");
    await fiche.getByLabel("Adresse, CP et ville").fill("2 rue des Lilas, 77410 Claye-Souilly");
    await expect(fiche.getByText("Enregistré")).toBeVisible();
    await fiche.getByRole("button", { name: "Fermer" }).click();
    // La fiche de choix se rouvre, à jour ; le tour affiche le nouveau nom (référence au site).
    await expect(choix(page).getByText("2 rue des Lilas, 77410 Claye-Souilly")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(tour(page).getByRole("button", { name: /Lieu de chargement : Dépôt Martin Nord/ })).toBeVisible();
  });

  test("bureau : crayon sur tous les sites", async ({ page }) => {
    await newLetter(page, "admin");
    await ouvrirChoix(page);
    await expect(choix(page).getByRole("button", { name: /^Modifier le site Asten/ })).toBeVisible();
    await expectNoAxeViolations(page);
  });

  test("projet sans adresse : à compléter puis choisi (avec droit) ; non sélectionnable sans droit", async ({ page }) => {
    await newLetter(page, "chauffeur");
    const champ = page.locator("#f_projet_search");
    await champ.click();
    await champ.fill("Trottoirs rue Neuve");
    await page.getByRole("listbox").getByRole("option").filter({ hasText: "Créer « Trottoirs rue Neuve »" }).click();
    await ouvrirChoix(page);
    const autre = choix(page).getByRole("button", { name: /Bordures avenue de Paris/ });
    await expect(autre).toContainText("Adresse à faire compléter par le bureau");
    await expect(autre).toBeDisabled();
    const mien = choix(page).getByRole("button", { name: /Trottoirs rue Neuve/ }).first();
    await expect(mien).toContainText("Adresse à compléter");
    await mien.click();
    const fiche = page.getByRole("dialog", { name: "Modifier le projet" });
    await fiche.getByLabel(/Adresse, CP et ville/).fill("3 rue Neuve, 77400 Lagny-sur-Marne");
    await expect(fiche.getByText("Enregistré")).toBeVisible();
    await fiche.getByRole("button", { name: "Fermer" }).click();
    await expect(tour(page).getByRole("button", { name: /Lieu de chargement : 3 rue Neuve/ })).toBeVisible();
  });

  test("projet avec adresse : crayon « Modifier le projet » (bureau) ; choisir un lieu marche toujours", async ({ page }) => {
    await newLetter(page, "admin");
    await ouvrirChoix(page);
    await expect(choix(page).getByRole("button", { name: "Modifier le projet Réfection voirie Chantereine" })).toBeVisible();
    await choix(page).getByRole("button", { name: /^Réfection voirie Chantereine/ }).click();
    await expect(tour(page).getByRole("button", { name: /Lieu de chargement : Avenue des Peupliers/ })).toBeVisible();
  });

  test("adresses posées sans chantier : jamais reproposées (Manu 09/12/2026)", async ({ page }) => {
    await newLetter(page, "chauffeur");
    await ouvrirChoix(page);
    await expect(choix(page).getByRole("heading", { name: "Chantiers récents" })).toHaveCount(0);
    await expect(choix(page).getByText("18 rue du Chantier, 77400 Lagny-sur-Marne")).toHaveCount(0);
    await expect(choix(page).getByRole("button", { name: "Garder comme site" })).toHaveCount(0);
  });
});
