import { expect, test, type Page } from "@playwright/test";

/** Panneaux du bas (Manu 09/12/2026) : poignée fonctionnelle, croix, un seul bouton. */

async function tirer(page: Page, dy: number) {
  const h = page.locator("[data-poignee]");
  const b = (await h.boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2 + dy, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(500);
}

const hauteurPanneau = (page: Page) => page.locator('[data-slot="drawer-content"]').evaluate((el) => Math.round(el.getBoundingClientRect().height));

async function ouvrirAnnulation(page: Page) {
  await page.goto("?demo=1#/lv");
  await page.getByText("KER-03042").first().waitFor();
  await page.getByRole("checkbox", { name: "Tout sélectionner" }).click();
  await page.getByRole("button", { name: "Annuler la sélection" }).click();
  const p = page.getByRole("dialog", { name: /^Annuler \d+ lettres \?/ });
  await p.waitFor();
  await page.waitForTimeout(500);
  return p;
}

test.describe("panneaux du bas : poignée, croix, un seul bouton", () => {
  test.beforeEach(({ isMobile }) => test.skip(!isMobile, "panneaux du bas : téléphone"));

  test("annulation : motifs visibles, croix 48 px, plus de « Garder », un seul bouton", async ({ page }) => {
    const p = await ouvrirAnnulation(page);
    await expect(p.getByRole("button", { name: "Garder" })).toHaveCount(0);
    await expect(p.getByRole("radio")).toHaveCount(0); // plus de motifs à choisir (Manu 09/12/2026)
    await expect(p.getByLabel("Motif (facultatif)")).toBeInViewport({ ratio: 1 });
    const croix = (await p.getByRole("button", { name: "Fermer" }).boundingBox())!;
    expect(croix.width).toBeGreaterThanOrEqual(48);
    expect(croix.height).toBeGreaterThanOrEqual(48);
    expect(await p.getByRole("button", { name: "Fermer" }).locator("svg").evaluate((s) => s.getBoundingClientRect().width)).toBe(24);
    await expect(p.locator('[data-slot="drawer-footer"] button')).toHaveCount(1);
    const poignee = (await page.locator("[data-poignee]").boundingBox())!;
    expect(poignee.height).toBeGreaterThanOrEqual(48);
  });

  test("tirer vers le BAS ferme sans annuler ; vers le HAUT, le panneau s'agrandit toujours", async ({ page }) => {
    await ouvrirAnnulation(page);
    const h0 = await hauteurPanneau(page);
    await tirer(page, -150);
    // Manu 09/12/2026 (panneau resté à mi-hauteur) : la poignée vers le haut agrandit toujours.
    expect(await hauteurPanneau(page)).toBeGreaterThan(h0);
    await tirer(page, 160);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByText(/annulée/)).toHaveCount(0); // jamais l'action
    await expect(page.getByRole("list", { name: "Lettres à signer" }).getByRole("listitem")).not.toHaveCount(0);
  });

  test("panneau qui dépasse : tirer vers le HAUT l'agrandit jusque sous l'en-tête", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 520 }); // contenu (≈ 500 px) > 80 % de la zone visible
    await page.goto("?demo=1#/mes-documents");
    await page.getByRole("button", { name: "Partager mes documents" }).click();
    await page.getByRole("dialog").waitFor();
    await page.waitForTimeout(500);
    const h0 = await hauteurPanneau(page);
    await tirer(page, -150);
    const h1 = await hauteurPanneau(page);
    expect(h1).toBeGreaterThan(h0);
    const haut = await page.locator('[data-slot="drawer-content"]').evaluate((el) => el.getBoundingClientRect().top);
    expect(haut).toBeGreaterThanOrEqual(55); // sous l'en-tête (56 px)
    expect(haut).toBeLessThanOrEqual(60);
    await tirer(page, 160);
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
});
