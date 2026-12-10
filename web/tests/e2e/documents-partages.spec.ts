/**
 * Documents d'entreprise et de clients (migration 0052, accord de Manu du 10/12/2026), en démo
 * (données FICTIVES) : vue chauffeur (lecture, sections repliables, album feuilleté, hors
 * réseau), bureau (album : ajout de plusieurs fichiers, ordre), fiche client, attestation de
 * louageur liée à un chauffeur et un client.
 * Captures à la demande : DP_DIR=/chemin npx playwright test documents-partages --project=iphone --project=bureau
 */
import { expect, test, type Page } from "@playwright/test";
import { fileURLToPath } from "node:url";
import { expectNoAxeViolations } from "./helpers/axe";
import { changerClient, ouvrirBon } from "./helpers/bon";
import { validerCadrage } from "./helpers/scanner-documents";

const PHOTO = fileURLToPath(new URL("./fixtures/photo.png", import.meta.url));
const DIR = process.env.DP_DIR;

async function vueBureau(page: Page) {
  const t = page.getByRole("tablist", { name: "Changer de vue" }).first().getByRole("tab", { name: "Bureau" });
  if ((await t.getAttribute("aria-selected")) !== "true") await t.click();
}

test.describe("chauffeur : documents de l'entreprise et des clients", () => {
  test("sections repliables, lecture seule, album de licences feuilleté", async ({ page }) => {
    // Clients : dossier du client du bon en cours seulement (Manu 10/12/2026) => bon sur Veolia.
    await ouvrirBon(page, "?demo=1");
    await changerClient(page, "Veolia");
    await page.evaluate(() => (location.hash = "#/mes-documents"));
    const entreprise = page.getByRole("list", { name: "Documents de l'entreprise" });
    await expect(entreprise.getByRole("button", { name: /^Voir Licences de transport/ })).toBeVisible();
    await expect(entreprise.getByText("3 fichiers · valable jusqu'au 30/11/2028")).toBeVisible();
    await expect(entreprise.getByRole("button", { name: /^Voir Document unique \(DUER\)/ })).toBeVisible();
    await expect(page.getByRole("list", { name: "Documents de Veolia Eau Épinay" }).getByRole("button", { name: "Voir Attestation de louageur : Marc Dubreuil" })).toBeVisible();
    // Lecture seule : aucune action d'ajout ni de modification.
    await expect(page.getByRole("button", { name: /Ajouter un document (d'entreprise|client)/ })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^Modifier : Licences/ })).toHaveCount(0);
    // Repliable.
    const toggle = page.getByRole("button", { name: "Replier : Entreprise" });
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await toggle.click();
    await expect(entreprise).toBeHidden();
    await page.getByRole("button", { name: "Déplier : Entreprise" }).click();
    // Album : « 1 / 3 », page suivante.
    await entreprise.getByRole("button", { name: /^Voir Licences de transport/ }).click();
    const viewer = page.getByRole("dialog", { name: /^Licences de transport/ });
    await expect(viewer).toBeVisible();
    await expect(viewer.getByText(/1\s*\/\s*3/)).toBeVisible();
    await page.keyboard.press("ArrowRight");
    await expect(viewer.getByText(/2\s*\/\s*3/)).toBeVisible();
  });

  test("hors réseau : les documents restent consultables", async ({ page, context }) => {
    await page.goto("?demo=1#/mes-documents");
    const entreprise = page.getByRole("list", { name: "Documents de l'entreprise" });
    await expect(entreprise.getByRole("button", { name: /^Voir Licences de transport/ })).toBeVisible();
    await page.waitForTimeout(1500); // fichiers mis en cache
    // Code des deux écrans chargé en ligne (en production, le service worker le garde hors ligne).
    await page.evaluate(() => (location.hash = "#/reglages"));
    await page.getByRole("heading", { level: 1, name: "Réglages" }).waitFor();
    await page.evaluate(() => (location.hash = "#/mes-documents"));
    await expect(entreprise).toBeVisible();
    await context.setOffline(true);
    await page.evaluate(() => (location.hash = "#/reglages"));
    await page.getByRole("heading", { level: 1, name: "Réglages" }).waitFor();
    await page.evaluate(() => (location.hash = "#/mes-documents"));
    await expect(entreprise.getByRole("button", { name: /^Voir Licences de transport/ })).toBeVisible();
    await entreprise.getByRole("button", { name: /^Voir Licences de transport/ }).click();
    await expect(page.getByRole("dialog", { name: /^Licences de transport/ }).locator("img").first()).toBeVisible();
    await context.setOffline(false);
  });

  for (const theme of ["clair", "sombre"] as const)
    test(`axe documents chauffeur (${theme})`, async ({ page }) => {
      await page.goto(`?demo=1&theme=${theme}#/mes-documents`);
      await expect(page.getByRole("list", { name: "Documents de l'entreprise" })).toBeVisible();
      await expectNoAxeViolations(page);
    });
});

test.describe("bureau : ajout, ordre, fiche client", () => {
  test("nouveau document d'entreprise : plusieurs fichiers, ordre modifié, enregistré", async ({ page }) => {
    await page.goto("?demo=1&role=admin#/dashboard");
    await vueBureau(page);
    await page.evaluate(() => (location.hash = "#/mes-documents"));
    await page.getByRole("button", { name: "Ajouter un document d'entreprise" }).click();
    const fiche = page.getByRole("dialog", { name: "Nouveau document d'entreprise" });
    await fiche.getByLabel("Type de document").selectOption({ label: "Autre document" });
    await fiche.getByLabel("Nom du document").fill("Attestation d'assurance (essai)");
    // Scanner (parcours normal depuis le 10/12/2026) : chaque image est cadrée puis validée.
    await fiche.getByTestId("partage-input").setInputFiles([PHOTO, PHOTO]);
    await validerCadrage(page);
    await validerCadrage(page);
    await expect(fiche.getByRole("list", { name: "Ordre des fichiers" }).getByRole("listitem")).toHaveCount(2);
    await expect(fiche.getByRole("button", { name: "Monter le fichier 1" })).toBeDisabled();
    await fiche.getByRole("button", { name: "Descendre le fichier 1" }).click();
    await fiche.getByRole("button", { name: "Enregistrer" }).click();
    await expect(fiche).toBeHidden();
    await expect(page.getByRole("list", { name: "Documents de l'entreprise" }).getByRole("button", { name: /^Voir Attestation d'assurance \(essai\)/ })).toBeVisible();
    await expect(page.getByText("2 fichiers").first()).toBeVisible();
  });

  test("attestation de louageur : chauffeur obligatoire, visible sur la fiche du client", async ({ page }) => {
    await page.goto("?demo=1&role=admin#/clients");
    await page.locator("#section-clients").getByRole("button", { name: /^Ouvrir Veolia/ }).first().click();
    const dossier = page.getByRole("list", { name: "Documents de Veolia Eau Épinay" });
    await expect(dossier.getByRole("button", { name: "Voir Attestation de louageur : Marc Dubreuil" })).toBeVisible();
    await expect(dossier.getByRole("button", { name: /^Voir Charte/ })).toBeVisible();
    await page.getByRole("button", { name: "Ajouter un document" }).last().click();
    const fiche = page.getByRole("dialog", { name: "Nouveau document client" });
    await fiche.getByLabel("Type de document").selectOption({ label: "Attestation de louageur" });
    await fiche.getByTestId("partage-input").setInputFiles(PHOTO);
    await validerCadrage(page);
    await fiche.getByRole("button", { name: "Enregistrer" }).click();
    await expect(page.getByText("Choisissez le chauffeur.").first()).toBeVisible();
    await fiche.getByLabel("Chauffeur").selectOption({ label: "Fatou Diallo" });
    await fiche.getByRole("button", { name: "Enregistrer" }).click();
    await expect(fiche).toBeHidden();
    await expect(dossier.getByRole("button", { name: "Voir Attestation de louageur : Fatou Diallo" })).toBeVisible();
  });
});

test.describe("captures", () => {
  test.skip(!DIR, "DP_DIR non défini");
  test("chauffeur 393 sombre", async ({ page, isMobile }) => {
    test.skip(!isMobile, "téléphone");
    await page.setViewportSize({ width: 393, height: 852 });
    await page.goto("?demo=1&theme=sombre#/mes-documents");
    const titre = page.getByRole("heading", { name: /^Entreprise/ });
    await expect(page.getByRole("list", { name: "Documents de l'entreprise" })).toBeVisible();
    await titre.scrollIntoViewIfNeeded();
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${DIR}/chauffeur-documents-393-sombre.png` });
    await page.getByRole("list", { name: "Documents de l'entreprise" }).getByRole("button", { name: /^Voir Licences de transport/ }).click();
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${DIR}/chauffeur-album-licences-393-sombre.png` });
  });
  test("bureau ordinateur", async ({ page, isMobile }) => {
    test.skip(isMobile, "ordinateur");
    await page.goto("?demo=1&role=admin#/dashboard");
    await vueBureau(page);
    await page.evaluate(() => (location.hash = "#/mes-documents"));
    const titre = page.getByRole("heading", { name: /^Entreprise/ });
    await titre.scrollIntoViewIfNeeded();
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${DIR}/bureau-documents-ordinateur.png` });
    await page.getByRole("button", { name: /^Modifier : Licences de transport/ }).first().click({ force: true });
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${DIR}/bureau-editeur-album-ordinateur.png` });
    await page.keyboard.press("Escape");
    await page.evaluate(() => (location.hash = "#/clients"));
    await page.getByRole("button", { name: /^Ouvrir Veolia/ }).first().click();
    await page.getByRole("heading", { name: "Documents du client" }).scrollIntoViewIfNeeded();
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${DIR}/bureau-fiche-client-ordinateur.png` });
  });
});
