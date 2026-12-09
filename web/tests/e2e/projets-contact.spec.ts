import { etatsLettres } from "./helpers/screens";
import { expect, test, type Page } from "@playwright/test";
import { expectNoAxeViolations } from "./helpers/axe";

async function newLetter(page: Page, role = "") {
  await page.goto(`?demo=1${role ? `&role=${role}` : ""}#/mes-lv`);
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
    const croix = page.getByRole("button", { name: "Retirer le projet Enrobés parking mairie de la lettre" });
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
    await expect(page.getByRole("button", { name: /Nouveau projet avec adresse/ })).toHaveCount(0);
  });
});

test.describe("Projets : modifier depuis la pastille", () => {
  test("projet créé en tapant : le nom ouvre « Modifier le projet », nom et adresse modifiés partout", async ({ page, isMobile }) => {
    if (isMobile) await page.setViewportSize({ width: 360, height: 780 });
    await newLetter(page, "chauffeur");
    await pickClient(page, "Travaux Publics Chantereine");
    const champ = page.locator("#f_projet_search");
    await champ.click();
    await champ.fill("Trottoirs rue Neuve");
    await page.getByRole("listbox").getByRole("option").filter({ hasText: "Créer « Trottoirs rue Neuve »" }).click();
    const modifier = page.getByRole("button", { name: "Modifier le projet Trottoirs rue Neuve" });
    await expect(modifier).toBeVisible();
    const croix = page.getByRole("button", { name: "Retirer le projet Trottoirs rue Neuve de la lettre" });
    const m = (await modifier.boundingBox())!, c = (await croix.boundingBox())!;
    expect(m.height).toBeGreaterThanOrEqual(47.5);
    expect(c.width).toBeGreaterThanOrEqual(47.5);
    expect(m.x + m.width).toBeLessThanOrEqual(c.x + 0.5); // pas de chevauchement
    await modifier.click();
    const fiche = page.getByRole("dialog", { name: "Modifier le projet" });
    await expect(fiche.getByLabel(/Nom du projet/)).toHaveValue("Trottoirs rue Neuve");
    await fiche.getByLabel(/Nom du projet/).fill("Trottoirs rue Neuve lot 2");
    await fiche.getByLabel(/Adresse, CP et ville/).fill("3 rue Neuve, 77400 Lagny-sur-Marne");
    await expect(fiche.getByText("Enregistré")).toBeVisible();
    await fiche.getByRole("button", { name: "Fermer" }).click();
    await expect(page.getByRole("button", { name: "Modifier le projet Trottoirs rue Neuve lot 2" })).toBeVisible();
    // Liste du champ à jour
    await champ.click();
    await champ.fill("lot 2");
    await expect(page.getByRole("listbox").getByRole("option").filter({ hasText: "Trottoirs rue Neuve lot 2" })).toBeVisible();
    await page.keyboard.press("Escape");
    // Propositions de lieux à jour (« Projets de la lettre »)
    await page.getByRole("article", { name: "Tour n°1" }).getByRole("button", { name: /Lieu de chargement/ }).click();
    await expect(page.getByRole("dialog").getByText("3 rue Neuve, 77400 Lagny-sur-Marne")).toBeVisible();
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(over).toBeLessThanOrEqual(0);
  });

  test("chauffeur : projet d'un autre créateur sans crayon, retrait possible ; bureau : crayon", async ({ page }) => {
    await newLetter(page, "chauffeur");
    await pickClient(page, "Travaux Publics Chantereine");
    const champ = page.locator("#f_projet_search");
    await champ.click();
    await champ.fill("réfection");
    await page.getByRole("listbox").getByRole("option").filter({ hasText: "Réfection voirie Chantereine" }).click();
    const liste = page.getByRole("list", { name: "Projets de la lettre" });
    await expect(liste.getByText("Réfection voirie Chantereine")).toBeVisible();
    await expect(page.getByRole("button", { name: /^Modifier le projet Réfection/ })).toHaveCount(0);
    await page.getByRole("button", { name: "Retirer le projet Réfection voirie Chantereine de la lettre" }).click();
    await expect(liste).toHaveCount(0);

    await newLetter(page, "admin");
    await pickClient(page, "Travaux Publics Chantereine");
    await champ.click();
    await champ.fill("réfection");
    await page.getByRole("listbox").getByRole("option").filter({ hasText: "Réfection voirie Chantereine" }).click();
    await expect(page.getByRole("button", { name: "Modifier le projet Réfection voirie Chantereine" })).toBeVisible();
    await expectNoAxeViolations(page);
  });

  test("« Modifier le contact » : même fiche rapide (titre, champs 48 px, Fermer)", async ({ page }) => {
    await newLetter(page);
    // Passe impeccable : « Modifier » sur la ligne du libellé (plus de menu ⋮).
    await page.getByRole("button", { name: "Modifier le contact" }).click();
    const fiche = page.getByRole("dialog", { name: "Modifier le contact signataire" });
    await expect(fiche.getByRole("button", { name: "Fermer" })).toBeVisible();
    for (const h of await fiche.locator("input").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height))) expect(h).toBeGreaterThanOrEqual(47.5);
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

  test("Client : pas d'entrée permanente ; « Modifier le client » sur la ligne du libellé, champ pleine largeur", async ({ page }) => {
    await newLetter(page);
    await page.locator("#f_client_search").click();
    await expect(page.getByRole("listbox").getByRole("option", { name: /Nouveau client/ })).toHaveCount(0);
    await page.keyboard.press("Escape");
    const modifier = page.getByRole("button", { name: "Modifier le client" });
    await expect(modifier).toBeVisible();
    expect((await modifier.boundingBox())!.height).toBeGreaterThanOrEqual(47.5);
    await expect(page.getByRole("button", { name: /^Actions sur/ })).toHaveCount(0);
    // Le champ n'a plus de voisin : il prend toute la largeur de la fiche.
    const champ = (await page.locator("#f_client_search").locator("xpath=ancestor::*[.//button][1]").boundingBox())!;
    const date = (await page.locator("#f-date").boundingBox())!;
    expect(champ.x + champ.width).toBeGreaterThanOrEqual(date.x + date.width - 60);
    await expect(page.locator("#f_client_search").locator("xpath=ancestor::*[.//button][1]").getByRole("button", { name: "Effacer" })).toHaveCount(1);
  });
});

test.describe("Projets au changement de client (décision Manu 07/12/2026)", () => {
  async function deuxProjets(page: Page) {
    const champ = page.locator("#f_projet_search");
    for (const q of ["réfection", "enrob"]) {
      await champ.click();
      await champ.fill(q);
      await page.getByRole("listbox").getByRole("option").first().click();
    }
    await expect(page.getByRole("list", { name: "Projets de la lettre" }).getByRole("listitem")).toHaveCount(2);
  }

  test("autre client : projets de l'ancien client retirés, message discret", async ({ page }) => {
    await newLetter(page);
    await deuxProjets(page);
    await pickClient(page, "Veolia");
    await expect(page.getByText("2 projets retirés : ils appartenaient à l'ancien client")).toBeVisible();
    await expect(page.getByRole("list", { name: "Projets de la lettre" })).toHaveCount(0);
  });

  test("même client re-choisi : rien ne change", async ({ page }) => {
    await newLetter(page);
    await deuxProjets(page);
    await pickClient(page, "Travaux Publics Chantereine");
    await expect(page.getByRole("list", { name: "Projets de la lettre" }).getByRole("listitem")).toHaveCount(2);
    await expect(page.getByText(/projets? retirés?/)).toHaveCount(0);
  });

  test("client vidé : tous les projets retirés", async ({ page }) => {
    await newLetter(page);
    await deuxProjets(page);
    await clearClient(page);
    await expect(page.getByText("2 projets retirés : ils appartenaient à l'ancien client")).toBeVisible();
    await expect(page.getByRole("list", { name: "Projets de la lettre" })).toHaveCount(0);
  });

  test("lettre signée : client non modifiable, rien ne bouge", async ({ page }) => {
    await page.goto("?demo=1#/mes-lv");
    await etatsLettres(page, ["Signées"]);
    await page.getByRole("list", { name: "Lettres signées" }).getByRole("listitem").first().getByRole("button").filter({ hasText: /KER-/ }).click();
    await expect(page.locator("#f_client_search")).toBeDisabled();
    await expect(page.locator("#f_projet_search")).toBeDisabled();
  });
});

test.describe("Bon neuf : projets du dernier bon repris (décision Manu 07/12/2026)", () => {
  test("nouvelle lettre après un bon rempli : client et projets de ce client repris", async ({ page }) => {
    await newLetter(page);
    await pickClient(page, "Travaux Publics Chantereine");
    const champ = page.locator("#f_projet_search");
    await champ.click();
    await champ.fill("réfection");
    await page.getByRole("listbox").getByRole("option").filter({ hasText: "Réfection voirie Chantereine" }).click();
    // Un tour pour que ce bon ne soit plus « vierge » (sinon il serait rouvert).
    const tour = page.getByRole("article", { name: "Tour n°1" });
    await tour.getByRole("button", { name: /Lieu de chargement/ }).click();
    await page.getByRole("dialog").getByRole("listitem").first().getByRole("button").first().click();
    await expect(tour.getByRole("button", { name: /Lieu de chargement : (?!Choisir)/ })).toBeVisible();
    await page.evaluate(() => (window.location.hash = "#/mes-lv"));
    await page.getByRole("button", { name: "Nouvelle lettre de voiture" }).click();
    await expect(page.locator("#f_client_search")).toHaveValue("Travaux Publics Chantereine");
    await expect(page.getByRole("list", { name: "Projets de la lettre" }).getByText("Réfection voirie Chantereine")).toBeVisible();
  });
});
