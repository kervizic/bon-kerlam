import { etatsLettres } from "./helpers/screens";
import { expect, test, type Page } from "@playwright/test";
import { fileURLToPath } from "node:url";
import { expectNoAxeViolations } from "./helpers/axe";

const PHOTO = fileURLToPath(new URL("./fixtures/photo.png", import.meta.url));

async function openLetter(page: Page, numero = "KER-03042") {
  await page.goto("?demo=1#/mes-lv");
  await page.getByRole("listitem").filter({ hasText: numero }).getByRole("button", { name: new RegExp(`^${numero}`) }).click();
  await expect(page.getByText(numero)).toBeVisible();
}

async function takePhoto(page: Page, type: "Avant" | "Après") {
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("dialog", { name: "Photo" }).getByRole("button", { name: `Prendre une photo : ${type}` }).click();
  await (await chooser).setFiles(PHOTO);
}

test.describe("photos par ligne (mode démo)", () => {
  // Position autorisée : pas de fiche d'aide qui recouvre les vignettes.
  test.beforeEach(async ({ context }) => {
    await context.grantPermissions(["geolocation"]);
    await context.setGeolocation({ latitude: 48.8566, longitude: 2.3522 });
  });
  test("Avant / Après : filigrane, vignette, visionneuse, suppression", async ({ page }) => {
    await openLetter(page);
    const btn = page.getByRole("button", { name: /^Photos de la ligne 1/ }).first();
    await btn.click();
    await takePhoto(page, "Avant");
    const thumb = page.getByRole("button", { name: /^Photo avant/ }).first();
    await expect(thumb).toBeVisible();
    await expect(btn).toHaveAccessibleName(/\(1\)$/);
    await thumb.click();
    // Visionneuse unique (08/12/2026) : titre « Avant… », original en mémoire, fichier unique.
    const viewer = page.getByRole("dialog", { name: /^Avant/ });
    await expect(viewer.locator("img")).toBeVisible();
    await expect(page.getByTestId("viewer-position")).toHaveCount(0);
    await viewer.getByRole("button", { name: "Supprimer la photo" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Supprimer" }).click();
    await expect(page.getByRole("button", { name: /^Photo avant/ })).toHaveCount(0);
  });

  test("4 photos max par type : le type plein est désactivé (4/4)", async ({ page }) => {
    await openLetter(page);
    const btn = page.getByRole("button", { name: /^Photos de la ligne 1/ }).first();
    for (let i = 0; i < 4; i++) {
      await btn.click();
      await takePhoto(page, "Après");
      await expect(page.getByRole("button", { name: /^Photo après/ })).toHaveCount(i + 1);
    }
    await btn.click();
    await expect(page.getByRole("dialog", { name: "Photo" }).getByRole("button", { name: "Prendre une photo : Après (4/4)" })).toBeDisabled();
  });

  test("lettre signée : ajout possible, suppression interdite", async ({ page }) => {
    await page.goto("?demo=1#/mes-lv");
    await etatsLettres(page, ["Signées"]);
    await page.getByRole("list", { name: "Lettres signées" }).getByRole("listitem").first().getByRole("button").first().click();
    await expect(page.getByText("Lettre signée : elle n'est plus modifiable.")).toBeVisible();
    const btn = page.getByRole("button", { name: /^Photos de la ligne 1/ }).first();
    await btn.click();
    await takePhoto(page, "Après");
    await page.getByRole("button", { name: /^Photo après/ }).first().click();
    await expect(page.getByRole("dialog", { name: /^Après/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Supprimer la photo/ })).toHaveCount(0);
  });

  for (const theme of ["clair", "sombre"] as const) {
    test(`axe photos (${theme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme === "sombre" ? "dark" : "light" });
      await openLetter(page);
      await page.getByRole("button", { name: /^Photos de la ligne 1/ }).first().click();
      await expect(page.getByRole("dialog", { name: "Photo" })).toBeVisible();
      await page.waitForTimeout(400);
      await expectNoAxeViolations(page);
    });
  }
});

test.describe("filigrane : origine de la photo (règle Manu 05/12/2026)", () => {
  test("prise avec position autorisée : date/heure + coordonnées du navigateur", async ({ page, context }) => {
    await context.grantPermissions(["geolocation"]);
    await context.setGeolocation({ latitude: 48.8234, longitude: 2.3908, accuracy: 12 });
    await openLetter(page);
    await page.getByRole("button", { name: /^Photos de la ligne 1/ }).first().click();
    await takePhoto(page, "Avant");
    await expect(page.getByRole("button", { name: /^Photo avant · \d{2}\/\d{2}\/\d{4} \d{2}:\d{2} · 48\.82340, 2\.39080 \(±12 m\)/ }).first()).toBeVisible();
    await expect(page.getByRole("dialog", { name: "Position non autorisée" })).toHaveCount(0);
  });

  test("prise sans autorisation : panneau AVANT l'appareil (appareil utilisé seul), heure seule, aucune ligne GPS", async ({ page, isMobile }) => {
    await openLetter(page);
    await page.getByRole("button", { name: /^Photos de la ligne 1/ }).first().click();
    await page.getByRole("dialog", { name: "Photo" }).getByRole("button", { name: "Prendre une photo : Avant" }).click();
    const help = page.getByRole("dialog", { name: "Position non autorisée" });
    await expect(help).toBeVisible();
    await expect(help).toContainText(isMobile ? "Android (Chrome)" : "Ordinateur");
    await expect(help).not.toContainText(isMobile ? "Ordinateur" : "Android");
    await expect(help).not.toContainText("iPhone");
    await expectNoAxeViolations(page);
    const chooser = page.waitForEvent("filechooser");
    await help.getByRole("button", { name: "Prendre la photo sans lieu" }).click();
    await (await chooser).setFiles(PHOTO);
    const thumb = page.getByRole("button", { name: /^Photo avant · \d{2}\/\d{2}\/\d{4} \d{2}:\d{2}/ }).first();
    await expect(thumb).toBeVisible();
    await expect(thumb).not.toHaveAccessibleName(/GPS|°|, \d/);
  });

  test("import : aucune donnée du navigateur (ni heure ni position), aucune demande de position", async ({ page, context }) => {
    await context.grantPermissions(["geolocation"]);
    await context.setGeolocation({ latitude: 48.8234, longitude: 2.3908 });
    await openLetter(page);
    await page.getByRole("button", { name: /^Photos de la ligne 1/ }).first().click();
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("dialog", { name: "Photo" }).getByRole("button", { name: "Importer une photo : Après" }).click();
    await (await chooser).setFiles(PHOTO);
    await expect(page.getByRole("button", { name: /^Photo après/ }).first()).toHaveAccessibleName(/^Photo après( \(en attente d'envoi\))?$/);
  });
});
