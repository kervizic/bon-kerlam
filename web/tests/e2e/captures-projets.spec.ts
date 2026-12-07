import { test, type Page } from "@playwright/test";

/** Captures projets- / contact- : PROJETS_DIR=/chemin npx playwright test captures-projets --project=iphone */
const DIR = process.env.PROJETS_DIR;
const HIDE = 'header{position:static!important}.fixed.inset-x-0.bottom-0,[aria-label="Action principale"]{display:none!important}';

async function pickClient(page: Page, nom: string) {
  const input = page.locator("#f_client_search, #f-client").first();
  await input.click();
  await input.fill(nom);
  await page.getByRole("listbox").getByRole("option", { name: nom, exact: true }).first().click();
  await page.waitForTimeout(400);
}

test.describe("captures projets et contact", () => {
  test.skip(!DIR, "PROJETS_DIR non défini");
  for (const theme of ["clair", "sombre"] as const)
    test(`projets et contact ${theme}`, async ({ page }) => {
      const shot = async (name: string, el = page.getByRole("region", { name: "En-tête de la lettre" })) => {
        await page.waitForTimeout(350);
        await el.screenshot({ path: `${DIR}/${name}-mobile-${theme}.png`, style: HIDE });
      };
      await page.goto(`?demo=1&theme=${theme}#/mes-lv`);
      await page.getByRole("button", { name: "Nouvelle lettre de voiture" }).click();
      await page.getByRole("region", { name: "En-tête de la lettre" }).waitFor();
      await pickClient(page, "Travaux Publics Chantereine");
      await shot("projets-champ-vide");
      const champ = page.locator("#f_projet_search");
      await champ.click();
      await champ.fill("Trottoirs");
      await page.getByRole("listbox").waitFor();
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${DIR}/projets-champ-saisie-mobile-${theme}.png`, style: HIDE });
      await page.keyboard.press("Escape");
      for (const q of ["réfection", "enrob"]) {
        await champ.click();
        await champ.fill(q);
        await page.getByRole("listbox").getByRole("option").first().click();
        await page.waitForTimeout(300);
      }
      await shot("projets-champ-deux-projets");
      // Liste Contact ouverte
      await page.locator("#f_interlocuteur_search, #f-contact").first().click();
      await page.getByRole("listbox").waitFor();
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${DIR}/contact-liste-mobile-${theme}.png`, style: HIDE });
      await page.keyboard.press("Escape");
      // Client sans contact : liste vide
      await pickClient(page, "Veolia");
      await page.locator("#f_interlocuteur_search, #f-contact").first().click();
      await page.waitForTimeout(500);
      await page.screenshot({ path: `${DIR}/contact-vide-mobile-${theme}.png`, style: HIDE });
    });
});

test.describe("captures pastilles de projets", () => {
  test.skip(!DIR, "PROJETS_DIR non défini");
  for (const theme of ["clair", "sombre"] as const)
    test(`pastilles et fiche modifier ${theme}`, async ({ page }) => {
      await page.goto(`?demo=1&role=chauffeur&theme=${theme}#/mes-lv`);
      await page.getByRole("button", { name: "Nouvelle lettre de voiture" }).click();
      const entete = page.getByRole("region", { name: "En-tête de la lettre" });
      await entete.waitFor();
      await pickClient(page, "Travaux Publics Chantereine");
      const champ = page.locator("#f_projet_search");
      await champ.click();
      await champ.fill("réfection");
      await page.getByRole("listbox").getByRole("option").first().click();
      await champ.click();
      await champ.fill("Trottoirs rue Neuve");
      await page.getByRole("listbox").getByRole("option").filter({ hasText: "Créer « Trottoirs rue Neuve »" }).click();
      await page.waitForTimeout(450);
      await entete.screenshot({ path: `${DIR}/projets-champ-pastilles-mobile-${theme}.png`, style: HIDE });
      await page.getByRole("button", { name: "Modifier le projet Trottoirs rue Neuve" }).click();
      await page.getByRole("dialog", { name: "Modifier le projet" }).waitFor();
      await page.waitForTimeout(450);
      await page.screenshot({ path: `${DIR}/projets-fiche-modifier-mobile-${theme}.png` });
    });
});

test.describe("captures crayons de la fiche de lieu", () => {
  test.skip(!DIR, "PROJETS_DIR non défini");
  for (const theme of ["clair", "sombre"] as const)
    test(`lieu crayons ${theme}`, async ({ page }) => {
      await page.goto(`?demo=1&role=chauffeur&theme=${theme}#/mes-lv`);
      await page.getByRole("button", { name: "Nouvelle lettre de voiture" }).click();
      const tour = page.getByRole("article", { name: "Tour n°1" });
      await tour.waitFor();
      const champ = page.locator("#f_projet_search");
      await champ.click();
      await champ.fill("Trottoirs rue Neuve");
      await page.getByRole("listbox").getByRole("option").filter({ hasText: "Créer « Trottoirs rue Neuve »" }).click();
      await tour.getByRole("button", { name: /Lieu de chargement/ }).click();
      await page.getByRole("searchbox", { name: "Rechercher un lieu" }).fill("Dépôt Martin");
      await page.getByRole("dialog").getByRole("button", { name: "Créer un site" }).click();
      const nouveau = page.getByRole("dialog", { name: "Nouveau site" });
      await nouveau.getByLabel("Adresse, CP et ville").fill("1 rue des Lilas, 77410 Claye-Souilly");
      await nouveau.getByText("Enregistré").waitFor();
      await nouveau.getByRole("button", { name: "Fermer" }).click();
      await tour.getByRole("button", { name: /Lieu de déchargement/ }).click();
      await page.getByRole("dialog").waitFor();
      await page.waitForTimeout(500);
      await page.screenshot({ path: `${DIR}/lieu-crayons-mobile-${theme}.png` });
      await page.getByRole("dialog").getByRole("button", { name: "Modifier le site Dépôt Martin" }).click();
      await page.getByRole("dialog", { name: "Modifier le site" }).waitFor();
      await page.waitForTimeout(450);
      await page.screenshot({ path: `${DIR}/lieu-fiche-modifier-site-mobile-${theme}.png` });
    });
});

test.describe("capture retour prérempli", () => {
  test.skip(!DIR, "PROJETS_DIR non défini");
  test("retour ligne préremplie sombre", async ({ page }) => {
    await page.goto("?demo=1&theme=sombre#/mes-lv");
    await page.getByRole("button", { name: "Nouvelle lettre de voiture" }).click();
    const tour = page.getByRole("article", { name: "Tour n°1" });
    for (const [which, adr] of [["chargement", "5 rue Inconnue, 77000 Melun"], ["déchargement", "8 rue Lointaine, 77000 Melun"]] as const) {
      await tour.getByRole("button", { name: new RegExp(`Lieu de ${which}`) }).click();
      await page.getByRole("searchbox", { name: "Rechercher un lieu" }).fill(adr);
      await page.getByRole("button", { name: /Utiliser cette adresse/ }).click();
    }
    await tour.getByRole("button", { name: /^Retour chargé : / }).click();
    await tour.getByRole("list", { name: "Marchandises du retour" }).getByLabel("Quantité de la ligne 1").waitFor();
    await page.waitForTimeout(450);
    await tour.screenshot({ path: `${DIR}/retour-ligne-pre-remplie-mobile-sombre.png`, style: HIDE });
  });
});

test.describe("captures panneau retour", () => {
  test.skip(!DIR || !process.env.RETOUR_TAG, "PROJETS_DIR / RETOUR_TAG non définis");
  for (const theme of ["clair", "sombre"] as const)
    test(`panneau retour ${theme}`, async ({ page }) => {
      await page.goto(`?demo=1&theme=${theme}#/mes-lv`);
      await page.getByRole("button", { name: "Nouvelle lettre de voiture" }).click();
      const tour = page.getByRole("article", { name: "Tour n°1" });
      await tour.getByRole("button", { name: /Lieu de chargement/ }).click();
      await page.getByRole("searchbox", { name: "Rechercher un lieu" }).fill("5 rue Inconnue, 77000 Melun");
      await page.getByRole("button", { name: /Utiliser cette adresse/ }).click();
      await tour.getByRole("button", { name: /Lieu de déchargement/ }).click();
      await page.getByRole("dialog").getByRole("button", { name: /Site Nord Valoris/ }).first().click();
      await tour.getByRole("button", { name: /^Retour chargé : / }).click();
      await tour.getByText(/^Repris du dernier chargement/).waitFor();
      await page.waitForTimeout(450);
      await tour.screenshot({ path: `${DIR}/retour-panneau-${process.env.RETOUR_TAG}-mobile-${theme}.png`, style: HIDE });
    });
});
