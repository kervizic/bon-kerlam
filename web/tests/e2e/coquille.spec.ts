import { expect, test } from "@playwright/test";
import { expectNoAxeViolations as axe } from "./helpers/axe";

const DEMO = "?demo=1";

test.describe("coquille (mode démo)", () => {
  test("accueil chauffeur, puis bascule Bureau", async ({ page, isMobile }) => {
    await page.goto(`${DEMO}`);
    await expect(page).toHaveURL(/#\/mes-lv$/);
    await expect(page.getByRole("heading", { level: 1, name: "Mes lettres de voiture" })).toBeVisible();
    void isMobile; // la bascule est dans l'en-tête (mobile) ou le menu de gauche (ordinateur)
    await page.getByRole("tablist", { name: "Changer de vue" }).getByRole("tab", { name: "Bureau" }).click();
    await expect(page).toHaveURL(/#\/dashboard$/);
    await expect(page.getByRole("heading", { level: 1, name: "Tableau de bord" })).toBeVisible();
  });

  test("navigation vers chaque section bureau", async ({ page, isMobile }) => {
    await page.goto(`${DEMO}#/dashboard`);
    for (const name of ["Planning", "Clients", "Réglages"]) {
      if (isMobile) await page.getByRole("tab", { name: "Plus" }).click();
      await page.getByRole("link", { name, exact: true }).click();
      await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
      await expect(page.locator('[aria-current="page"]')).toHaveCount(1);
    }
  });

  test("barre du bas : mobile seulement", async ({ page, isMobile }) => {
    await page.goto(`${DEMO}#/today`);
    const bar = page.getByRole("navigation", { name: "Navigation rapide" });
    if (isMobile) {
      await expect(bar).toBeVisible();
      await bar.getByRole("tab", { name: "Lettres" }).click();
      await expect(page).toHaveURL(/#\/mes-lv$/);
    } else {
      await expect(bar).toBeHidden();
    }
  });

  test("thème Auto / Clair / Sombre (Réglages) : appliqué, mémorisé, suit le système", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto(`${DEMO}#/reglages`);
    const html = page.locator("html");
    await expect(html).not.toHaveAttribute("data-theme", /.+/);
    await page.getByRole("radio", { name: "Sombre" }).click();
    await expect(html).toHaveAttribute("data-theme", "sombre");
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe("rgb(27, 27, 26)");
    await page.reload();
    await expect(html).toHaveAttribute("data-theme", "sombre");
    await page.getByRole("radio", { name: "Auto (système)" }).click();
    await expect(html).not.toHaveAttribute("data-theme", /.+/);
    await page.emulateMedia({ colorScheme: "dark" });
    await expect.poll(() => page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe("rgb(27, 27, 26)");
  });

  test("navigation clavier : lien d'évitement puis menu", async ({ page, isMobile }) => {
    test.skip(isMobile, "clavier vérifié sur ordinateur");
    await page.goto(`${DEMO}#/dashboard`);
    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: "Aller au contenu" });
    await expect(skip).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("#main")).toBeFocused();
    // Retour au menu : on atteint les liens au clavier et Entrée navigue.
    await page.getByRole("link", { name: "Clients", exact: true }).focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/#\/clients$/);
    await expect(page.getByRole("link", { name: "Clients", exact: true })).toHaveAttribute("aria-current", "page");
  });

  for (const theme of ["clair", "sombre"] as const) {
    test(`axe : aucune violation WCAG A/AA (${theme})`, async ({ page }) => {
      await page.goto(`${DEMO}&theme=${theme}#/dashboard`);
      await expect(page.getByRole("heading", { level: 1, name: "Tableau de bord" })).toBeVisible();
      await page.waitForTimeout(400); // fin des fondus d'entrée
      await axe(page);
      await page.goto(`${DEMO}&theme=${theme}&etat=erreur#/camions`);
      await expect(page.getByRole("alert")).toBeVisible();
      await axe(page);
    });
  }
});

test.describe("menu « Plus » (mobile)", () => {
  for (const theme of ["clair", "sombre"] as const) {
    test(`Drawer : une seule entrée active, déconnexion, axe (${theme})`, async ({ page, isMobile }) => {
      test.skip(!isMobile, "menu mobile");
      await page.goto(`?demo=1&theme=${theme}#/clients`);
      await page.getByRole("tab", { name: "Plus" }).click();
      const menu = page.getByRole("navigation", { name: "Toutes les sections" });
      await expect(menu).toBeVisible();
      await expect(menu.locator('[aria-current="page"]')).toHaveCount(1);
      await expect(page.getByRole("dialog").getByRole("button", { name: "Se déconnecter" })).toBeVisible();
      await page.waitForTimeout(400);
      await axe(page);
    });
  }
});
