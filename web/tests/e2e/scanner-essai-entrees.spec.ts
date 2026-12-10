/**
 * Essai du scanner, TOUTES les entrées (Manu 10/12/2026 : « remplacé me revoie sur l'apapreil
 * photo »). Interrupteur allumé : chaque entrée ouvre l'écran de prise de vue de l'essai (jamais
 * directement le sélecteur d'iOS) ; « Photothèque » (images) et « Fichiers » (PDF) y restent
 * visibles. Éteint : le sélecteur du téléphone s'ouvre directement, comme avant.
 * Captures : SEE_DIR=/chemin npx playwright test scanner-essai-entrees --project=mobile
 */
import { expect, test, type Page } from "@playwright/test";
import { imageEssai } from "./helpers/images-essai";

const DIR = process.env.SEE_DIR;
const CAMERA = "Photographier le document";

async function essai(page: Page, on: boolean) {
  if (on) await page.addInitScript(() => localStorage.setItem("bon_scanner_essai", "1"));
}

/** Compte les ouvertures du sélecteur de fichiers du téléphone. */
function compterSelecteur(page: Page) {
  const c = { n: 0 };
  page.on("filechooser", () => void c.n++);
  return c;
}

/** Depuis l'écran de l'essai : Photothèque -> photo -> cadrage -> Valider. */
async function viaPhototheque(page: Page) {
  const camera = page.getByRole("dialog", { name: CAMERA });
  const img = await imageEssai(page, "carte");
  const chooser = page.waitForEvent("filechooser");
  await camera.getByRole("button", { name: "Photothèque" }).click();
  const ch = await chooser;
  expect(await ch.element().getAttribute("accept")).toBe("image/*");
  await ch.setFiles({ name: "carte.jpg", mimeType: "image/jpeg", buffer: img.buffer });
  const cadrage = page.getByRole("dialog", { name: "Cadrer le document", exact: true });
  await expect(cadrage.getByTestId("cadrage-scene")).not.toHaveAttribute("data-detection", "en-cours", { timeout: 15_000 });
  await cadrage.getByRole("button", { name: "Valider" }).click();
  await expect(cadrage).toBeHidden();
}

/** Ouvre un nouveau document « Autre » dans l'onglet Documents. */
async function nouveauDocument(page: Page) {
  await page.goto("?demo=1#/mes-documents");
  await page.getByRole("button", { name: "Ajouter un document" }).click();
  await page.getByRole("button", { name: /^Autre/ }).click();
}

/** Entrée allumée : écran de l'essai, aucun sélecteur d'iOS ouvert d'office. */
async function attendreEssai(page: Page, sel: { n: number }) {
  const camera = page.getByRole("dialog", { name: CAMERA });
  await expect(camera).toBeVisible();
  await expect(camera.getByRole("button", { name: "Photothèque" })).toBeVisible();
  await expect(camera.getByRole("button", { name: "Fichiers" })).toBeVisible();
  await expect(camera.getByRole("button", { name: "Photo", exact: true })).toBeVisible();
  for (const n of ["Photothèque", "Fichiers", "Photo", "Fermer"]) expect((await camera.getByRole("button", { name: n, exact: true }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
  expect(sel.n).toBe(0);
  return camera;
}

async function capture(page: Page, nom: string) {
  if (!DIR) return;
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${DIR}/entree-${nom}-393-sombre.png` });
}

test.describe("toutes les entrées passent par l'essai (interrupteur allumé)", () => {
  test.beforeEach(async ({ page, isMobile }) => {
    if (DIR && isMobile) {
      await page.setViewportSize({ width: 393, height: 852 });
      await page.addInitScript(() => localStorage.setItem("bon_theme", "sombre"));
    }
  });

  test("« Ajouter le recto » (nouveau document)", async ({ page }) => {
    await essai(page, true);
    const sel = compterSelecteur(page);
    await nouveauDocument(page);
    await page.getByRole("button", { name: "Ajouter le recto" }).click();
    await attendreEssai(page, sel);
    await capture(page, "ajouter-recto");
  });

  test("« Ajouter le verso »", async ({ page }) => {
    await essai(page, true);
    const sel = compterSelecteur(page);
    await nouveauDocument(page);
    await page.getByRole("button", { name: "Ajouter le verso" }).click();
    await attendreEssai(page, sel);
    await capture(page, "ajouter-verso");
  });

  test("« Remplacer » le recto puis le verso", async ({ page }) => {
    await essai(page, true);
    await nouveauDocument(page);
    await page.getByRole("button", { name: "Ajouter le recto" }).click();
    await viaPhototheque(page);
    await page.getByRole("button", { name: "Ajouter le verso" }).click();
    await viaPhototheque(page);
    const remplacer = page.getByRole("button", { name: "Remplacer" });
    await expect(remplacer).toHaveCount(2);
    const sel = compterSelecteur(page);
    await remplacer.first().click();
    const camera = await attendreEssai(page, sel);
    await capture(page, "remplacer");
    await camera.getByRole("button", { name: "Fermer" }).click();
    await remplacer.last().click();
    await attendreEssai(page, sel);
    // Remplacement complet : nouvelle photo cadrée, enregistrée comme avant.
    await viaPhototheque(page);
    await expect(page.getByRole("button", { name: "Remplacer" })).toHaveCount(2);
  });

  test("« Fichiers » : choix d'un PDF (application Fichiers), enregistré sans cadrage", async ({ page }) => {
    await essai(page, true);
    await nouveauDocument(page);
    await page.getByRole("button", { name: "Ajouter le recto" }).click();
    const camera = page.getByRole("dialog", { name: CAMERA });
    const chooser = page.waitForEvent("filechooser");
    await camera.getByRole("button", { name: "Fichiers" }).click();
    const ch = await chooser;
    expect(await ch.element().getAttribute("accept")).toBe("application/pdf");
    await ch.setFiles({ name: "doc.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF") });
    await expect(page.getByRole("button", { name: "Remplacer" })).toBeVisible();
  });

  test("« Reprendre » du cadrage revient à l'écran de l'essai", async ({ page }) => {
    await essai(page, true);
    await nouveauDocument(page);
    await page.getByRole("button", { name: "Ajouter le recto" }).click();
    const camera = page.getByRole("dialog", { name: CAMERA });
    const img = await imageEssai(page, "carte");
    const chooser = page.waitForEvent("filechooser");
    await camera.getByRole("button", { name: "Photothèque" }).click();
    await (await chooser).setFiles({ name: "carte.jpg", mimeType: "image/jpeg", buffer: img.buffer });
    const cadrage = page.getByRole("dialog", { name: "Cadrer le document", exact: true });
    const sel = compterSelecteur(page);
    await cadrage.getByRole("button", { name: "Reprendre" }).click();
    await attendreEssai(page, sel);
  });

  test("bureau : documents d'une fiche chauffeur, « Ajouter le recto »", async ({ page }) => {
    await essai(page, true);
    const sel = compterSelecteur(page);
    await page.goto("?demo=1&role=admin#/entreprise/equipe");
    await page.locator("#section-equipe").getByRole("button", { name: /^Ouvrir Marc Dubreuil/ }).first().click();
    const fiche = page.getByRole("dialog", { name: "Marc Dubreuil" });
    await fiche.getByRole("button", { name: "Ajouter un document" }).click();
    await fiche.getByRole("button", { name: /^Autre/ }).click();
    await fiche.getByRole("button", { name: "Ajouter le recto" }).click();
    await attendreEssai(page, sel);
    await capture(page, "fiche-chauffeur");
  });

  for (const [nom, aller] of [
    ["entreprise", async (page: Page) => {
      await page.goto("?demo=1&role=admin#/entreprise/documents");
      await page.locator("#section-documents").getByRole("button", { name: "Ajouter un document" }).click();
      return page.getByRole("dialog", { name: "Ajouter un document" });
    }],
    ["client (fiche du client)", async (page: Page) => {
      await page.goto("?demo=1&role=admin#/clients");
      await page.locator("#section-clients").getByRole("button", { name: /^Ouvrir Veolia/ }).first().click();
      await page.getByRole("dialog").getByRole("button", { name: "Ajouter un document" }).click();
      return page.getByRole("dialog", { name: "Nouveau document client" });
    }],
  ] as const)
    test(`documents partagés, ${nom} : « Ajouter des fichiers »`, async ({ page }) => {
      await essai(page, true);
      const sel = compterSelecteur(page);
      const fiche = await aller(page);
      await expect(fiche.getByRole("button", { name: "Prendre une photo (essai)" })).toHaveCount(0);
      await fiche.getByRole("button", { name: "Ajouter des fichiers" }).click();
      await attendreEssai(page, sel);
      await viaPhototheque(page);
      await expect(fiche.getByRole("list", { name: "Ordre des fichiers" }).getByRole("listitem")).toHaveCount(1);
      if (nom === "entreprise") await capture(page, "documents-partages");
    });
});

test.describe("interrupteur éteint : comme avant", () => {
  test("recto, verso, Remplacer : sélecteur du téléphone directement, ancien recadrage", async ({ page }) => {
    await nouveauDocument(page);
    const img = await imageEssai(page, "carte");
    for (const bouton of ["Ajouter le recto", "Ajouter le verso"]) {
      const chooser = page.waitForEvent("filechooser");
      await page.getByRole("button", { name: bouton }).click();
      const ch = await chooser;
      expect(await ch.element().getAttribute("accept")).toBe("image/*,application/pdf");
      await ch.setFiles({ name: "carte.jpg", mimeType: "image/jpeg", buffer: img.buffer });
      await page.getByRole("dialog", { name: "Recadrer le document" }).getByRole("button", { name: "Valider" }).click();
    }
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Remplacer" }).first().click();
    await chooser;
    await expect(page.getByRole("dialog", { name: CAMERA })).toHaveCount(0);
  });

  test("documents partagés : « Ajouter des fichiers » ouvre le sélecteur directement", async ({ page }) => {
    await page.goto("?demo=1&role=admin#/entreprise/documents");
    await page.locator("#section-documents").getByRole("button", { name: "Ajouter un document" }).click();
    const fiche = page.getByRole("dialog", { name: "Ajouter un document" });
    const chooser = page.waitForEvent("filechooser");
    await fiche.getByRole("button", { name: "Ajouter des fichiers" }).click();
    expect(await (await chooser).element().getAttribute("accept")).toBe("image/*,application/pdf");
    await expect(page.getByRole("dialog", { name: CAMERA })).toHaveCount(0);
  });
});
