import { expect, test, type Page } from "@playwright/test";
import { expectNoAxeViolations } from "./helpers/axe";

async function newLetter(page: Page) {
  await page.goto("?demo=1#/mes-lv");
  await page.getByRole("button", { name: "Nouvelle lettre de voiture" }).click();
  await page.getByRole("region", { name: "En-tête de la lettre" }).waitFor();
}
async function pickClient(page: Page, nom: string) {
  const input = page.locator("#f_client_search");
  await input.click();
  await input.fill(nom);
  await page.getByRole("listbox").getByRole("option", { name: nom, exact: true }).first().click();
}
async function clearClient(page: Page) {
  const champ = page.locator("#f_client_search").locator("xpath=ancestor::*[.//button][1]");
  await champ.getByRole("button", { name: /^Effacer/ }).first().click();
}

test.describe("Projets de la lettre : champ de saisie", () => {
  const champ = (page: Page) => page.locator("#f_projet_search");
  const options = (page: Page) => page.getByRole("listbox").getByRole("option");
  const pastilles = (page: Page) => page.getByRole("list", { name: "Projets de la lettre" }).getByRole("listitem");

  test("sans client : désactivé et expliqué", async ({ page }) => {
    await newLetter(page);
    await clearClient(page);
    await expect(champ(page)).toBeDisabled();
    await expect(champ(page)).toHaveAttribute("placeholder", "Choisissez d'abord un client");
  });

  test("ajout, plusieurs projets, coche, retrait par la liste et par la pastille", async ({ page, isMobile }) => {
    if (isMobile) await page.setViewportSize({ width: 360, height: 780 });
    await newLetter(page);
    await pickClient(page, "Travaux Publics Chantereine");
    await expect(champ(page)).toHaveAttribute("placeholder", "Projet (facultatif)");
    expect((await page.locator("div:has(> #f_projet_search)").boundingBox())!.height).toBeGreaterThanOrEqual(47.5);
    await champ(page).click();
    await champ(page).fill("réfection");
    await options(page).filter({ hasText: "Réfection voirie Chantereine" }).click();
    await expect(pastilles(page)).toHaveCount(1);
    await champ(page).click();
    await champ(page).fill("enrob");
    await options(page).filter({ hasText: "Enrobés parking mairie" }).click();
    await expect(pastilles(page)).toHaveCount(2);
    await expect(champ(page)).toHaveValue(""); // la saisie se vide après un ajout
    // Projet déjà ajouté : marqué, le toucher le retire.
    await champ(page).click();
    const deja = options(page).filter({ hasText: "Réfection voirie Chantereine" });
    await expect(deja).toContainText("ajouté");
    await deja.click();
    await expect(pastilles(page)).toHaveCount(1);
    // Retrait par la croix de la pastille (zone de 48 px).
    const croix = page.getByRole("button", { name: "Retirer le projet Enrobés parking mairie" });
    expect((await croix.boundingBox())!.width).toBeGreaterThanOrEqual(47.5);
    await croix.click();
    await expect(page.getByRole("list", { name: "Projets de la lettre" })).toHaveCount(0);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(over).toBeLessThanOrEqual(0);
  });

  test("création par saisie : « Créer « texte » » crée le projet du client et l'ajoute", async ({ page }) => {
    await newLetter(page);
    await pickClient(page, "Travaux Publics Chantereine");
    await champ(page).click();
    await champ(page).fill("Trottoirs rue Neuve");
    await options(page).filter({ hasText: "Créer « Trottoirs rue Neuve »" }).click();
    await expect(pastilles(page).filter({ hasText: "Trottoirs rue Neuve" })).toHaveCount(1);
    // Le projet existe désormais dans la liste du client.
    await champ(page).click();
    await champ(page).fill("Trottoirs");
    await expect(options(page).filter({ hasText: "Trottoirs rue Neuve" })).toContainText("ajouté");
    await expectNoAxeViolations(page);
  });

  test("client sans projet : la liste le dit", async ({ page }) => {
    await newLetter(page);
    await pickClient(page, "Veolia");
    await champ(page).click();
    await expect(options(page).filter({ hasText: "Aucun projet pour ce client - tapez un nom pour en créer un" })).toBeVisible();
    await page.keyboard.press("Escape");
    // Fiche rapide existante (nom et / ou adresse) toujours accessible.
    await page.getByRole("button", { name: "Nouveau projet avec adresse" }).click();
    await expect(page.getByRole("dialog", { name: "Nouveau projet" })).toBeVisible();
  });
});

test.describe("Créer depuis une liste (Contact, Client)", () => {
  test("Contact : création en tapant un nom inconnu, liste vide expliquée, pas d'entrée permanente", async ({ page }) => {
    await newLetter(page);
    const contact = page.locator("#f_interlocuteur_search");
    await contact.click();
    await expect(page.getByRole("listbox").getByRole("option", { name: /Nouveau contact/ })).toHaveCount(0);
    await contact.fill("Zoé Essai");
    await expect(page.getByRole("listbox").getByRole("option", { name: /Créer un contact signataire « Zoé Essai »/ })).toBeVisible();
    await page.keyboard.press("Escape");
    await pickClient(page, "Veolia");
    await contact.click();
    const vide = page.getByRole("listbox").getByRole("option", { name: "Aucun contact pour ce client - tapez un nom pour le créer" });
    await expect(vide).toBeVisible();
    await expect(vide).toHaveAttribute("aria-disabled", "true");
    await expectNoAxeViolations(page);
  });

  test("Client : pas d'entrée permanente ; menu ⋮ « Actions sur le client » / « Modifier le client »", async ({ page }) => {
    await newLetter(page);
    await page.locator("#f_client_search").click();
    await expect(page.getByRole("listbox").getByRole("option", { name: /Nouveau client/ })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Actions sur le client" }).click();
    await expect(page.getByRole("menuitem", { name: "Modifier le client" })).toBeVisible();
    await expect(page.locator("#f_client_search").locator("xpath=ancestor::*[.//button][1]").getByRole("button", { name: "Effacer" })).toHaveCount(1);
  });
});
