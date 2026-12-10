/**
 * Menu du bureau (Manu 09/12/2026, réclamé le 10/12) : Lettres · Clients · Entreprise · Réglages ;
 * pages à sections en cartes (proposition A, 10/12/2026 après-midi : plus de sommaire, en-tête qui
 * replie, un bouton d'ajout par section, titres de page retirés, barre du haut à la charte) ;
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

  test("ordinateur : barre du haut à la charte (inactif = icône seule, ouvert = icône + libellé), plus de sommaire", async ({ page, isMobile }) => {
    test.skip(isMobile, "ordinateur");
    await page.goto("?demo=1&role=admin#/clients");
    const menus = page.getByRole("navigation", { name: "Menus bureau" });
    await expect(menus.getByRole("link")).toHaveText(["Lettres", "Clients", "Entreprise", "Réglages"]);
    const actif = menus.getByRole("link", { name: "Clients" });
    await expect(actif).toHaveAttribute("aria-current", "page");
    await expect(actif.getByText("Clients")).toBeVisible();
    for (const n of ["Lettres", "Entreprise", "Réglages"]) {
      const l = menus.getByRole("link", { name: n });
      await expect(l).toHaveAttribute("title", n); // nom au survol
      await expect(l.getByText(n)).toHaveClass(/sr-only/); // pas de libellé visible
      const b = (await l.boundingBox())!;
      expect(b.width).toBeGreaterThanOrEqual(48);
      expect(b.height).toBeGreaterThanOrEqual(48);
    }
    const bascule = page.getByRole("tablist", { name: "Changer de vue" });
    expect((await bascule.boundingBox())!.x).toBeGreaterThan((await menus.boundingBox())!.x + (await menus.boundingBox())!.width);
    await expect(page.getByRole("navigation", { name: "Sommaire de la page" })).toHaveCount(0);
    await expect(page.locator('aside[aria-label="Sections de la page"]')).toHaveCount(0);
    // Page centrée, 1 100 px au plus, toutes les cartes de même largeur.
    const largeurs = await page.locator("[data-section]").evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().width)));
    expect(new Set(largeurs).size).toBe(1);
    expect(largeurs[0]).toBeLessThanOrEqual(1100);
    await expect(page.getByRole("link", { name: "Tableau de bord" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Planning" })).toHaveCount(0);
    await expectNoAxeViolations(page);
  });

  test("ordinateur, vue chauffeur : même charte dans la barre du haut", async ({ page, isMobile }) => {
    test.skip(isMobile, "ordinateur");
    await page.goto("?demo=1&role=chauffeur#/mes-documents");
    const menus = page.getByRole("navigation", { name: "Menus chauffeur" });
    const actif = menus.getByRole("link", { name: "Documents" });
    await expect(actif).toHaveAttribute("aria-current", "page");
    await expect(actif.getByText("Documents")).toBeVisible();
    await expect(menus.getByRole("link", { name: "Bon" }).getByText("Bon")).toHaveClass(/sr-only/);
  });

  test("adresse à ancre : ouvre la bonne section (même repliée), retour arrière", async ({ page }) => {
    await page.goto("?demo=1&role=admin#/clients");
    await page.locator("#section-clients").getByRole("button", { name: /^Ouvrir / }).first().waitFor();
    // Prestations repliée, puis lien direct : elle se déplie et vient à l'écran.
    await page.locator("#section-prestations").getByRole("button", { name: /^Prestations/, expanded: true }).click();
    await page.goto("?demo=1&role=admin#/clients/prestations");
    await expect(page.locator("#section-prestations").getByRole("button", { name: /^Prestations/ })).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator("#section-prestations")).toBeInViewport();
    await page.goto("?demo=1&role=admin#/entreprise/camions");
    await expect(page.locator("#section-camions")).toBeInViewport();
    await page.goBack();
    await expect.poll(() => hash(page)).toBe("#/clients/prestations");
    await expect(page.locator("#section-prestations")).toBeInViewport();
  });

  test("carte : tout l'en-tête replie, nombre en pastille, bouton d'ajout visible repliée, repli mémorisé", async ({ page }) => {
    await page.goto("?demo=1&role=admin#/clients");
    const section = page.locator("#section-articles");
    const entete = section.getByRole("button", { name: /^Articles \d+$/ });
    await expect(entete).toHaveAttribute("aria-expanded", "true");
    await expect(section.getByRole("searchbox", { name: "Rechercher : Articles" })).toBeVisible();
    await section.getByRole("heading", { name: /^Articles/ }).getByText("Articles").click(); // le titre replie aussi
    await expect(entete).toHaveAttribute("aria-expanded", "false");
    await expect(section.getByRole("searchbox", { name: "Rechercher : Articles" })).toBeHidden();
    await expect(section.getByRole("button", { name: "Ajouter un article" })).toBeVisible();
    await expect(page.getByText(/^(Replier|Déplier)$/)).toHaveCount(0);
    await page.reload();
    await expect(page.locator("#section-articles").getByRole("button", { name: /^Articles \d+$/ })).toHaveAttribute("aria-expanded", "false");
    // Toucher le bouton d'ajout ne replie ni ne déplie la section ; après l'ajout, elle s'ouvre.
    await page.locator("#section-articles").getByRole("button", { name: "Ajouter un article" }).click();
    await page.getByLabel("Nom du nouvel article").fill("Article essai");
    await page.getByRole("dialog").getByRole("button", { name: "Ajouter", exact: true }).click();
    await expect(page.getByRole("dialog", { name: /Article essai/ })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("#section-articles").getByRole("button", { name: /^Articles \d+$/ })).toHaveAttribute("aria-expanded", "true");
  });

  test("un seul bouton d'ajout par section, un seul tour de phrase, jamais « Nouveau » ni « + »", async ({ page }) => {
    const attendus: Record<string, string[]> = {
      "#/clients": ["Ajouter un client", "Ajouter un article", "Ajouter une prestation", "Ajouter un site", "Ajouter un projet"],
      "#/entreprise": ["Ajouter une personne", "Ajouter un document", "Ajouter un camion"],
    };
    for (const [adresse, libelles] of Object.entries(attendus)) {
      await page.goto(`?demo=1&role=admin${adresse}`);
      await page.locator("[data-section]").first().waitFor();
      const boutons = page.locator("main").getByRole("button", { name: /^(Ajouter|Nouveau|Nouvelle|Nouvel)\b/ });
      await expect(boutons).toHaveText(libelles);
      for (const t of await boutons.allTextContents()) expect(t).not.toMatch(/\+/);
      await expect(page.locator("main").getByRole("button", { name: /^Nouve/ })).toHaveCount(0);
      for (const sec of await page.locator("[data-section]").all()) {
        const enTete = sec.locator(":scope > div").first();
        expect(await enTete.getByRole("button", { name: /^Ajouter/ }).count()).toBe(1);
      }
    }
  });

  test("téléphone : bouton d'ajout sous le titre ; ordinateur : à droite", async ({ page, isMobile }) => {
    await page.goto("?demo=1&role=admin#/entreprise");
    const sec = page.locator("#section-camions");
    await sec.getByRole("button", { name: /^Ouvrir / }).first().waitFor();
    await page.locator("#section-equipe").getByRole("button", { name: /^Ouvrir / }).first().waitFor();
    // Mesure en une fois (les listes du dessus ne bougent plus la carte entre deux mesures).
    const [titre, bouton] = await sec.evaluate((el) =>
      [el.querySelector("h2")!, [...el.querySelectorAll("button")].find((b) => b.textContent === "Ajouter un camion")!].map((n) => {
        const r = n.getBoundingClientRect();
        return { x: r.x, y: r.y, width: r.width, height: r.height };
      }),
    );
    if (isMobile) expect(bouton.y).toBeGreaterThan(titre.y + titre.height - 2);
    else {
      expect(bouton.x).toBeGreaterThan(titre.x + 100);
      expect(Math.abs(bouton.y + bouton.height / 2 - (titre.y + titre.height / 2))).toBeLessThan(12);
    }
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

  test("Entreprise : Équipe une ligne par personne, fiche + accès, colonne Accès remplie ; Documents ; Camions", async ({ page, isMobile }) => {
    await page.goto("?demo=1&role=admin#/entreprise");
    const equipe = page.locator("#section-equipe");
    await expect(equipe.getByRole("button", { name: /^Ouvrir Marc Dubreuil/ })).toHaveCount(1);
    if (!isMobile) {
      const ligne = equipe.getByRole("row").filter({ hasText: "Marc Dubreuil" });
      await expect(ligne.getByRole("cell").nth(2)).toContainText("Chauffeur");
    }
    await equipe.getByRole("button", { name: /^Ouvrir Marc Dubreuil/ }).first().click();
    const fiche = page.getByRole("dialog", { name: "Marc Dubreuil" });
    await expect(fiche.getByRole("heading", { name: "Fiche chauffeur" })).toBeVisible();
    await expect(fiche.getByRole("heading", { name: "Accès" })).toBeVisible();
    await expect(fiche.getByRole("checkbox", { name: "Compte actif" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("#section-documents").getByRole("list", { name: "Documents de l'entreprise" })).toBeVisible();
    await expect(page.locator("#section-camions").getByRole("heading", { name: /^Camions/ })).toBeVisible();
    await expectNoAxeViolations(page);
  });

  test("Documents : sous-sections Entreprise puis un dossier par client ; même document que la fiche du client", async ({ page }) => {
    await page.goto("?demo=1&role=admin#/entreprise/documents");
    const docs = page.locator("#section-documents");
    await expect(docs.getByRole("heading", { level: 3 })).toHaveText([/^Entreprise\s*\d+$/, /^Travaux Publics Chantereine\s*\d+$/, /^Veolia Eau Épinay\s*\d+$/]);
    await docs.getByRole("button", { name: /^Veolia Eau Épinay \d+$/ }).click();
    await expect(docs.getByRole("button", { name: "Voir Attestation de louageur : Marc Dubreuil" })).toBeVisible();
    await page.goto("?demo=1&role=admin#/clients");
    await page.locator("#section-clients").getByRole("button", { name: /^Ouvrir Veolia/ }).first().click();
    await expect(page.getByRole("dialog").getByRole("button", { name: "Voir Attestation de louageur : Marc Dubreuil" })).toBeVisible();
  });

  test("Documents : un seul « Ajouter un document », la fiche demande entreprise ou client", async ({ page }) => {
    await page.goto("?demo=1&role=admin#/entreprise/documents");
    await page.locator("#section-documents").getByRole("button", { name: "Ajouter un document" }).click();
    const fiche = page.getByRole("dialog", { name: "Ajouter un document" });
    await expect(fiche.getByLabel("Document", { exact: true })).toHaveValue("entreprise");
    await expect(fiche.getByLabel("Client")).toHaveCount(0);
    await fiche.getByLabel("Document", { exact: true }).selectOption({ label: "D'un client" });
    await expect(fiche.getByLabel("Client")).toBeVisible();
    await expect(fiche.getByLabel("Type de document")).toContainText("Charte");
  });

  test("Ajouter une personne : une fiche, e-mail déjà pris refusé, compte + fiche chauffeur créés", async ({ page }) => {
    await page.goto("?demo=1&role=admin#/entreprise/equipe");
    const equipe = page.locator("#section-equipe");
    await expect(equipe.getByRole("button", { name: /^Ajouter/ })).toHaveText(["Ajouter une personne"]);
    await equipe.getByRole("button", { name: "Ajouter une personne" }).click();
    const fiche = page.getByRole("dialog", { name: "Ajouter une personne" });
    await fiche.getByLabel("Nom", { exact: true }).fill("DUBREUIL");
    await fiche.getByLabel("Prénom").fill("Marc");
    await fiche.getByLabel("E-mail").fill("Demo.Chauffeur@kerlam.fr");
    await fiche.getByRole("button", { name: "Ajouter la personne" }).click();
    await expect(fiche.getByRole("alert")).toHaveText("Cet e-mail a déjà un compte : ouvrez la personne dans la liste.");
    await fiche.getByLabel("Nom", { exact: true }).fill("ESSAI");
    await fiche.getByLabel("Prénom").fill("Paul");
    await fiche.getByLabel("Mobile").fill("06 01 02 03 04");
    await fiche.getByLabel("E-mail").fill("paul.essai@kerlam.fr");
    await fiche.getByRole("checkbox", { name: "Bureau" }).check();
    await expectNoAxeViolations(page);
    await fiche.getByRole("button", { name: "Ajouter la personne" }).click();
    await expect(fiche).toBeHidden();
    const nouvelle = page.getByRole("dialog", { name: "ESSAI Paul" });
    await expect(nouvelle.getByRole("heading", { name: "Fiche chauffeur" })).toBeVisible();
    await expect(nouvelle.getByRole("heading", { name: "Accès" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(equipe.getByRole("button", { name: /^Ouvrir ESSAI Paul/ })).toHaveCount(1);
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
  test("ordinateur clair : Entreprise et Clients", async ({ page, isMobile }) => {
    test.skip(isMobile, "ordinateur");
    await page.setViewportSize({ width: 1200, height: 1160 });
    for (const route of ["entreprise", "clients"] as const) {
      await page.goto(`?demo=1&role=admin&theme=clair#/${route}`);
      await page.locator("[data-section]").first().waitFor();
      await page.waitForTimeout(1200);
      await page.screenshot({ path: `${DIR}/en-ligne-ordinateur-${route}-clair.png` });
    }
    await page.goto("?demo=1&role=admin&theme=clair#/entreprise");
    await page.locator("#section-equipe").getByRole("button", { name: "Ajouter une personne" }).click();
    await page.getByRole("dialog", { name: "Ajouter une personne" }).waitFor();
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${DIR}/en-ligne-ajouter-personne-ordinateur.png` });
  });
  test("téléphone 393 sombre : Entreprise", async ({ page, isMobile }) => {
    test.skip(!isMobile, "téléphone");
    await page.setViewportSize({ width: 393, height: 852 });
    await page.goto("?demo=1&role=admin&theme=sombre#/entreprise");
    await page.locator("[data-section]").first().waitFor();
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${DIR}/en-ligne-telephone-entreprise-393-sombre.png` });
  });
});
