import { expect, test } from "@playwright/test";
import { expectNoAxeViolations } from "./helpers/axe";

async function openSigner(page: import("@playwright/test").Page) {
  await page.goto("?demo=1#/mes-lv");
  await page.getByRole("listitem").filter({ hasText: "KER-03042" }).getByRole("checkbox").click();
  await page.getByRole("region", { name: "Sélection" }).getByRole("button", { name: "Signer" }).click();
  return page.getByRole("dialog", { name: "Signer" });
}

test.describe("signature (mode démo)", () => {
  test("sur place depuis UN bon : aucun choix, signataire sur une ligne ; plein écran ; Valider inactif sans tracé", async ({ page, isMobile }) => {
    const sheet = await openSigner(page);
    // Un bon = un contact (Manu 09/12/2026) : pas de choix, pas de phrase « Choisissez ».
    await expect(sheet.getByRole("radio")).toHaveCount(0);
    await expect(sheet).not.toContainText(/Choisissez/i);
    await expect(sheet.locator("[data-signataire]")).toContainText("·");
    await expect(sheet.getByRole("button", { name: "Signer sur ce téléphone" })).toBeEnabled();
    await sheet.getByRole("tab", { name: "Par mail" }).click();
    await expect(sheet.getByRole("checkbox")).toHaveCount(0);
    await expect(sheet.getByRole("button", { name: "Envoyer par mail" })).toBeEnabled();
    await sheet.getByRole("tab", { name: "Sur place" }).click();
    await sheet.getByRole("button", { name: "Signer sur ce téléphone" }).click();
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
    await sheet.getByRole("button", { name: "Signer sur ce téléphone" }).click();
    const pad = page.getByRole("dialog", { name: "Signature du client" });
    const card = pad.getByRole("article", { name: "Récapitulatif KER-03042" });
    await expect(card.getByRole("heading", { name: "KER-03042 - 11/11/2026" })).toBeVisible();
    for (const t of ["Client", "Destinataire", "Projet", "Horaires", "Prestation", "Jour de régie avec chauffeur"]) await expect(card).toContainText(t);
    await expect(card.getByRole("button", { name: "Voir le PDF" })).toBeVisible();
    await expect(pad).toContainText("En signant, vous acceptez les lettres de voiture ci-dessus.");
    await expect(pad.getByRole("img", { name: /Cadre de signature/ })).toBeInViewport();
    await expectNoAxeViolations(page);
  });

  test("par mail : un envoi par signataire", async ({ page }) => {
    const sheet = await openSigner(page);
    await sheet.getByRole("tab", { name: "Par mail" }).click();
    await sheet.getByRole("button", { name: "Envoyer par mail" }).click();
    await expect(page.getByText(/lot envoyé/)).toBeVisible();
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

  test("signature groupée, contacts différents : choix des signataires (seul cas)", async ({ page }) => {
    await page.goto("?demo=1#/mes-lv");
    await page.getByRole("checkbox", { name: "Tout sélectionner" }).click();
    await page.getByRole("region", { name: "Sélection" }).getByRole("button", { name: /^Signer \d+ lettres$/ }).click();
    const sheet = page.getByRole("dialog", { name: "Signer" });
    await expect(sheet).toContainText("Choisissez un signataire : signature sur ce téléphone.");
    await expect(sheet.getByRole("radio").first()).toBeVisible();
    await expect(sheet.getByRole("button", { name: "Signer sur ce téléphone" })).toBeDisabled();
    await sheet.getByRole("radio").first().click();
    await expect(sheet.getByRole("button", { name: "Signer sur ce téléphone" })).toBeEnabled();
    await expectNoAxeViolations(page);
  });
});
