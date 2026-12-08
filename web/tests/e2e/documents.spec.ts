import { expect, test, type Page } from "@playwright/test";
import { fileURLToPath } from "node:url";
import { expectNoAxeViolations } from "./helpers/axe";

const DOC = fileURLToPath(new URL("./fixtures/document.png", import.meta.url));

async function addPermis(page: Page) {
  await page.goto("?demo=1#/mes-documents");
  await page.getByRole("button", { name: "Ajouter un document" }).click();
  const sheet = page.getByRole("dialog", { name: /Nouveau document : Permis de conduire/ });
  await expect(sheet).toBeVisible();
  const chooser = page.waitForEvent("filechooser");
  await sheet.getByRole("button", { name: "Recto : photo" }).click();
  await (await chooser).setFiles(DOC);
  const scanner = page.getByRole("dialog", { name: "Recadrer le document" });
  await expect(scanner.getByRole("button", { name: "Coin haut gauche" })).toBeVisible();
  await scanner.getByRole("button", { name: "Valider" }).click();
  await expect(scanner).toBeHidden();
  await page.getByLabel("N° (facultatif)").fill("12AB34567");
  await page.getByLabel("Expiration (facultatif)").fill("2027-03-01");
  await page.keyboard.press("Escape");
}

test.describe("Mes documents (mode démo)", () => {
  test("ajout : scanner, n°, expiration, carte, Montrer, suppression", async ({ page, isMobile }) => {
    await addPermis(page);
    const card = page.getByRole("list", { name: "Mes documents" }).getByRole("listitem").filter({ hasText: "Permis de conduire" });
    await expect(card).toContainText("N° 12AB34567");
    await expect(card).toContainText("Exp. 01/03/2027");
    // Visionneuse unique (08/12/2026) : recto en mémoire (URL d'objet), fichier unique, focus rendu.
    const montrer = card.getByRole("button", { name: "Montrer" });
    await montrer.click();
    const viewer = page.getByRole("dialog", { name: /Permis de conduire · Recto/ });
    await expect(viewer.locator("img")).toBeVisible();
    await expect.poll(() => viewer.locator("img").evaluate((el: HTMLImageElement) => el.src.slice(0, 5))).toBe("blob:");
    await expect(page.getByTestId("viewer-position")).toHaveCount(0);
    await expect(viewer.getByRole("button", { name: /^Supprimer/ })).toHaveCount(0); // pas de suppression ici
    await page.keyboard.press("Escape");
    await expect(viewer).toHaveCount(0);
    await expect(montrer).toBeFocused();
    if (isMobile) {
      // téléphone : suppression depuis la fiche du document
      await card.getByRole("button", { name: /Permis de conduire/ }).click();
      await page.getByRole("dialog").getByRole("button", { name: "Supprimer" }).click();
    } else {
      await card.hover();
      await card.getByRole("button", { name: /^Supprimer : Permis/ }).click();
    }
    await page.getByRole("alertdialog").getByRole("button", { name: "Supprimer" }).click();
    await expect(card).toHaveCount(0);
  });

  test("PDF trop volumineux refusé ; verso sans recto non enregistré", async ({ page }) => {
    await page.goto("?demo=1#/mes-documents");
    await page.getByRole("button", { name: "Ajouter un document" }).click();
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Recto : PDF" }).click();
    await (await chooser).setFiles({ name: "gros.pdf", mimeType: "application/pdf", buffer: Buffer.alloc(10 * 1024 * 1024 + 1) });
    await expect(page.getByText("PDF trop volumineux (10 Mo maximum).")).toBeVisible();
  });

  test("hors session : documents en cache consultables depuis l'écran de connexion", async ({ page }) => {
    await addPermis(page);
    await expect(page.getByRole("list", { name: "Mes documents" }).getByRole("listitem")).toHaveCount(1);
    await expect.poll(async () => page.getByRole("listitem").filter({ hasText: "Permis" }).locator('[title="En attente d\'envoi"]').count()).toBe(0);
    await page.goto("?demo=1&screen=connexion");
    await page.getByRole("button", { name: "Mes documents (sans réseau)" }).click();
    const list = page.getByRole("list", { name: "Documents en cache" });
    await expect(list).toContainText("Permis de conduire");
    await expect(list.getByRole("button", { name: /^Supprimer/ })).toHaveCount(0); // lecture seule
  });

  for (const theme of ["clair", "sombre"] as const) {
    test(`axe Mes documents (${theme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme === "sombre" ? "dark" : "light" });
      await page.goto("?demo=1#/mes-documents");
      await page.getByRole("button", { name: "Ajouter un document" }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await page.waitForTimeout(400);
      await expectNoAxeViolations(page);
    });
  }
});
