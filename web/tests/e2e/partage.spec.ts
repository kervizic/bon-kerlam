import { expect, test, type Page } from "@playwright/test";
import { expectNoAxeViolations } from "./helpers/axe";

/** Partage des documents par QR code / lien valable 1 h (Manu 09/12/2026), mode démo. */

async function ouvrirPartage(page: Page) {
  await page.goto("?demo=1#/mes-documents");
  await page.getByRole("button", { name: /^Partager (mes|les) documents$/ }).click();
  return page.getByRole("dialog", { name: "Partager les documents" });
}

test.describe("partage des documents (chauffeur)", () => {
  test("cocher, créer le lien 1 h, QR lisible, e-mail, journal, arrêt", async ({ page, browserName }) => {
    const fen = await ouvrirPartage(page);
    const cases = fen.getByRole("list", { name: "Documents à partager" }).getByRole("checkbox");
    await expect(cases).toHaveCount(6);
    for (const c of await cases.all()) await expect(c).toBeChecked(); // tous cochés par défaut
    await fen.getByRole("checkbox", { name: "AIPR" }).click();
    await fen.getByRole("button", { name: "Créer le lien (1 heure)" }).click();
    const qr = fen.getByRole("img", { name: "QR code du lien de partage" });
    await expect(qr).toBeVisible();
    await expect(fen.getByText(/^Valable jusqu'à \d\d:\d\d/)).toBeVisible();
    const lien = (await qr.getAttribute("data-qr-texte"))!;
    expect(lien).toMatch(/^http:\/\/localhost:\d+\/partage\.html\?demo=1#[A-Za-z0-9_-]{43}$/); // racine depuis la bascule
    // Décodage réel du QR (BarcodeDetector : Chromium macOS / Android ; absent du Chromium Linux
    // de la CI, où seul le contenu du lien est vérifié ci-dessus).
    if (browserName === "chromium" && (await page.evaluate(() => "BarcodeDetector" in window))) {
      const lu = await qr.evaluate(async (svg) => {
        const img = new Image();
        img.src = "data:image/svg+xml;base64," + btoa(new XMLSerializer().serializeToString(svg));
        await img.decode();
        const c = document.createElement("canvas");
        c.width = c.height = 600;
        c.getContext("2d")!.drawImage(img, 0, 0, 600, 600);
        const B = (window as unknown as { BarcodeDetector: new (o: object) => { detect: (s: CanvasImageSource) => Promise<{ rawValue: string }[]> } }).BarcodeDetector;
        return (await new B({ formats: ["qr_code"] }).detect(c))[0]?.rawValue ?? null;
      });
      expect(lu).toBe(lien);
    }
    // E-mail : une seule adresse, validée.
    await fen.getByLabel("Envoyer par e-mail").fill("pas-une-adresse");
    await fen.getByRole("button", { name: "Envoyer par e-mail" }).click();
    await expect(page.getByText("Adresse e-mail invalide.")).toBeVisible();
    await fen.getByLabel("Envoyer par e-mail").fill("controle@exemple.fr");
    await fen.getByRole("button", { name: "Envoyer par e-mail" }).click();
    await expect(page.getByText("Lien envoyé à controle@exemple.fr")).toBeVisible();
    await expect(fen.getByRole("button", { name: "Copier le lien" })).toBeVisible();
    // Arrêter : coupe l'accès tout de suite.
    await fen.getByRole("button", { name: "Arrêter le partage" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Arrêter" }).click();
    await expect(fen.getByText("Partage arrêté.")).toBeVisible();
    await fen.getByRole("button", { name: "Fermer" }).first().click();
    // Journal : création, envoi, état (section en bas, repliée par défaut : Manu 10/12/2026).
    await page.getByRole("button", { name: "Déplier : Partages" }).click();
    const journal = page.getByRole("list", { name: "Journal des partages" });
    await expect(journal).toContainText("5 documents");
    await expect(journal).toContainText("E-mail à controle@exemple.fr");
    await expect(journal).toContainText(/Arrêté à \d\d:\d\d/);
  });

  test("axe : sélection et écran QR", async ({ page }) => {
    const fen = await ouvrirPartage(page);
    await page.waitForTimeout(400);
    await expectNoAxeViolations(page);
    await fen.getByRole("button", { name: "Créer le lien (1 heure)" }).click();
    await fen.getByRole("img", { name: "QR code du lien de partage" }).waitFor();
    await page.waitForTimeout(400);
    await expectNoAxeViolations(page);
  });
});

test.describe("page publique du partage", () => {
  test("liste type / échéance / valide ou périmé, ouverture dans la visionneuse", async ({ page }) => {
    await page.goto("partage.html?demo=1#jeton-demo");
    await expect(page.getByRole("heading", { level: 1, name: "Documents de M. DUBREUIL Marc" })).toBeVisible();
    await expect(page.getByText(/^Valable jusqu'à \d\d:\d\d$/)).toBeVisible();
    expect(await page.locator('meta[name="robots"]').getAttribute("content")).toContain("noindex");
    // Adresse de KERLAM depuis le 01/11/2026 (Manu 09/12/2026).
    await expect(page.getByText("2 rue des Plantes, 77410 Villevaudé", { exact: false })).toBeVisible();
    await expect(page.getByText(/Drouet|Claye/)).toHaveCount(0);
    const liste = page.getByRole("list", { name: "Documents partagés" });
    await expect(liste.getByRole("listitem")).toHaveCount(4);
    // Document d'entreprise partagé (Manu 10/12/2026) : son nom, comme les autres.
    await expect(liste.getByRole("button", { name: /Licences de transport/ })).toBeVisible();
    await expect(liste.getByRole("listitem").filter({ hasText: "CACES" })).toContainText("Périmé");
    await expect(liste.getByRole("listitem").filter({ hasText: "Permis de conduire" })).toContainText("Valide");
    // Rien de l'appli : ni barre de navigation ni menu.
    await expect(page.getByRole("navigation")).toHaveCount(0);
    await liste.getByRole("button", { name: /Permis de conduire/ }).click();
    const vis = page.getByRole("dialog");
    await expect(vis).toContainText("1 / 2");
    await expect(vis.getByRole("button", { name: /Télécharger/ })).toBeVisible();
    await page.keyboard.press("Escape");
    await expectNoAxeViolations(page);
  });

  test("lien expiré, lien incomplet", async ({ page }) => {
    await page.goto("partage.html?demo=1#expire");
    await expect(page.getByRole("heading", { level: 1, name: "Lien expiré" })).toBeVisible();
    await expectNoAxeViolations(page);
    await page.goto("partage.html?demo=1");
    await expect(page.getByRole("heading", { level: 1, name: "Lien incomplet" })).toBeVisible();
  });
});

test("bureau (admin) : partager les documents d'un chauffeur", async ({ page }) => {
  await page.goto("?demo=1&role=admin#/chauffeurs");
  await page.locator("#section-equipe").getByRole("button", { name: /^Ouvrir Marc Dubreuil/ }).first().click();
  const fiche = page.getByRole("dialog").first();
  // Civilité (0048) : modifiable dans la fiche, « M. » pour Marc DUBREUIL.
  await expect(fiche.getByLabel("Civilité")).toHaveValue("M.");
  await fiche.getByRole("button", { name: /^Partager (mes|les) documents$/ }).click();
  const fen = page.getByRole("dialog", { name: "Partager les documents" });
  await fen.getByRole("button", { name: "Créer le lien (1 heure)" }).click();
  await expect(fen.getByRole("img", { name: "QR code du lien de partage" })).toBeVisible();
});
