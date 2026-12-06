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

test.describe("Projets de la lettre", () => {
  test("champ : sans client désactivé et expliqué ; invite ; deux projets cochés affichés", async ({ page }) => {
    await newLetter(page);
    await clearClient(page);
    const champ = page.locator("#f_projets");
    await expect(champ).toBeDisabled();
    await expect(champ).toHaveText(/Choisissez d'abord un client/);
    await expect(page.getByText("Projets du bon")).toHaveCount(0);
    await pickClient(page, "Travaux Publics Chantereine");
    await expect(champ).toBeEnabled();
    await expect(champ).toHaveText(/Ajouter un projet \(facultatif\)/);
    expect((await champ.boundingBox())!.height).toBeGreaterThanOrEqual(47.5);
    await champ.click();
    const fiche = page.getByRole("dialog", { name: /Projets de la lettre/ });
    for (const nom of ["Réfection voirie Chantereine", "Enrobés parking mairie"]) {
      const c = fiche.getByRole("checkbox", { name: new RegExp(nom) });
      await c.click();
      await expect(c).toHaveAttribute("aria-checked", "true");
    }
    await expect(fiche.getByRole("button", { name: "Nouveau projet" })).toBeVisible();
    await expectNoAxeViolations(page);
    await page.keyboard.press("Escape");
    await expect(champ).toHaveText(/Enrobés parking mairie, Réfection voirie Chantereine/);
    // Décocher depuis la fiche
    await champ.click();
    await fiche.getByRole("checkbox", { name: /Enrobés parking mairie/ }).click();
    await page.keyboard.press("Escape");
    await expect(champ).not.toHaveText(/Enrobés/);
  });

  test("client sans projet : le champ le dit et propose d'en créer un", async ({ page }) => {
    await newLetter(page);
    await pickClient(page, "Veolia");
    const champ = page.locator("#f_projets");
    await expect(champ).toHaveText(/Aucun projet pour ce client - en créer un/);
    await champ.click();
    const fiche = page.getByRole("dialog", { name: /Projets de la lettre/ });
    await expect(fiche.getByText("Ce client n'a encore aucun projet.")).toBeVisible();
    await expect(fiche.getByRole("button", { name: "Nouveau projet" })).toBeVisible();
  });
});

test.describe("Créer depuis une liste (Contact, Client)", () => {
  test("Contact : « Nouveau contact » en bas de liste, création préremplie en saisie, liste vide expliquée", async ({ page }) => {
    await newLetter(page);
    const contact = page.locator("#f_interlocuteur_search");
    await contact.click();
    const liste = page.getByRole("listbox");
    const nouveau = liste.getByRole("option", { name: "Nouveau contact" });
    await expect(nouveau).toBeVisible();
    // Dernière entrée de la liste.
    await expect(liste.getByRole("option").last()).toHaveText("Nouveau contact");
    await nouveau.click();
    const fiche = page.getByRole("dialog", { name: "Nouveau contact signataire" });
    await expect(fiche).toBeVisible();
    await fiche.getByRole("button", { name: "Fermer" }).click();
    await expect(fiche).toHaveCount(0);
    // En saisie : « Créer un contact signataire « … » », sans doublon « Nouveau contact ».
    await contact.click();
    await contact.fill("Zoé Essai");
    await expect(page.getByRole("listbox").getByRole("option", { name: /Créer un contact signataire « Zoé Essai »/ })).toBeVisible();
    await expect(page.getByRole("listbox").getByRole("option", { name: "Nouveau contact" })).toHaveCount(0);
    await page.keyboard.press("Escape");
    // Client sans contact
    await pickClient(page, "Veolia");
    await contact.click();
    const vide = page.getByRole("listbox").getByRole("option", { name: "Aucun contact pour ce client" });
    await expect(vide).toBeVisible();
    await expect(vide).toHaveAttribute("aria-disabled", "true");
    await expect(page.getByRole("listbox").getByRole("option", { name: "Nouveau contact" })).toBeVisible();
    await expectNoAxeViolations(page);
  });

  test("Client : « Nouveau client » ; menu ⋮ nommé « Actions sur le client » avec « Modifier le client »", async ({ page }) => {
    await newLetter(page);
    await page.locator("#f_client_search").click();
    await expect(page.getByRole("listbox").getByRole("option", { name: "Nouveau client" })).toBeVisible();
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Actions sur le client" }).click();
    await expect(page.getByRole("menuitem", { name: "Modifier le client" })).toBeVisible();
    // Noms accessibles du registre traduits
    await expect(page.locator("#f_client_search").locator("xpath=ancestor::*[.//button][1]").getByRole("button", { name: "Effacer" })).toHaveCount(1);
  });
});
