import { expect, test, type Page } from "@playwright/test";
import { fileURLToPath } from "node:url";
import { expectNoAxeViolations } from "./helpers/axe";
import { activerSansGeste } from "./helpers/glisser";

const DOC = fileURLToPath(new URL("./fixtures/document.png", import.meta.url));

async function addDoc(page: Page) {
  await page.goto("?demo=1#/mes-documents");
  await page.getByRole("button", { name: "Ajouter un document" }).click();
  // Écran DANS la page (plus de tiroir) : le type d'abord.
  await expect(page).toHaveURL(/\?doc=nouveau$/);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: /^Autre/ }).click();
  // « Autre » : seul type avec un nom (facultatif) ; ni numéro ni libellé ailleurs.
  await expect(page.getByLabel("Numéro (facultatif)")).toHaveCount(0);
  await page.getByLabel("Nom (facultatif)").fill("Attestation test");
  // UN bouton par face, sélecteur du téléphone (photo, photothèque ou fichier).
  await expect(page.getByTestId("doc-input")).toHaveAttribute("accept", "image/*,application/pdf");
  await expect(page.getByTestId("doc-input")).not.toHaveAttribute("capture", /.*/);
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Ajouter le recto" }).click();
  await (await chooser).setFiles(DOC);
  const scanner = page.getByRole("dialog", { name: "Recadrer le document" });
  await expect(scanner.getByRole("button", { name: "Coin haut gauche" })).toBeVisible();
  await scanner.getByRole("button", { name: "Valider" }).click();
  await expect(scanner).toBeHidden();
  await expect(page.getByRole("button", { name: "Remplacer" })).toBeVisible();
  await page.getByLabel("Valable jusqu'au").fill("2027-03-01");
  await expect(page.getByRole("status").filter({ hasText: /^Enregistré/ })).toBeVisible();
  await page.getByRole("button", { name: "Documents" }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "Documents" })).toBeVisible();
}

test.describe("Documents (mode démo)", () => {
  test("liste : spécimens, type court, échéance orange / rouge, plus de « Montrer »", async ({ page }) => {
    await page.goto("?demo=1#/mes-documents");
    const list = page.getByRole("list", { name: "Documents", exact: true });
    await expect(list.getByRole("listitem")).toHaveCount(6);
    await expect(list.getByRole("button", { name: "Montrer" })).toHaveCount(0);
    await expect(list.getByRole("listitem").filter({ hasText: "Carte conducteur" }).locator('[data-status="soon"]')).toContainText("Valable jusqu'au");
    await expect(list.getByRole("listitem").filter({ hasText: "CACES" }).locator('[data-status="expired"]')).toContainText("Expiré depuis le");
    // Manu 09/12/2026 : le type seul, ni numéro ni libellé (les « SPÉCIMEN » en base ne s'affichent plus).
    await expect(list).not.toContainText(/SPÉCIMEN|SPECIMEN|R482|N° /);
    // ⓘ en permanence sur la ligne de « Ajouter un document ».
    await expect(page.getByRole("button", { name: "Aide : Actions des documents" })).toBeVisible();
    // Aucun texte coupé : chaque titre tient sur sa ligne.
    for (const t of await list.locator("[data-doc-id] .truncate").all()) expect(await t.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  });

  test("ajout dans la page : type, recto, n°, échéance ; visionneuse ; suppression", async ({ page, isMobile }) => {
    await addDoc(page);
    const ligne = page.getByRole("list", { name: "Documents", exact: true }).getByRole("listitem").filter({ hasText: "Attestation test" });
    await expect(ligne).toContainText("Valable jusqu'au 01/03/2027");
    // Toucher la ligne = visionneuse (recto en mémoire), focus rendu à la fermeture.
    const voir = ligne.getByRole("button", { name: /^Voir Attestation test/ });
    await voir.click();
    const viewer = page.getByRole("dialog", { name: /Attestation test · Recto/ });
    await expect(viewer.locator("img")).toBeVisible();
    await expect.poll(() => viewer.locator("img").evaluate((el: HTMLImageElement) => el.src.slice(0, 5))).toBe("blob:");
    await expect(viewer.getByRole("button", { name: /^Supprimer/ })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(viewer).toHaveCount(0);
    await expect(voir).toBeFocused();
    if (!isMobile) {
      // Ordinateur : Modifier et Supprimer au survol de la ligne.
      await ligne.hover();
      await ligne.getByRole("button", { name: "Modifier : Attestation test" }).click();
      await expect(page.getByRole("heading", { level: 1, name: "Attestation test" })).toBeVisible();
      await expect(page.getByLabel("Nom (facultatif)")).toHaveValue("Attestation test");
      await page.getByRole("button", { name: "Supprimer ce document" }).click();
    } else {
      await activerSansGeste(page.getByRole("button", { name: "Supprimer : Attestation test" })); // action sans geste (lecteur d'écran)
    }
    await page.getByRole("alertdialog").getByRole("button", { name: "Supprimer" }).click();
    await expect(ligne).toHaveCount(0);
  });

  test("écran d'un document : type fixe, verso retiré par une action libellée", async ({ page }) => {
    await page.goto("?demo=1#/mes-documents");
    await activerSansGeste(page.getByRole("button", { name: "Modifier : Permis de conduire" }));
    await expect(page.getByRole("heading", { level: 1, name: "Permis de conduire" })).toBeVisible();
    await expect(page.getByRole("button", { name: /Changer de type/ })).toHaveCount(0);
    await expect(page.getByText("date de fin de validité au verso")).toBeVisible();
    await page.getByRole("button", { name: "Voir le verso" }).click();
    await expect(page.getByRole("dialog")).toContainText("2 / 2");
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Retirer le verso" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Retirer" }).click();
    await expect(page.getByRole("button", { name: "Ajouter le verso" })).toBeVisible();
  });

  test("« Autre » sans nom : affiché « Autre » ; formulaire = type + échéance + photos", async ({ page }) => {
    await page.goto("?demo=1#/mes-documents?doc=nouveau");
    await page.getByRole("button", { name: /^AIPR/ }).click();
    await expect(page.getByLabel("Nom (facultatif)")).toHaveCount(0);
    await expect(page.getByLabel("Numéro (facultatif)")).toHaveCount(0);
    await page.getByRole("button", { name: "Changer de type" }).click();
    await page.getByRole("button", { name: /^Autre/ }).click();
    await expect(page.getByLabel("Nom (facultatif)")).toHaveAttribute("placeholder", "Autre");
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Ajouter le recto" }).click();
    await (await chooser).setFiles({ name: "attestation.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n%%EOF\n") });
    await expect(page.getByRole("heading", { level: 1, name: "Autre" })).toBeVisible();
    await page.getByRole("button", { name: "Documents" }).first().click();
    await expect(page.getByRole("list", { name: "Documents", exact: true }).getByRole("button", { name: /^Voir Autre\b/ })).toHaveCount(1);
  });

  test("PDF trop volumineux refusé", async ({ page }) => {
    await page.goto("?demo=1#/mes-documents?doc=nouveau");
    await page.getByRole("button", { name: /^AIPR/ }).click();
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Ajouter le recto" }).click();
    await (await chooser).setFiles({ name: "gros.pdf", mimeType: "application/pdf", buffer: Buffer.alloc(10 * 1024 * 1024 + 1) });
    await expect(page.getByText("PDF trop volumineux (10 Mo maximum).")).toBeVisible();
  });

  test("hors session : documents en cache consultables depuis l'écran de connexion", async ({ page }) => {
    await addDoc(page);
    await expect.poll(async () => page.getByRole("listitem").filter({ hasText: "Attestation test" }).getByText("Envoi en attente du réseau").count()).toBe(0);
    await page.goto("?demo=1&screen=connexion");
    await page.getByRole("button", { name: "Mes documents (sans réseau)" }).click();
    const list = page.getByRole("list", { name: "Documents en cache" });
    await expect(list).toContainText("Attestation test");
    await expect(list.getByRole("button", { name: /^Supprimer/ })).toHaveCount(0); // lecture seule
  });

  for (const theme of ["clair", "sombre"] as const) {
    test(`axe Documents (${theme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme === "sombre" ? "dark" : "light" });
      await page.goto("?demo=1#/mes-documents");
      await page.getByRole("list", { name: "Documents", exact: true }).waitFor();
      await page.waitForTimeout(400);
      await expectNoAxeViolations(page);
      await activerSansGeste(page.getByRole("button", { name: "Modifier : Permis de conduire" }));
      await page.getByRole("heading", { level: 1, name: "Permis de conduire" }).waitFor();
      await expectNoAxeViolations(page);
      await page.goto("?demo=1#/mes-documents?doc=nouveau");
      await page.getByRole("heading", { level: 1, name: "Nouveau document" }).waitFor();
      await expectNoAxeViolations(page);
    });
  }
});
