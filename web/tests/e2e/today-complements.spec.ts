import { nouvelleLettre } from "./helpers/screens";
import { expect, test, type Page } from "@playwright/test";
import { expectNoAxeViolations } from "./helpers/axe";

async function newLetter(page: Page) {
  await page.goto("?demo=1#/mes-lv");
  await nouvelleLettre(page);
  await expect(page.getByRole("heading", { level: 1, name: /^Bon\b/ })).toBeVisible();
}

test.describe("Aujourd'hui : fiches rapides et choix de lieu (mode démo)", () => {
  test("fiche rapide client depuis le champ : nom repris, adresse requise, client choisi", async ({ page }) => {
    await newLetter(page);
    await page.locator("#f_client_search").fill("Carrières Démo Nouvelles");
    await page.getByRole("option", { name: /Créer un client « Carrières Démo Nouvelles »/ }).click();
    const sheet = page.getByRole("dialog", { name: "Nouveau client" });
    await expect(sheet.getByLabel("Nom / raison sociale")).toHaveValue("Carrières Démo Nouvelles");
    await sheet.getByLabel(/Adresse, CP et ville/).fill("1 rue Démo, 77410 Claye-Souilly");
    await expect(sheet).toContainText("Enregistré");
    await page.keyboard.press("Escape");
    await expect(page.locator("#f_client_search")).toHaveValue("Carrières Démo Nouvelles");
  });

  test("fiche rapide contact : e-mail invalide signalé", async ({ page }) => {
    await newLetter(page);
    await page.locator("#f_interlocuteur_search").fill("Paul Démo");
    await page.getByRole("option", { name: /Créer un contact signataire/ }).click();
    const sheet = page.getByRole("dialog", { name: "Nouveau contact signataire" });
    await sheet.getByLabel("E-mail (obligatoire)").fill("paul@");
    await sheet.getByLabel("E-mail (obligatoire)").blur();
    await expect(sheet.getByText("E-mail invalide")).toBeVisible();
  });

  test("création d'article depuis une ligne", async ({ page }) => {
    await newLetter(page);
    const tour = page.getByRole("article", { name: "Tour n°1" });
    await tour.getByRole("button", { name: /Lieu de chargement/ }).click();
    await page.getByRole("dialog").getByRole("listitem").first().getByRole("button").first().click();
    await tour.getByLabel("Article de la ligne 1").selectOption({ label: "+ Créer un article…" });
    const sheet = page.getByRole("dialog", { name: "Nouvel article" });
    await sheet.getByLabel("Nom de l'article").fill("Gravier 6/10 démo");
    await expect(sheet).toContainText("Enregistré");
    await page.keyboard.press("Escape");
    await expect(tour.getByLabel("Article de la ligne 1")).toHaveValue(/\d+/);
  });

  test("lieu : suggestions d'adresses (démo, sans réseau), « Près de moi », « Ici »", async ({ page, context }) => {
    await context.grantPermissions(["geolocation"]);
    await context.setGeolocation({ latitude: 48.946, longitude: 2.687 });
    await newLetter(page);
    await page.getByRole("article", { name: "Tour n°1" }).getByRole("button", { name: /Lieu de déchargement/ }).click();
    const sheet = page.getByRole("dialog", { name: /^Déchargement - tour n°/ });
    await expect(sheet.getByText("Nouvelle adresse")).toBeVisible();
    await sheet.getByLabel("Rechercher un lieu").fill("Port");
    await expect(sheet.getByRole("heading", { name: "Adresses" })).toBeVisible();
    await expect(sheet.getByRole("button", { name: /Port.*Utiliser cette adresse/ })).toBeVisible();
    await sheet.getByRole("button", { name: "Effacer la recherche" }).click();
    await sheet.getByRole("button", { name: "Près de moi" }).click();
    await expect(sheet.getByRole("button", { name: "Près de moi" })).toHaveAttribute("aria-pressed", "true");
    await expect(sheet.getByText(/\d+(\.\d)? (m|km)/).first()).toBeVisible();
    await sheet.getByRole("button", { name: "Ici", exact: true }).click();
    await expect(sheet.getByLabel("Rechercher un lieu")).toHaveValue(/Lagny-Démo/);
  });

  for (const theme of ["clair", "sombre"] as const) {
    test(`axe fiche rapide et choix de lieu (${theme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme === "sombre" ? "dark" : "light" });
      await newLetter(page);
      await page.getByRole("article", { name: "Tour n°1" }).getByRole("button", { name: /Lieu de chargement/ }).click();
      await page.getByRole("dialog").getByLabel("Rechercher un lieu").fill("Lagny");
      await page.waitForTimeout(600);
      await expectNoAxeViolations(page);
    });
  }
});

test.describe("saisie (mode démo)", () => {
  test("champs natifs en 16 px au toucher (pas de zoom iOS) ; aide ⓘ au toucher", async ({ page, isMobile }) => {
    test.skip(!isMobile, "écran tactile");
    await newLetter(page);
    expect(await page.locator("#f-date").evaluate((e) => getComputedStyle(e).fontSize)).toBe("16px");
    await page.getByRole("button", { name: "Aide : Date" }).click();
    await expect(page.getByText("Jour du transport.")).toBeVisible();
  });

  test("récents : le dernier client choisi remonte en tête de liste (après les plus utilisés)", async ({ page }) => {
    await newLetter(page);
    await page.locator("#f_client_search").click();
    const options = page.getByRole("listbox").getByRole("option");
    const last = await options.last().innerText();
    await options.last().click();
    await page.locator("#f_client_search").click();
    // « Les plus utilisés » (5 au plus, Manu 09/12/2026) passent devant ; le dernier choisi
    // remonte juste après eux (avant l'ordre alphabétique).
    const premiers = (await page.getByRole("listbox").getByRole("option").allInnerTexts()).slice(0, 6);
    expect(premiers).toContain(last);
  });
});
