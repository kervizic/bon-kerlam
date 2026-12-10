/**
 * Onglet Documents du chauffeur (Manu 10/12/2026), en démo (données FICTIVES) :
 * - « si un client est en cours on n'affiche que le client si pas de client on n'affiche rien
 *   des clients ! » : partie Clients = seul dossier du client du bon ouvert par l'onglet Bon ;
 * - « Passe la section partage a la fin et repliee stp. » ;
 * - « Permet de sélectionner tous les docs en partage pas que les chauffeurs. » ;
 * - « Pourquoi les PDF sont pas de miniature ? » : vignette = 1re page.
 * Captures à la demande : DB_DIR=/chemin npx playwright test documents-bon-courant --project=iphone
 */
import { expect, test, type Page } from "@playwright/test";
import { expectNoAxeViolations } from "./helpers/axe";
import { changerClient, deplierFiche, ouvrirBon } from "./helpers/bon";

const DIR = process.env.DB_DIR;
const CHANTEREINE = "Documents de Travaux Publics Chantereine";
const VEOLIA = "Documents de Veolia Eau Épinay";

async function documents(page: Page) {
  await page.evaluate(() => (location.hash = "#/mes-documents"));
  await expect(page.getByRole("list", { name: "Documents de l'entreprise" })).toBeVisible();
}
const titreClients = (page: Page) => page.getByRole("heading", { name: /^Clients \(\d+\)$/ });

test.describe("Clients = dossier du client du bon en cours", () => {
  test("client A, puis B, puis bon sans client", async ({ page }) => {
    await ouvrirBon(page);
    await documents(page);
    await expect(page.getByRole("list", { name: CHANTEREINE })).toBeVisible();
    await expect(page.getByRole("list", { name: VEOLIA })).toHaveCount(0);
    await expect(titreClients(page)).toHaveText("Clients (1)");
    await expect(page.getByText(/voir tous/i)).toHaveCount(0);

    await page.evaluate(() => (location.hash = "#/today"));
    await changerClient(page, "Veolia");
    await documents(page);
    await expect(page.getByRole("list", { name: VEOLIA })).toBeVisible();
    await expect(page.getByRole("list", { name: CHANTEREINE })).toHaveCount(0);
    await expect(titreClients(page)).toHaveText("Clients (3)");
    // Sa propre attestation (règle 0053 : jamais celle d'un autre chauffeur).
    await expect(page.getByRole("list", { name: VEOLIA }).getByRole("button", { name: "Voir Attestation de louageur : Marc Dubreuil" })).toBeVisible();

    await page.evaluate(() => (location.hash = "#/today"));
    await page.getByRole("heading", { name: "Informations" }).waitFor();
    await deplierFiche(page);
    await page.locator("div:has(> #f_client_search)").getByRole("button", { name: "Effacer" }).click();
    await expect(page.locator("#f_client_search")).toHaveValue("");
    await documents(page);
    await expect(page.getByRole("heading", { name: /^Clients/ })).toHaveCount(0);
    await expect(page.getByText("Aucun document client.")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: /^Entreprise \(\d+\)$/ })).toBeVisible();
  });

  test("onglet Bon jamais ouvert : pas de partie Clients", async ({ page }) => {
    await page.goto("?demo=1&role=chauffeur#/mes-documents");
    await expect(page.getByRole("list", { name: "Documents de l'entreprise" })).toBeVisible();
    await page.waitForTimeout(800);
    await expect(page.getByRole("heading", { name: /^Clients/ })).toHaveCount(0);
  });

  test("hors réseau : même règle, depuis la mémoire de l'appareil", async ({ page, context }) => {
    await ouvrirBon(page);
    await changerClient(page, "Veolia");
    await documents(page);
    await page.waitForTimeout(1500); // fichiers mis en cache
    await page.evaluate(() => (location.hash = "#/reglages"));
    await page.getByRole("heading", { level: 1, name: "Réglages" }).waitFor();
    await context.setOffline(true);
    await documents(page);
    await expect(page.getByRole("list", { name: VEOLIA })).toBeVisible();
    await expect(page.getByRole("list", { name: CHANTEREINE })).toHaveCount(0);
    await context.setOffline(false);
  });

  test("bureau : tous les dossiers, inchangé", async ({ page }) => {
    await page.goto("?demo=1&role=admin#/entreprise/documents");
    const section = page.locator("#section-documents");
    // Dossiers clients en sous-sections repliées (proposition A) : on les déplie.
    await section.getByRole("button", { name: /^Veolia Eau Épinay \d+$/ }).click();
    await section.getByRole("button", { name: /^Travaux Publics Chantereine \d+$/ }).click();
    await expect(section.getByRole("list", { name: VEOLIA })).toBeVisible();
    await expect(section.getByRole("list", { name: CHANTEREINE })).toBeVisible();
  });
});

test.describe("compte bureau + chauffeur, vue chauffeur : seulement SA propre attestation (Manu 10/12/2026)", () => {
  test("écran et sélection du partage : celle de Marc Dubreuil, jamais celle de Hugo Lefèvre ; vue bureau : les deux", async ({ page }) => {
    // ?demo=1 : compte de démo avec les rôles bureau ET chauffeur (la base lui renvoie tout).
    await ouvrirBon(page, "?demo=1");
    await changerClient(page, "Veolia");
    await documents(page);
    const veolia = page.getByRole("list", { name: VEOLIA });
    await expect(veolia.getByRole("button", { name: "Voir Attestation de louageur : Marc Dubreuil" })).toBeVisible();
    await expect(page.getByRole("button", { name: /Attestation de louageur : Hugo/ })).toHaveCount(0);
    await expect(titreClients(page)).toHaveText("Clients (3)");
    await page.getByRole("button", { name: "Partager mes documents" }).click();
    const dlg = page.getByRole("dialog", { name: "Partager les documents" });
    await expect(dlg.getByRole("checkbox", { name: "Attestation de louageur : Marc Dubreuil" })).toBeVisible();
    await expect(dlg.getByRole("checkbox", { name: /Hugo/ })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await page.goto("?demo=1&role=admin#/entreprise/documents");
    const section = page.locator("#section-documents");
    await section.getByRole("button", { name: /^Veolia Eau Épinay \d+$/ }).click();
    await expect(section.getByRole("button", { name: "Voir Attestation de louageur : Hugo Lefèvre" })).toBeVisible();
    await expect(section.getByRole("button", { name: "Voir Attestation de louageur : Marc Dubreuil" })).toBeVisible();
  });
});

test.describe("section Partages", () => {
  test("tout en bas, repliée par défaut, nombre affiché, dépliage mémorisé", async ({ page }) => {
    await ouvrirBon(page);
    await documents(page);
    await page.getByRole("button", { name: "Partager mes documents" }).click();
    await page.getByRole("dialog", { name: "Partager les documents" }).getByRole("button", { name: /Créer le lien/ }).click();
    await page.getByRole("dialog", { name: "Partager les documents" }).getByRole("img", { name: "QR code du lien de partage" }).waitFor();
    await page.keyboard.press("Escape");
    const section = page.locator("#section-partages");
    await expect(section.getByRole("heading", { name: "Partages (1)" })).toBeVisible();
    await expect(section.getByRole("button", { name: "Déplier : Partages" })).toHaveAttribute("aria-expanded", "false");
    await expect(page.getByRole("list", { name: "Journal des partages" })).toBeHidden();
    // Après les documents personnels, Entreprise et Clients.
    const ordre = await page.locator("main").evaluate((m) => {
      const pos = (sel: string) => [...m.querySelectorAll("*")].indexOf(m.querySelector(sel)!);
      return ['ul[aria-label="Documents"]', 'ul[aria-label="Documents de l\'entreprise"]', 'ul[aria-label="Documents de Travaux Publics Chantereine"]', "#section-partages"].map(pos);
    });
    expect(ordre.every((p) => p >= 0)).toBe(true);
    expect([...ordre].sort((a, b) => a - b)).toEqual(ordre);
    await section.getByRole("button", { name: "Déplier : Partages" }).click();
    await expect(page.getByRole("list", { name: "Journal des partages" })).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem("bon_sections_repliees"))).toContain("documents/partages:depliee");
    await expectNoAxeViolations(page);
  });
});

test.describe("partage de tous les documents affichés", () => {
  test("entreprise et dossier du client du bon, à cocher ; rien d'un autre client", async ({ page }) => {
    await ouvrirBon(page);
    await changerClient(page, "Veolia");
    await documents(page);
    await page.getByRole("button", { name: "Partager mes documents" }).click();
    const dlg = page.getByRole("dialog", { name: "Partager les documents" });
    const entreprise = dlg.getByRole("list", { name: "À partager : Entreprise" });
    const veolia = dlg.getByRole("list", { name: "À partager : Veolia Eau Épinay" });
    await expect(entreprise.getByRole("checkbox", { name: /^Licences de transport/ })).not.toBeChecked();
    await expect(veolia.getByRole("checkbox", { name: "Attestation de louageur : Marc Dubreuil" })).toBeVisible();
    await expect(dlg.getByRole("list", { name: /Chantereine/ })).toHaveCount(0);
    await entreprise.getByRole("checkbox", { name: /^Licences de transport/ }).check();
    await veolia.getByRole("checkbox", { name: "Attestation de louageur : Marc Dubreuil" }).check();
    await expectNoAxeViolations(page);
    await dlg.getByRole("button", { name: /Créer le lien/ }).click();
    await expect(dlg.getByRole("img", { name: "QR code du lien de partage" })).toBeVisible();
  });

  test("page publique : document d'entreprise en album feuilletable", async ({ page }) => {
    await page.goto("partage.html?demo=1#jeton-demo");
    const liste = page.getByRole("list", { name: "Documents partagés" });
    await liste.getByRole("button", { name: /Licences de transport/ }).click();
    const viewer = page.getByRole("dialog", { name: /^Licences de transport/ });
    await expect(viewer.getByText(/1\s*\/\s*3/).first()).toBeVisible();
    await page.keyboard.press("ArrowRight");
    await expect(viewer.getByText(/2\s*\/\s*3/).first()).toBeVisible();
  });
});

test.describe("vignettes des PDF = 1re page", () => {
  test("chauffeur et bureau : image au lieu du pictogramme", async ({ page }) => {
    await page.goto("?demo=1&role=chauffeur#/mes-documents");
    const duer = page.getByRole("list", { name: "Documents de l'entreprise" }).locator("[data-partage-id]").filter({ hasText: "Document unique" });
    await expect(duer.locator("img")).toHaveCount(1);
    await page.goto("?demo=1&role=admin#/entreprise/documents");
    const duerB = page.locator("#section-documents").locator("[data-partage-id]").filter({ hasText: "Document unique" });
    await expect(duerB.locator("img")).toHaveCount(1);
  });
});

test.describe("captures", () => {
  test.skip(!DIR, "DB_DIR non défini");
  test("téléphone 393", async ({ page, isMobile }) => {
    test.skip(!isMobile, "téléphone");
    await page.setViewportSize({ width: 393, height: 852 });
    await ouvrirBon(page);
    await changerClient(page, "Veolia");
    await documents(page);
    await page.waitForTimeout(1200);
    await page.getByRole("heading", { name: /^Entreprise/ }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${DIR}/documents-chauffeur-393.png` });
  });
});
