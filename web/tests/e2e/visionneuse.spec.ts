import { expect, test, type Page } from "@playwright/test";
import { expectNoAxeViolations } from "./helpers/axe";

/**
 * Visionneuse unique (reprise de kertec.fr, tests/support/visionneuse-suite.ts) appliquée aux
 * sources de bon-kerlam : documents de la fiche chauffeur (bureau, démo : permis recto + verso,
 * attestation PDF de 3 pages). Flèches, clavier, extrémités sans boucle, fichier unique, PDF
 * multi-pages qui défile sans changer de fichier, fenêtre étroite, téléchargement de l'original,
 * retour du focus, aucune navigation ni onglet.
 */
const dialog = (page: Page) => page.getByRole("dialog", { name: /Permis de conduire|Attestation/ });

async function ficheMarc(page: Page) {
  await page.goto("?demo=1&role=admin#/chauffeurs"); // documents d'un chauffeur : admin seul (0035)
  await page.getByRole("button", { name: /^Ouvrir Marc Dubreuil/ }).click();
  await page.getByRole("button", { name: "Voir Permis de conduire" }).waitFor();
}

test.describe("visionneuse", () => {
  test("plusieurs fichiers : « ‹ 1 / 2 › », flèches et clavier sans boucle, focus rendu, aucune navigation", async ({ page }) => {
    await ficheMarc(page);
    const url = page.url();
    const popups: string[] = [];
    page.on("popup", (p) => popups.push(p.url()));
    const voir = page.getByRole("button", { name: "Voir Permis de conduire" });
    await voir.click();
    const d = dialog(page);
    await expect(d.getByRole("heading")).toHaveText(/Permis de conduire · Recto/);
    await expect(page.getByTestId("viewer-filename")).toHaveText("Permis de conduire - Recto.jpg");
    await expect(page.getByTestId("viewer-position")).toHaveText("1 / 2");
    const prev = d.getByRole("button", { name: "Document précédent", includeHidden: true });
    const next = d.getByRole("button", { name: "Document suivant" });
    await expect(prev).toBeHidden(); // masquée, place gardée
    await expect.poll(() => d.locator("img").evaluate((el: HTMLImageElement) => el.src.slice(0, 5))).toBe("blob:");
    const dl = (await d.getByRole("button", { name: "Télécharger", exact: true }).boundingBox())!;
    await next.click();
    await expect(page.getByTestId("viewer-position")).toHaveText("2 / 2");
    await expect(d.getByRole("heading")).toHaveText(/Verso/);
    await expect(next).toBeHidden();
    // la flèche masquée garde sa place : « Télécharger » n'a pas bougé
    expect(Math.abs((await d.getByRole("button", { name: "Télécharger", exact: true }).boundingBox())!.x - dl.x)).toBeLessThanOrEqual(1);
    await page.keyboard.press("ArrowRight");
    await expect(page.getByTestId("viewer-position")).toHaveText("2 / 2"); // pas de boucle
    await page.keyboard.press("ArrowLeft");
    await expect(page.getByTestId("viewer-position")).toHaveText("1 / 2");
    // en-tête : cibles ≥ 44 px, espace ≥ 16 px entre la navigation et télécharger
    const h = (await d.locator("[data-viewer-header]").boundingBox())!;
    for (const b of [next, d.getByRole("button", { name: "Télécharger", exact: true }), d.getByRole("button", { name: "Fermer" })]) {
      const bb = (await b.boundingBox())!;
      expect(Math.min(bb.width, bb.height)).toBeGreaterThanOrEqual(44);
      expect(bb.y).toBeGreaterThanOrEqual(h.y - 1);
    }
    const n = (await next.boundingBox())!;
    expect((await d.getByRole("button", { name: "Télécharger", exact: true }).boundingBox())!.x - (n.x + n.width)).toBeGreaterThanOrEqual(16);
    // menu de téléchargement : « Ce document » / « Tous (2) » ; Échap ferme d'abord le menu
    await d.getByRole("button", { name: "Télécharger", exact: true }).click();
    await expect(page.getByTestId("download-menu")).toContainText("Ce document");
    await expect(page.getByTestId("download-menu")).toContainText("Tous (2)");
    await expectNoAxeViolations(page);
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("download-menu")).toHaveCount(0);
    await expect(d).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(d).toHaveCount(0);
    await expect(voir).toBeFocused();
    expect(page.url()).toBe(url);
    expect(popups).toEqual([]);
  });

  test("fichier unique PDF de 3 pages : ni flèches ni compteur, pages qui défilent sans changer de fichier", async ({ page }) => {
    await ficheMarc(page);
    await page.getByRole("button", { name: "Voir Attestation de formation" }).click();
    const d = dialog(page);
    await expect(d.getByRole("heading")).toHaveText(/Attestation de formation/);
    await expect(page.getByTestId("viewer-nav")).toHaveCount(0);
    await expect(page.getByTestId("viewer-position")).toHaveCount(0);
    await expect(d.getByRole("img", { name: /^Page \d sur 3$/ })).toHaveCount(3);
    const stage = page.getByTestId("viewer-stage");
    await expect.poll(() => stage.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
    await stage.evaluate((el) => el.scrollTo(0, el.scrollHeight));
    await expect(d.getByRole("heading")).toHaveText(/Attestation de formation/);
    await page.keyboard.press("ArrowRight");
    await expect(d.getByRole("heading")).toHaveText(/Attestation de formation/);
    await expect(d.getByRole("button", { name: "Télécharger le document" })).toBeVisible();
  });

  test("téléchargement : l'original, sans quitter la page", async ({ page, isMobile }) => {
    test.skip(isMobile, "téléchargement de fichier : ordinateur (le mobile passe par la feuille de partage)");
    await ficheMarc(page);
    await page.getByRole("button", { name: "Voir Permis de conduire" }).click();
    const d = dialog(page);
    await expect.poll(() => d.locator("img").evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 1)).toBe(true);
    await d.getByRole("button", { name: "Télécharger", exact: true }).click();
    const download = page.waitForEvent("download");
    await page.getByTestId("download-menu").getByRole("button", { name: "Ce document" }).click();
    expect((await download).suggestedFilename()).toBe("Permis de conduire - Recto.jpg");
    await expect(d).toBeVisible();
  });

  test("mobile avec partage de fichiers : feuille de partage, aucun téléchargement", async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { __shared: string[] };
      w.__shared = [];
      Object.defineProperty(Navigator.prototype, "canShare", { configurable: true, value: () => true });
      Object.defineProperty(Navigator.prototype, "share", {
        configurable: true,
        value: (data: { files?: File[] }) => { w.__shared.push(...(data.files ?? []).map((f) => f.name)); return Promise.resolve(); },
      });
    });
    await ficheMarc(page);
    await page.getByRole("button", { name: "Voir Attestation de formation" }).click();
    await expect(dialog(page).getByRole("img", { name: /^Page 1 sur 3$/ })).toBeVisible();
    let downloads = 0;
    page.on("download", () => downloads++);
    await dialog(page).getByRole("button", { name: "Télécharger le document" }).click();
    await expect.poll(() => page.evaluate(() => (window as unknown as { __shared: string[] }).__shared)).toEqual(["Attestation de formation - Recto.pdf"]);
    expect(downloads).toBe(0);
  });

  test("fenêtre étroite (320 px) : le titre se tronque, jamais les boutons", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await ficheMarc(page);
    await page.getByRole("button", { name: "Voir Permis de conduire" }).click();
    const d = dialog(page);
    await expect(page.getByTestId("viewer-position")).toHaveText("1 / 2");
    const t = (await d.getByRole("heading").boundingBox())!;
    for (const name of ["Document suivant", "Télécharger", "Fermer"]) {
      const bb = (await d.getByRole("button", { name, exact: true }).boundingBox())!;
      expect(bb.x + bb.width).toBeLessThanOrEqual(320 + 0.5);
      expect(Math.min(bb.width, bb.height)).toBeGreaterThanOrEqual(44);
      expect(t.x + t.width).toBeLessThanOrEqual(bb.x + 0.5);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });

  test("glisser vers la gauche (document non zoomé) : fichier suivant", async ({ page, browserName }) => {
    test.skip(browserName === "webkit", "geste à la souris : Chromium");
    await ficheMarc(page);
    await page.getByRole("button", { name: "Voir Permis de conduire" }).click();
    const img = dialog(page).locator("img");
    await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 1)).toBe(true);
    await page.waitForTimeout(300);
    const b = (await img.boundingBox())!;
    const cx = b.x + b.width / 2, cy = b.y + b.height / 2;
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    for (let i = 1; i <= 8; i++) await page.mouse.move(cx - i * 20, cy, { steps: 1 });
    await page.mouse.up();
    await expect(page.getByTestId("viewer-position")).toHaveText("2 / 2");
  });
});
