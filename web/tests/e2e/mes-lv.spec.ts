import { expect, test } from "@playwright/test";
import { expectNoAxeViolations } from "./helpers/axe";

test.describe("Mes lettres (mode démo)", () => {
  test("liste à signer, filtres, ouverture d'une lettre", async ({ page }) => {
    await page.goto("?demo=1#/mes-lv");
    const list = page.getByRole("list", { name: "Lettres à signer" });
    await expect(list.getByRole("listitem").first()).toBeVisible();
    await page.getByRole("tab", { name: "Signées" }).click();
    await expect(page.getByRole("list", { name: "Lettres signées" }).getByRole("listitem")).toHaveCount(1);
    await page.getByRole("tab", { name: "Corbeille" }).click();
    await expect(page.getByRole("heading", { name: "Corbeille vide" })).toBeVisible();
    await page.getByRole("tab", { name: "À signer" }).click();
    await list.getByRole("listitem").first().getByRole("button").filter({ hasText: /KER-|Brouillon/ }).click();
    await expect(page).toHaveURL(/#\/today$/);
  });

  test("sélection : barre Signer / PDF / Supprimer, tout sélectionner", async ({ page }) => {
    await page.goto("?demo=1#/mes-lv");
    const boxes = page.getByRole("checkbox", { name: /^Sélectionner/ });
    await boxes.first().click();
    const bar = page.getByRole("region", { name: "Sélection" });
    await expect(bar).toContainText("1 lettre sélectionnée");
    await expect(bar.getByRole("button", { name: "Exporter en PDF" })).toBeVisible();
    await page.getByRole("checkbox", { name: "Tout sélectionner" }).click();
    await expect(bar).toContainText(/lettres sélectionnées/);
    await expect(bar.getByRole("button", { name: "Exporter en PDF" })).toBeHidden();
    await page.getByRole("checkbox", { name: "Tout sélectionner" }).click();
    await expect(bar).toBeHidden();
  });

  test("supprimer un brouillon -> corbeille, « Annuler » le restaure", async ({ page }) => {
    await page.goto("?demo=1#/mes-lv");
    await expect(page.getByRole("list", { name: "Lettres à signer" }).getByRole("listitem").first()).toBeVisible();
    const before = await page.getByRole("list", { name: "Lettres à signer" }).getByRole("listitem").count();
    const draft = page.getByRole("listitem").filter({ hasText: "Brouillon" }).first();
    await draft.getByRole("checkbox").click();
    await page.getByRole("region", { name: "Sélection" }).getByRole("button", { name: "Supprimer la sélection" }).click();
    const sheet = page.getByRole("dialog");
    await expect(sheet).toContainText("1 brouillon → corbeille");
    await sheet.getByRole("button", { name: "Supprimer" }).click();
    await expect(page.getByText("1 brouillon mis à la corbeille.")).toBeVisible();
    await expect(page.getByRole("list", { name: "Lettres à signer" }).getByRole("listitem")).toHaveCount(before - 1);
    await page.getByRole("button", { name: "Annuler" }).click();
    await expect(page.getByRole("list", { name: "Lettres à signer" }).getByRole("listitem")).toHaveCount(before);
  });

  test("lettre numérotée : annulation avec motif (jamais effacée)", async ({ page }) => {
    await page.goto("?demo=1#/mes-lv");
    const numbered = page.getByRole("listitem").filter({ hasText: /KER-/ }).first();
    await numbered.getByRole("checkbox").click();
    await page.getByRole("button", { name: "Supprimer la sélection" }).click();
    const sheet = page.getByRole("dialog");
    await expect(sheet).toContainText("1 lettre → annulée");
    await expect(sheet.getByRole("button", { name: "Doublon" })).toHaveAttribute("aria-pressed", "true");
    await sheet.getByRole("button", { name: "Erreur" }).click();
    await sheet.getByRole("button", { name: "Annuler la lettre" }).click();
    await expect(page.getByText("1 lettre annulée.")).toBeVisible();
  });

  test("PDF : visionneuse intégrée", async ({ page, isMobile }) => {
    await page.goto("?demo=1#/mes-lv");
    const row = page.getByRole("list", { name: "Lettres à signer" }).getByRole("listitem").first();
    if (isMobile) {
      await row.getByRole("button", { name: /^Actions/ }).click();
      await page.getByRole("menuitem", { name: "Exporter en PDF" }).click();
    } else {
      await row.hover();
      await row.getByRole("button", { name: /^PDF/ }).click();
    }
    await expect(page.getByRole("dialog")).toContainText("lettre-de-voiture");
    // pages rendues par pdf.js (canvas), jamais de nouvel onglet
    await expect(page.getByRole("img", { name: /^Page 1 sur \d+$/ })).toBeVisible();
  });

  test("glisser une ligne vers la gauche révèle Signer / PDF / Corbeille (tactile)", async ({ page, isMobile }) => {
    test.skip(!isMobile, "geste tactile");
    await page.goto("?demo=1#/mes-lv");
    const row = page.getByRole("listitem").filter({ hasText: "Brouillon" }).first();
    const box = (await row.boundingBox())!;
    const y = box.y + box.height / 2;
    await page.mouse.move(box.x + box.width * 0.6, y);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.6 - 180, y, { steps: 12 });
    await page.mouse.up();
    await expect(row.getByRole("button", { name: "Corbeille" })).toBeVisible();
    await row.getByRole("button", { name: "Corbeille" }).click();
    await expect(page.getByRole("dialog")).toContainText("brouillon → corbeille");
  });

  for (const theme of ["clair", "sombre"] as const) {
    test(`axe Mes lettres (${theme})`, async ({ page }) => {
      await page.goto(`?demo=1&theme=${theme}#/mes-lv`);
      await expect(page.getByRole("list", { name: "Lettres à signer" })).toBeVisible();
      await page.getByRole("checkbox", { name: /^Sélectionner/ }).first().click();
      await page.waitForTimeout(300);
      await expectNoAxeViolations(page);
    });
  }
});
