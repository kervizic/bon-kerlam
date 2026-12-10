import { expect, test } from "@playwright/test";
import { expectNoAxeViolations } from "./helpers/axe";
import { glisserAGauche } from "./helpers/glisser";
import { etatsLettres } from "./helpers/screens";

test.describe("Mes lettres (mode démo)", () => {
  test("liste à signer, filtres, ouverture d'une lettre", async ({ page }) => {
    await page.goto("?demo=1#/mes-lv");
    const list = page.getByRole("list", { name: "Lettres à signer" });
    await expect(list.getByRole("listitem").first()).toBeVisible();
    await etatsLettres(page, ["Signées"]);
    await expect(page.getByRole("list", { name: "Lettres signées" }).getByRole("listitem")).toHaveCount(1);
    await expect(page.getByRole("button", { name: "Corbeille" })).toHaveCount(0);
    await etatsLettres(page, ["Annulées"]);
    await expect(page.getByRole("heading", { name: "Aucune lettre annulée" })).toBeVisible();
    await etatsLettres(page, ["À signer"]);
    await list.getByRole("listitem").first().getByRole("button", { name: /^(KER-|Bon du)/ }).click();
    await expect(page).toHaveURL(/#\/today$/);
  });

  test("sélection : barre Signer / PDF / Supprimer, tout sélectionner", async ({ page }) => {
    await page.goto("?demo=1#/mes-lv");
    const boxes = page.getByRole("checkbox", { name: /^Sélectionner/ });
    await boxes.first().click();
    const bar = page.getByRole("region", { name: "Sélection" });
    await expect(bar.getByRole("button", { name: "Signer 1 lettre" })).toHaveText("Signer 1");
    await expect(bar.getByRole("button", { name: "Exporter en PDF" })).toBeVisible();
    await page.getByRole("checkbox", { name: "Tout sélectionner" }).click();
    await expect(bar.getByRole("button", { name: /^Signer \d+ lettres$/ })).toBeVisible();
    await expect(bar.getByRole("button", { name: "Exporter en PDF" })).toBeHidden();
    await page.getByRole("checkbox", { name: "Tout sélectionner" }).click();
    // Barre DANS la page, toujours présente (rien de flottant, Manu 08/12/2026) : actions inactives.
    await expect(bar.getByRole("button", { name: "Signer" })).toBeDisabled();
    await expect(bar.getByRole("button", { name: "Annuler la sélection" })).toBeDisabled();
  });

  test("annuler une lettre : motif facultatif en texte, puis visible dans « Annulées » (jamais effacée)", async ({ page }) => {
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
    // Manu 09/12/2026 : plus de Doublon / Erreur / Autre, un seul motif facultatif en texte.
    await expect(sheet.getByRole("radio")).toHaveCount(0);
    await expect(sheet.getByText(/^(Doublon|Erreur)$/)).toHaveCount(0);
    await sheet.getByLabel("Motif (facultatif)").fill("mauvais client");
    await expectNoAxeViolations(page);
    await sheet.getByRole("button", { name: "Annuler la lettre" }).click();
    await expect(page.getByText("1 lettre annulée.")).toBeVisible();
    await expect(list.getByRole("listitem")).toHaveCount(before - 1);
    await etatsLettres(page, ["Annulées"]);
    const annulee = page.getByRole("list", { name: "Lettres annulées" }).getByRole("listitem").filter({ hasText: numero });
    await expect(annulee).toContainText("Annulée : mauvais client");
    // Ouverte depuis « Annulées » : lecture seule, motif rappelé.
    await annulee.getByRole("button").click();
    await expect(page.getByText(/Lettre annulée \(mauvais client\)/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Signer" })).toHaveCount(0);
  });

  test("PDF : visionneuse intégrée", async ({ page, isMobile }) => {
    await page.goto("?demo=1#/mes-lv");
    const row = page.getByRole("list", { name: "Lettres à signer" }).getByRole("listitem").first();
    if (isMobile) {
      // Téléphone : glisser la ligne (plus de « ⋮ », Manu 08/12/2026).
      await glisserAGauche(page, row);
      await row.locator('[data-action="pdf"]').click();
    } else {
      await row.hover();
      await row.getByRole("button", { name: /^Exporter en PDF/ }).click();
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
    await glisserAGauche(page, row);
    await expect(row.locator('[data-action="annuler"]')).toBeVisible();
    await row.locator('[data-action="annuler"]').click();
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

  test("filtre des états : « À signer » à la première ouverture, choix multiples, libellé, au moins un, mémoire", async ({ page }) => {
    await page.goto("?demo=1#/mes-lv");
    const champ = page.getByRole("button", { name: /^États affichés : / });
    await expect(champ).toHaveAccessibleName("États affichés : À signer");
    await expect(champ).toHaveText("À signer");
    await expect(page.getByRole("group", { name: "États affichés" })).toHaveCount(0); // plus d'interrupteurs
    await champ.click();
    const panneau = page.getByRole("dialog", { name: "États affichés" });
    // Panneau ouvert : le champ est hors de l'arbre accessible (modale) ; son texte se lit au sélecteur.
    const texte = page.locator('button[aria-haspopup="dialog"][aria-label^="États affichés"]');
    const c = (n: string) => panneau.getByRole("checkbox", { name: n, exact: true });
    await expect(c("À signer")).toHaveAttribute("aria-checked", "true");
    await expect(c("Signées")).toHaveAttribute("aria-checked", "false");
    await expect(c("Annulées")).toHaveAttribute("aria-checked", "false");
    // Au moins un choix : la dernière case cochée est inactive.
    await expect(c("À signer")).toBeDisabled();
    await c("Signées").click();
    await expect(texte).toHaveText("À signer, Signées");
    await c("Annulées").click();
    await expect(texte).toHaveText("Toutes");
    await c("À signer").click();
    await expect(texte).toHaveText("Signées, Annulées");
    await c("Annulées").click();
    await expect(texte).toHaveText("Signées");
    await expect(c("Signées")).toBeDisabled();
    await page.keyboard.press("Escape");
    // Mélange : chaque ligne dit son état ; la case n'existe que sur les lettres à signer.
    const liste = page.getByRole("list", { name: "Lettres" });
    await expect(liste.getByRole("listitem").filter({ hasText: "Signée" }).first()).toBeVisible();
    // Mémorisé sur l'appareil (par compte) : repris à la réouverture.
    await page.reload();
    await expect(page.getByRole("button", { name: /^États affichés : / })).toHaveText("Signées");
    await expectNoAxeViolations(page);
  });

  test("filtre : une lettre cochée qui sort de la liste est décochée", async ({ page }) => {
    await page.goto("?demo=1#/mes-lv");
    await etatsLettres(page, ["À signer", "Signées"]);
    await page.getByRole("listitem").filter({ hasText: "KER-03042" }).getByRole("checkbox").click();
    const barre = page.getByRole("region", { name: "Sélection" });
    await expect(barre.getByRole("button", { name: /^Signer 1 lettre$/ })).toBeVisible();
    await etatsLettres(page, ["Signées"]);
    await expect(barre.getByRole("button", { name: /^Signer \d/ })).toHaveCount(0);
    await etatsLettres(page, ["À signer"]);
    await expect(page.getByRole("listitem").filter({ hasText: "KER-03042" }).getByRole("checkbox")).not.toBeChecked();
  });
});
