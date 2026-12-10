/**
 * Menu du bureau (Manu 09/12/2026, réclamé le 10/12) : Lettres · Clients · Entreprise · Réglages ;
 * pages à sections (sommaire à ancres sur ordinateur, repli mémorisé, recherche par section) ;
 * Tableau de bord et Planning retirés ; aucune ancienne entrée perdue.
 * Captures à la demande : MB_DIR=/chemin npx playwright test menu-bureau --project=bureau --project=iphone
 */
import { expect, test, type Page } from "@playwright/test";
import { expectNoAxeViolations } from "./helpers/axe";

const DIR = process.env.MB_DIR;
const hash = (page: Page) => new URL(page.url()).hash;

test.describe("menu du bureau", () => {
  for (const [ancienne, nouvelle] of [
    ["dashboard", "#/lv"],
    ["planning", "#/lv"],
    ["projets", "#/clients/sites-chantiers"],
    ["sites", "#/clients/sites-chantiers"],
    ["articles", "#/clients/articles"],
    ["prestations", "#/clients/prestations"],
    ["camions", "#/entreprise/camions"],
    ["chauffeurs", "#/entreprise/equipe"],
    ["utilisateurs", "#/entreprise/equipe"],
  ] as const)
    test(`ancienne adresse #/${ancienne} : redirigée vers ${nouvelle}`, async ({ page }) => {
      await page.goto(`?demo=1&role=admin#/${ancienne}`);
      await expect.poll(() => hash(page)).toBe(nouvelle);
    });

  test("première ouverture du bureau : Lettres ; ensuite, la dernière page", async ({ page }) => {
    await page.goto("?demo=1&role=admin#/lv");
    await page.getByRole("heading", { level: 1 }).first().waitFor();
    await page.goto("?demo=1&role=admin#/entreprise");
    await page.getByRole("heading", { level: 1, name: "Entreprise" }).waitFor();
    await page.goto("?demo=1&role=admin");
    await expect.poll(() => hash(page)).toBe("#/entreprise");
  });

  test("ordinateur : menus en haut à gauche, bascule à droite, sommaire des sections", async ({ page, isMobile }) => {
    test.skip(isMobile, "ordinateur");
    await page.goto("?demo=1&role=admin#/clients");
    const menus = page.getByRole("navigation", { name: "Menus bureau" });
    await expect(menus.getByRole("link")).toHaveText(["Lettres", "Clients", "Entreprise", "Réglages"]);
    await expect(menus.getByRole("link", { name: "Clients" })).toHaveAttribute("aria-current", "page");
    const bascule = page.getByRole("tablist", { name: "Changer de vue" });
    expect((await bascule.boundingBox())!.x).toBeGreaterThan((await menus.boundingBox())!.x + (await menus.boundingBox())!.width);
    const sommaire = page.getByRole("navigation", { name: "Sommaire de la page" });
    await expect(sommaire.getByRole("link")).toHaveText(["Clients", "Articles", "Prestations", "Sites et chantiers"]);
    await expect(page.getByRole("link", { name: "Tableau de bord" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Planning" })).toHaveCount(0);
    await expectNoAxeViolations(page);
  });

  test("ordinateur : ancre = défilement, surlignage, adresse et retour arrière", async ({ page, isMobile }) => {
    test.skip(isMobile, "ordinateur");
    await page.goto("?demo=1&role=admin#/clients");
    await page.locator("#section-clients").getByRole("button", { name: /^Ouvrir / }).first().waitFor();
    const sommaire = page.getByRole("navigation", { name: "Sommaire de la page" });
    await sommaire.getByRole("link", { name: "Prestations" }).click();
    await expect.poll(() => hash(page)).toBe("#/clients/prestations");
    await expect(sommaire.getByRole("link", { name: "Prestations" })).toHaveAttribute("aria-current", "location");
    await expect(page.locator("#section-prestations")).toBeInViewport();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    await sommaire.getByRole("link", { name: "Sites et chantiers" }).click();
    await expect.poll(() => hash(page)).toBe("#/clients/sites-chantiers");
    await page.goBack();
    await expect.poll(() => hash(page)).toBe("#/clients/prestations");
    await expect(page.locator("#section-prestations")).toBeInViewport();
    // Lien direct vers une section.
    await page.goto("?demo=1&role=admin#/entreprise/camions");
    await expect(page.locator("#section-camions")).toBeInViewport();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    await expect(page.getByRole("navigation", { name: "Sommaire de la page" }).getByRole("link", { name: "Camions" })).toHaveAttribute("aria-current", "location");
  });

  test("repli mémorisé sur l'appareil, nombre d'éléments une fois repliée", async ({ page }) => {
    await page.goto("?demo=1&role=admin#/clients");
    const section = page.locator("#section-articles");
    await section.getByRole("button", { name: "Replier : Articles" }).click();
    await expect(section.getByRole("heading", { name: /^Articles \(\d+\)$/ })).toBeVisible();
    await expect(section.getByRole("button", { name: "Déplier : Articles" })).toHaveAttribute("aria-expanded", "false");
    await page.reload();
    await expect(page.locator("#section-articles").getByRole("button", { name: "Déplier : Articles" })).toBeVisible();
    await page.locator("#section-articles").getByRole("button", { name: "Déplier : Articles" }).click();
    await expect(page.locator("#section-articles").getByRole("searchbox", { name: "Rechercher : Articles" })).toBeVisible();
  });

  test("recherche par section, par morceaux, sans toucher aux autres sections", async ({ page }) => {
    await page.goto("?demo=1&role=admin#/clients");
    const clients = page.locator("#section-clients");
    await page.locator("#section-articles").getByRole("button", { name: /^Ouvrir / }).first().waitFor();
    await clients.getByRole("button", { name: /^Ouvrir / }).first().waitFor();
    const avant = await page.locator("#section-articles").getByRole("button", { name: /^Ouvrir / }).count();
    await clients.getByRole("searchbox", { name: "Rechercher : Clients" }).fill("chantereine travaux");
    await expect(clients.getByRole("button", { name: /^Ouvrir / })).toHaveCount(1);
    await expect(clients.getByRole("button", { name: /^Ouvrir Travaux Publics Chantereine/ })).toBeVisible();
    expect(await page.locator("#section-articles").getByRole("button", { name: /^Ouvrir / }).count()).toBe(avant);
  });

  test("Entreprise : Équipe une ligne par personne, fiche + accès ; Documents ; Camions", async ({ page }) => {
    await page.goto("?demo=1&role=admin#/entreprise");
    const equipe = page.locator("#section-equipe");
    await expect(equipe.getByRole("button", { name: /^Ouvrir Marc Dubreuil/ })).toHaveCount(1);
    await equipe.getByRole("button", { name: /^Ouvrir Marc Dubreuil/ }).first().click();
    const fiche = page.getByRole("dialog", { name: "Marc Dubreuil" });
    await expect(fiche.getByRole("heading", { name: "Fiche chauffeur" })).toBeVisible();
    await expect(fiche.getByRole("heading", { name: "Accès" })).toBeVisible();
    await expect(fiche.getByRole("checkbox", { name: "Compte actif" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("#section-documents").getByRole("list", { name: "Documents de l'entreprise" })).toBeVisible();
    await expect(page.locator("#section-camions").getByRole("heading", { name: "Camions" })).toBeVisible();
    await expectNoAxeViolations(page);
  });

  test("Documents : même document dans Entreprise et sur la fiche du client", async ({ page }) => {
    await page.goto("?demo=1&role=admin#/entreprise/documents");
    await expect(page.locator("#section-documents").getByRole("button", { name: "Voir Attestation de louageur : Marc Dubreuil" })).toBeVisible();
    await page.goto("?demo=1&role=admin#/clients");
    await page.locator("#section-clients").getByRole("button", { name: /^Ouvrir Veolia/ }).first().click();
    await expect(page.getByRole("dialog").getByRole("button", { name: "Voir Attestation de louageur : Marc Dubreuil" })).toBeVisible();
  });

  test("téléphone : barre du bas Lettres, Clients, Entreprise, Réglages ; pas de « Plus » ni de sommaire", async ({ page, isMobile }) => {
    test.skip(!isMobile, "téléphone");
    await page.goto("?demo=1&role=admin#/clients");
    const barre = page.getByRole("navigation", { name: "Navigation rapide" });
    await expect(barre.getByRole("tab")).toHaveCount(4);
    for (const n of ["Lettres", "Clients", "Entreprise", "Réglages"]) await expect(barre.getByRole("tab", { name: n })).toBeVisible();
    await expect(barre.getByRole("tab", { name: "Plus" })).toHaveCount(0);
    await expect(barre.getByRole("tab", { name: "Clients" })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("navigation", { name: "Sommaire de la page" })).toHaveCount(0);
    await expect(page.locator("[data-section]")).toHaveCount(4);
    await expectNoAxeViolations(page);
  });
});

test.describe("captures", () => {
  test.skip(!DIR, "MB_DIR non défini");
  test("ordinateur : Lettres, Clients, Entreprise", async ({ page, isMobile }) => {
    test.skip(isMobile, "ordinateur");
    for (const [route, nom] of [["lv", "lettres"], ["clients", "clients"], ["entreprise", "entreprise"]] as const) {
      await page.goto(`?demo=1&role=admin#/${route}`);
      await page.getByRole("heading", { level: 1 }).first().waitFor();
      await page.waitForTimeout(1200);
      await page.screenshot({ path: `${DIR}/ordinateur-${nom}.png` });
    }
  });
  test("téléphone 393 : Clients, Entreprise, section repliée", async ({ page, isMobile }) => {
    test.skip(!isMobile, "téléphone");
    await page.setViewportSize({ width: 393, height: 852 });
    for (const [route, nom] of [["clients", "clients"], ["entreprise", "entreprise"]] as const) {
      await page.goto(`?demo=1&role=admin&theme=sombre#/${route}`);
      await page.getByRole("heading", { level: 1 }).first().waitFor();
      await page.waitForTimeout(1200);
      await page.screenshot({ path: `${DIR}/telephone-${nom}-393-sombre.png` });
    }
    await page.locator("#section-equipe").getByRole("button", { name: "Replier : Équipe" }).click();
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${DIR}/telephone-entreprise-equipe-repliee-393-sombre.png` });
  });
});
