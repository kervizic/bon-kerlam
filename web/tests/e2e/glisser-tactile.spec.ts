import { expect, test, type Page } from "@playwright/test";
import { glisserAGauche } from "./helpers/glisser";
import { etatsLettres } from "./helpers/screens";

/**
 * Décision de Manu (08/12/2026) : plus de « ⋮ » ni de menu flottant dans les listes sur
 * téléphone ; les actions d'une ligne s'obtiennent en la glissant vers la gauche (comme la
 * bêta). Lettres chauffeur, lettres bureau, documents. Gestes tactiles (Chromium : vrais
 * événements tactiles ; WebKit : pointeur, même code côté appli).
 */
const aucunMenu = async (page: Page) => {
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(page.locator('[data-slot="popup-shield"]')).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Actions/ })).toHaveCount(0);
};

test.describe("listes : glisser vers la gauche, sans « ⋮ »", () => {
  test.beforeEach(({ isMobile }) => test.skip(!isMobile, "écran tactile"));

  test("lettres chauffeur : Signer / PDF / Annuler, une ligne ouverte à la fois, onglets toujours actifs", async ({ page }) => {
    await page.goto("?demo=1#/mes-lv");
    const liste = page.getByRole("list", { name: "Lettres à signer" });
    const l1 = liste.getByRole("listitem").filter({ hasText: "KER-03042" });
    const l2 = liste.getByRole("listitem").filter({ hasText: "KER-03041" });
    await aucunMenu(page);
    await glisserAGauche(page, l1);
    for (const a of ["signer", "pdf", "annuler"]) await expect(l1.locator(`[data-action="${a}"]`)).toBeInViewport();
    // Ordre Manu 09/12/2026 : poubelle, PDF, signer au bord droit ; icônes seules, nom accessible.
    const xs = await Promise.all(["annuler", "pdf", "signer"].map(async (a) => (await l1.locator(`[data-action="${a}"]`).boundingBox())!.x));
    expect(xs[0]).toBeLessThan(xs[1]!);
    expect(xs[1]).toBeLessThan(xs[2]!);
    for (const a of ["annuler", "pdf", "signer"]) {
      await expect(l1.locator(`[data-action="${a}"]`)).toHaveText("");
      expect((await l1.locator(`[data-action="${a}"]`).boundingBox())!.width).toBeGreaterThanOrEqual(48);
    }
    await expect(l1.locator('[data-action="annuler"]')).toHaveAttribute("aria-label", "Annuler la lettre KER-03042");
    await expect(page.getByRole("button", { name: "Aide : Actions des lettres" })).toBeVisible();
    // Une seule ligne ouverte : ouvrir l2 referme l1.
    await glisserAGauche(page, l2);
    await expect(l2.locator('[data-action="annuler"]')).toBeInViewport();
    await expect(l1).not.toHaveAttribute("data-ouvert");
    // Toucher la ligne ouverte la referme sans ouvrir la lettre.
    await l2.getByRole("button", { name: /^KER-03041/ }).tap();
    await expect(page).toHaveURL(/#\/mes-lv$/);
    await expect(l2).not.toHaveAttribute("data-ouvert");
    // Les onglets répondent toujours, rien ne reste par-dessus la page.
    await etatsLettres(page, ["Signées"], { tap: true });
    await expect(page.getByRole("list", { name: "Lettres signées" })).toBeVisible();
    await etatsLettres(page, ["À signer"], { tap: true });
    // Action révélée : Annuler ouvre la confirmation (motif).
    await glisserAGauche(page, l1);
    await l1.locator('[data-action="annuler"]').tap();
    await expect(page.getByRole("dialog")).toContainText("1 lettre sera annulée");
    await aucunMenu(page);
  });

  test("lettres chauffeur : la case à cocher ne lance pas le glisser, le défilement vertical reste libre", async ({ page }) => {
    await page.goto("?demo=1#/mes-lv");
    const l1 = page.getByRole("list", { name: "Lettres à signer" }).getByRole("listitem").filter({ hasText: "KER-03042" });
    await l1.getByRole("checkbox").tap();
    await expect(l1.getByRole("checkbox")).toBeChecked();
    await expect(l1).not.toHaveAttribute("data-ouvert");
  });

  test("lettres bureau (mobile) : même glisser, aucun menu", async ({ page }) => {
    await page.goto("?demo=1#/lv");
    const l = page.getByRole("listitem").filter({ hasText: "KER-03042" }).first();
    await l.waitFor();
    await aucunMenu(page);
    await glisserAGauche(page, l);
    await expect(l.locator('[data-action="pdf"]')).toBeInViewport();
    await etatsLettres(page, ["Annulées"], { tap: true });
    await etatsLettres(page, ["À signer"], { tap: true });
    await expect(page.getByRole("button", { name: "À signer", exact: true })).toHaveAttribute("aria-pressed", "true");
  });

  test("lettres bureau à 360 px : états et ⓘ sur une ligne, barre d'outils sur une ligne", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto("?demo=1#/lv");
    await page.getByText("KER-03042").first().waitFor();
    const centre = async (l: import("@playwright/test").Locator) => {
      const b = (await l.boundingBox())!;
      return Math.round(b.y + b.height / 2);
    };
    const c = await centre(page.getByRole("group", { name: "États affichés" }));
    expect(await centre(page.getByRole("button", { name: "Aide : Actions des lettres" }))).toBe(c);
    const bar = page.getByRole("region", { name: "Sélection" });
    await bar.getByRole("checkbox", { name: "Tout sélectionner" }).tap();
    const b = await centre(bar);
    for (const l of [bar.getByRole("checkbox", { name: "Tout sélectionner" }), bar.getByRole("searchbox", { name: "Rechercher une lettre" }), bar.getByRole("button", { name: "Annuler la sélection" }), bar.getByRole("button", { name: /^Signer \d+ lettres$/ })])
      expect(Math.abs((await centre(l)) - b)).toBeLessThanOrEqual(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  });

  test("documents : toucher = visionneuse ; glisser = Modifier puis Supprimer (rouge, à droite)", async ({ page }) => {
    await page.goto("?demo=1#/mes-documents");
    const ligne = page.getByRole("list", { name: "Documents" }).getByRole("listitem").filter({ hasText: "Permis" });
    await aucunMenu(page);
    await ligne.getByRole("button", { name: /^Voir Permis/ }).tap();
    await expect(page.getByRole("dialog")).toContainText("1 / 2");
    await page.getByRole("button", { name: "Fermer" }).tap();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await glisserAGauche(page, ligne);
    const modifier = ligne.locator('[data-action="modifier"]');
    const supprimer = ligne.locator('[data-action="supprimer"]');
    await expect(modifier).toBeInViewport();
    // Ordre Manu 09/12/2026 : supprimer, puis modifier au bord droit ; icônes seules.
    expect((await modifier.boundingBox())!.x).toBeGreaterThan((await supprimer.boundingBox())!.x);
    await expect(modifier).toHaveText("");
    await expect(modifier).toHaveAttribute("aria-label", "Modifier : Permis de conduire");
    await modifier.tap();
    await expect(page).toHaveURL(/#\/mes-documents\?doc=/);
    await expect(page.getByRole("heading", { level: 1, name: "Permis de conduire" })).toBeVisible();
    await page.goBack();
    await expect(page.getByRole("heading", { level: 1, name: "Documents" })).toBeVisible();
    await glisserAGauche(page, ligne);
    await ligne.locator('[data-action="supprimer"]').tap();
    await page.getByRole("alertdialog").getByRole("button", { name: "Supprimer" }).tap();
    await expect(ligne).toHaveCount(0);
  });

  test("lecteur d'écran : actions de la ligne atteignables sans geste", async ({ page }) => {
    await page.goto("?demo=1#/mes-documents");
    await expect(page.getByRole("button", { name: "Modifier : Permis de conduire" })).toBeAttached();
    await expect(page.getByRole("button", { name: "Supprimer : Permis de conduire" })).toBeAttached();
    await page.goto("?demo=1#/mes-lv");
    await expect(page.getByRole("button", { name: "Exporter en PDF KER-03042" })).toBeAttached();
  });
});

test.describe("indice du glisser (Manu 09/12/2026)", () => {
  test.beforeEach(({ isMobile }) => test.skip(!isMobile, "écran tactile"));

  test("sursaut à chaque ouverture tant qu'aucun glisser n'a réussi, plus jamais ensuite", async ({ page }) => {
    await page.addInitScript(() => ((window as { __indiceGlisser?: boolean }).__indiceGlisser = true));
    const premiere = () => page.getByRole("list", { name: "Lettres à signer" }).getByRole("listitem").first();
    await page.goto("?demo=1#/mes-lv");
    await expect(premiere()).toHaveAttribute("data-indice-joue", "true");
    // 2e ouverture sans glisser : rejoué.
    await page.goto("?demo=1#/mes-documents");
    await expect(page.getByRole("list", { name: "Documents" }).getByRole("listitem").first()).toHaveAttribute("data-indice-joue", "true");
    await page.goto("?demo=1#/mes-lv");
    await expect(premiere()).toHaveAttribute("data-indice-joue", "true");
    // Un glisser réussi (sur n'importe quelle ligne) : plus jamais.
    await page.waitForTimeout(1500);
    await glisserAGauche(page, page.getByRole("list", { name: "Lettres à signer" }).getByRole("listitem").nth(1));
    expect(await page.evaluate(() => localStorage.getItem("kerlam.glisser-reussi"))).toBe("1");
    await page.goto("?demo=1#/mes-documents");
    await page.goto("?demo=1#/mes-lv");
    await premiere().waitFor();
    await page.waitForTimeout(1500);
    await expect(premiere()).not.toHaveAttribute("data-indice-joue");
  });
});
