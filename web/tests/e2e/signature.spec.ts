import { expect, test } from "@playwright/test";
import { expectNoAxeViolations } from "./helpers/axe";

async function openSigner(page: import("@playwright/test").Page) {
  await page.goto("?demo=1#/mes-lv");
  await page.getByRole("listitem").filter({ hasText: "KER-03042" }).getByRole("checkbox").click();
  await page.getByRole("region", { name: "Sélection" }).getByRole("button", { name: "Signer" }).click();
  return page.getByRole("dialog", { name: "Signer" });
}

test.describe("signature (mode démo)", () => {
  test("sur place : choix du signataire, cadre 2:1, vide refusé, validation", async ({ page }) => {
    const sheet = await openSigner(page);
    await expect(sheet).toContainText("Choisissez UN signataire");
    await sheet.getByRole("radio").first().check();
    await sheet.getByRole("button", { name: "Signer sur ce téléphone" }).click();
    const pad = page.getByRole("dialog", { name: "Signature du client" });
    await expect(pad).toBeVisible();
    await pad.getByRole("button", { name: "Valider" }).click();
    await expect(page.getByText("Merci de signer dans le cadre avant de valider.")).toBeVisible();
    const canvas = pad.getByRole("img", { name: /Cadre de signature/ });
    const box = (await canvas.boundingBox())!;
    expect(Math.round(box.width / box.height)).toBe(2);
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
    await sheet.getByRole("radio").first().check();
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
    await expect(sheet).toContainText("un envoi par signataire");
    await sheet.getByRole("checkbox").first().check();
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
});
