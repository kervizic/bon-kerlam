import { expect, test } from "@playwright/test";
import { expectNoAxeViolations } from "./helpers/axe";

test.describe("Mes lettres (mode démo)", () => {
  test("liste à signer, filtres, ouverture d'une lettre", async ({ page }) => {
    await page.goto("?demo=1#/mes-lv");
    const list = page.getByRole("list", { name: "Lettres à signer" });
    await expect(list.getByRole("listitem").first()).toBeVisible();
    await page.getByRole("tab", { name: "Signées" }).click();
    await expect(page.getByRole("list", { name: "Lettres signées" }).getByRole("listitem")).toHaveCount(1);
    // 0041 : plus de corbeille, un onglet « Annulées ».
    await expect(page.getByRole("tab", { name: "Corbeille" })).toHaveCount(0);
    await page.getByRole("tab", { name: "Annulées" }).click();
    await expect(page.getByRole("heading", { name: "Aucune lettre annulée" })).toBeVisible();
    await page.getByRole("tab", { name: "À signer" }).click();
    await list.getByRole("listitem").first().getByRole("button").filter({ hasText: /KER-|Bon du/ }).click();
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
    // Barre DANS la page, toujours présente (rien de flottant, Manu 08/12/2026) : actions inactives.
    await expect(bar).toContainText("Aucune lettre sélectionnée");
    await expect(bar.getByRole("button", { name: "Signer" })).toBeDisabled();
    await expect(bar.getByRole("button", { name: "Annuler la sélection" })).toBeDisabled();
  });

  test("annuler une lettre : motif + précision, puis visible dans « Annulées » (jamais effacée)", async ({ page }) => {
    await page.goto("?demo=1#/mes-lv");
    const list = page.getByRole("list", { name: "Lettres à signer" });
    await expect(list.getByRole("listitem").first()).toBeVisible();
    const before = await list.getByRole("listitem").count();
    const numbered = list.getByRole("listitem").filter({ hasText: /KER-/ }).first();
    const numero = (await numbered.textContent())?.match(/KER-\d{5}/)?.[0] ?? "";
    await numbered.getByRole("checkbox").click();
    await page.getByRole("region", { name: "Sélection" }).getByRole("button", { name: "Annuler la sélection" }).click();
    const sheet = page.getByRole("dialog", { name: `Annuler ${numero} ?` });
    await expect(sheet).toContainText("1 lettre sera annulée : numéro conservé, visible dans « Annulées ».");
    await expect(sheet.getByRole("radio", { name: "Doublon" })).toHaveAttribute("aria-checked", "true");
    await sheet.getByRole("radio", { name: "Erreur" }).click();
    await expect(sheet.getByRole("radio", { name: "Erreur" })).toHaveAttribute("aria-checked", "true");
    await sheet.getByLabel("Précision (facultatif)").fill("mauvais client");
    await expectNoAxeViolations(page);
    await sheet.getByRole("button", { name: "Annuler la lettre" }).click();
    await expect(page.getByText("1 lettre annulée.")).toBeVisible();
    await expect(list.getByRole("listitem")).toHaveCount(before - 1);
    await page.getByRole("tab", { name: "Annulées" }).click();
    const annulee = page.getByRole("list", { name: "Lettres annulées" }).getByRole("listitem").filter({ hasText: numero });
    await expect(annulee).toContainText("Annulée - Erreur : mauvais client");
    // Ouverte depuis « Annulées » : lecture seule, motif rappelé.
    await annulee.getByRole("button").click();
    await expect(page.getByText(/Lettre annulée \(Erreur : mauvais client\)/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Signer" })).toHaveCount(0);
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
    // Visionneuse unique (08/12/2026) : nom du fichier, pages PDF.js, jamais de nouvel onglet.
    await expect(page.getByTestId("viewer-filename")).toContainText("lettre-de-voiture");
    await expect(page.getByRole("dialog").getByRole("img", { name: /^Page 1 sur \d+$/ })).toBeVisible();
    await expect(page.getByRole("dialog").getByRole("button", { name: "Télécharger le document" })).toBeVisible();
  });

  test("glisser une ligne vers la gauche révèle Signer / PDF / Annuler (tactile)", async ({ page, isMobile }) => {
    test.skip(!isMobile, "geste tactile");
    await page.goto("?demo=1#/mes-lv");
    const row = page.getByRole("list", { name: "Lettres à signer" }).getByRole("listitem").filter({ hasText: /KER-/ }).first();
    const box = (await row.boundingBox())!;
    const y = box.y + box.height / 2;
    await page.mouse.move(box.x + box.width * 0.6, y);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.6 - 180, y, { steps: 12 });
    await page.mouse.up();
    await expect(row.getByRole("button", { name: "Annuler", exact: true })).toBeVisible();
    await row.getByRole("button", { name: "Annuler", exact: true }).click();
    await expect(page.getByRole("dialog")).toContainText("1 lettre sera annulée");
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
