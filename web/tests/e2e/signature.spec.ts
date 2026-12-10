import { expect, test } from "@playwright/test";
import { expectNoAxeViolations } from "./helpers/axe";

async function openSigner(page: import("@playwright/test").Page) {
  await page.goto("?demo=1#/mes-lv");
  await page.getByRole("listitem").filter({ hasText: "KER-03042" }).getByRole("checkbox").click();
  await page.getByRole("region", { name: "Sélection" }).getByRole("button", { name: "Signer" }).click();
  return page.getByRole("dialog", { name: "Signer" });
}

test.describe("signature (mode démo)", () => {
  test("UN bon : signataire sur une ligne, deux boutons ; « Sur place » ouvre la signature tout de suite ; Valider inactif sans tracé", async ({ page, isMobile }) => {
    const sheet = await openSigner(page);
    // Maquette validée par Manu (10/12/2026) : ni onglets, ni phrase, ni cases ; deux actions.
    await expect(sheet.getByRole("tab")).toHaveCount(0);
    await expect(sheet.getByRole("radio")).toHaveCount(0);
    await expect(sheet.getByRole("checkbox")).toHaveCount(0);
    await expect(sheet).not.toContainText(/Choisissez/i);
    await expect(sheet.locator("[data-signataire]")).toContainText("·");
    await expect(sheet.getByRole("button", { name: "Envoyer par mail pour signature" })).toBeEnabled();
    await sheet.getByRole("button", { name: "Signer sur place" }).click();
    const pad = page.getByRole("dialog", { name: "Signature du client" });
    await expect(pad).toBeVisible();
    await page.waitForTimeout(500);
    if (isMobile) {
      // Plein écran d'emblée ; « Effacer » et « Valider » entiers et visibles en bas.
      const h = (await page.locator('[data-slot="drawer-content"]').last().boundingBox())!.height;
      expect(h).toBeGreaterThan(page.viewportSize()!.height * 0.85);
      for (const n of ["Effacer", "Valider"]) await expect(pad.getByRole("button", { name: n })).toBeInViewport({ ratio: 1 });
    }
    await expect(pad.getByRole("button", { name: "Valider" })).toBeDisabled();
    const canvas = pad.getByRole("img", { name: /Cadre de signature/ });
    await canvas.scrollIntoViewIfNeeded();
    const box = (await canvas.boundingBox())!;
    expect(box.width / box.height).toBeCloseTo(1.5, 1);
    await page.mouse.move(box.x + 40, box.y + box.height / 2);
    await page.mouse.down();
    for (let i = 1; i <= 12; i++) await page.mouse.move(box.x + 40 + i * 18, box.y + box.height / 2 + (i % 2 ? 30 : -30), { steps: 3 });
    await page.mouse.up();
    await expect(pad).toBeVisible(); // le geste n'a pas fermé le tiroir
    await pad.getByRole("button", { name: "Valider" }).click();
    await expect(page.getByText("Signature enregistrée.")).toBeVisible();
  });

  test("récapitulatif détaillé par lettre avant signature", async ({ page }) => {
    const sheet = await openSigner(page);
    await sheet.getByRole("button", { name: "Signer sur place" }).click();
    const pad = page.getByRole("dialog", { name: "Signature du client" });
    const card = pad.getByRole("article", { name: "Récapitulatif KER-03042" });
    await expect(card.getByRole("heading", { name: "KER-03042 - 11/11/2026" })).toBeVisible();
    for (const t of ["Client", "Destinataire", "Projet", "Horaires", "Prestation", "Jour de régie avec chauffeur"]) await expect(card).toContainText(t);
    await expect(card.getByRole("button", { name: "Voir le PDF" })).toBeVisible();
    await expect(pad).toContainText("En signant, vous acceptez les lettres de voiture ci-dessus.");
    await expect(pad.getByRole("img", { name: /Cadre de signature/ })).toBeInViewport();
    await expectNoAxeViolations(page);
  });

  test("par mail : un toucher envoie aussitôt, sans confirmation, une seule fois", async ({ page }) => {
    const sheet = await openSigner(page);
    await sheet.getByRole("button", { name: "Envoyer par mail pour signature" }).dblclick();
    await expect(page.getByText(/1 lot envoyé/).first()).toBeVisible();
    await expect(page.getByRole("alertdialog")).toHaveCount(0); // aucune confirmation
    await page.waitForTimeout(800);
    await expect(page.getByText(/1 lot envoyé/)).toHaveCount(1);
  });

  for (const largeur of [393, 360, 320])
    test(`deux boutons de même largeur, libellés entiers (${largeur} px)`, async ({ page, isMobile }) => {
      test.skip(!isMobile, "téléphone");
      await page.setViewportSize({ width: largeur, height: 800 });
      const sheet = await openSigner(page);
      await sheet.getByRole("button", { name: "Signer sur place" }).waitFor();
      await page.waitForTimeout(700); // fin de l'animation d'ouverture
      const a = (await sheet.getByRole("button", { name: "Signer sur place" }).boundingBox())!;
      const b = (await sheet.getByRole("button", { name: "Envoyer par mail pour signature" }).boundingBox())!;
      expect(Math.abs(a.width - b.width)).toBeLessThanOrEqual(1);
      expect(Math.abs(a.y - b.y)).toBeLessThanOrEqual(1);
      expect(a.height).toBeGreaterThanOrEqual(48);
      for (const n of ["Signer sur place", "Envoyer par mail pour signature"]) {
        const coupe = await sheet.getByRole("button", { name: n }).evaluate((e) => e.scrollWidth > e.clientWidth + 1);
        expect(coupe).toBe(false);
      }
    });

  for (const theme of ["clair", "sombre"] as const) {
    test(`axe signature (${theme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme === "sombre" ? "dark" : "light" });
      const sheet = await openSigner(page);
      await expect(sheet).toBeVisible();
      await page.waitForTimeout(400);
      await expectNoAxeViolations(page);
    });
  }

  test("signature groupée : un bloc par signataire, deux boutons chacun ; après une signature sur place, retour aux restants", async ({ page }) => {
    await page.goto("?demo=1#/mes-lv");
    await page.getByRole("checkbox", { name: "Tout sélectionner" }).click();
    await page.getByRole("region", { name: "Sélection" }).getByRole("button", { name: /^Signer \d+ lettres$/ }).click();
    const sheet = page.getByRole("dialog", { name: "Signer" });
    const blocs = sheet.locator("[data-signataire]");
    await expect(blocs.first()).toBeVisible();
    const n = await blocs.count();
    expect(n).toBeGreaterThan(1);
    await expect(sheet.getByRole("radio")).toHaveCount(0);
    await expect(sheet.getByRole("checkbox")).toHaveCount(0);
    await expect(blocs.first()).toContainText(/@.* · \d+ lettres?/);
    await expect(sheet.getByRole("button", { name: /^Signer sur place : / })).toHaveCount(n);
    await expect(sheet.getByRole("button", { name: /^Envoyer par mail pour signature : / })).toHaveCount(n);
    await expectNoAxeViolations(page);
    // Sur place pour le premier signataire : signature puis retour au panneau, un bloc de moins.
    await sheet.getByRole("button", { name: /^Signer sur place : / }).first().click();
    const pad = page.getByRole("dialog", { name: "Signature du client" });
    const canvas = pad.getByRole("img", { name: /Cadre de signature/ });
    await canvas.scrollIntoViewIfNeeded();
    const box = (await canvas.boundingBox())!;
    await page.mouse.move(box.x + 40, box.y + box.height / 2);
    await page.mouse.down();
    for (let i = 1; i <= 10; i++) await page.mouse.move(box.x + 40 + i * 18, box.y + box.height / 2 + (i % 2 ? 25 : -25), { steps: 3 });
    await page.mouse.up();
    await pad.getByRole("button", { name: "Valider" }).click();
    await expect(page.getByText("Signature enregistrée.")).toBeVisible();
    await expect(page.getByRole("dialog", { name: "Signer" }).locator("[data-signataire]")).toHaveCount(n - 1);
  });
});
