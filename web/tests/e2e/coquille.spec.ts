import { expect, test } from "@playwright/test";
import { expectNoAxeViolations as axe } from "./helpers/axe";

const DEMO = "?demo=1";

test.describe("coquille (mode démo)", () => {
  test("accueil chauffeur, puis bascule Bureau", async ({ page, isMobile }) => {
    await page.goto(`${DEMO}`);
    await expect(page).toHaveURL(/#\/mes-lv$/);
    await expect(page.getByRole("heading", { level: 1, name: "Liste", exact: true })).toBeVisible();
    void isMobile; // la bascule est dans l'en-tête (mobile) ou le menu de gauche (ordinateur)
    await page.getByRole("tablist", { name: "Changer de vue" }).getByRole("tab", { name: "Bureau" }).click();
    await expect(page).toHaveURL(/#\/dashboard$/);
    await expect(page.getByRole("heading", { level: 1, name: "Tableau de bord" })).toBeVisible();
  });

  test("navigation vers chaque section bureau", async ({ page, isMobile }) => {
    await page.goto(`${DEMO}#/dashboard`);
    for (const name of ["Planning", "Clients", "Réglages"]) {
      if (isMobile) await page.getByRole("tab", { name: "Plus", exact: true }).click();
      await page.getByRole("link", { name, exact: true }).click();
      await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
      // Une seule entrée active dans le menu (la barre du bas a son propre repère).
      await expect(page.locator('[aria-current="page"]:not(nav[aria-label="Navigation rapide"] *)')).toHaveCount(1);
    }
  });

  test("barre du bas : mobile seulement ; chauffeur = Bon, Liste, Documents, Réglages, sans « … »", async ({ page, isMobile }) => {
    await page.goto(`${DEMO}#/today`);
    const bar = page.getByRole("navigation", { name: "Navigation rapide" });
    if (!isMobile) {
      await expect(bar).toBeHidden();
      return;
    }
    await expect(bar).toBeVisible();
    // Manu 08/12/2026 : plus d'onglet « … » côté chauffeur, Documents dans la barre.
    const onglets = bar.getByRole("tab");
    await expect(onglets).toHaveCount(4);
    for (const n of ["Bon", "Liste", "Documents", "Réglages"]) await expect(bar.getByRole("tab", { name: n, exact: true })).toHaveCount(1);
    await expect(bar.getByRole("tab", { name: "Plus" })).toHaveCount(0);
    for (const [name, url, titre] of [
      ["Liste", "mes-lv", "Liste"],
      ["Documents", "mes-documents", "Documents"],
      ["Réglages", "reglages", "Réglages"],
      ["Bon", "today", /^Bon\b/],
    ] as const) {
      await bar.getByRole("tab", { name, exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`#/${url}$`));
      // Titre gardé pour les lecteurs d'écran, masqué à l'œil (Manu 08/12/2026).
      await expect(page.getByRole("heading", { level: 1, name: titre })).toHaveCount(1);
      // Modèle de Manu : actif = icône + libellé sur une ligne ; inactifs = icône seule.
      const actif = bar.getByRole("tab", { selected: true });
      await expect(actif).toContainText(name);
      await expect(bar.getByRole("tab", { selected: false }).filter({ hasText: /\S/ })).toHaveCount(0);
    }
    // Icône plus grande que le texte ; texte du bas = texte de « Chauffeur » en haut.
    const tailles = await page.evaluate(() => {
      const t = document.querySelector('nav[aria-label="Navigation rapide"] [role="tab"][aria-selected="true"]')!;
      const h = document.querySelector('header [data-mode-switch] [role="tab"][aria-selected="true"]')!;
      const px = (el: Element | null) => (el ? getComputedStyle(el).fontSize : "");
      return {
        iconeBas: t.querySelector("svg")!.getBoundingClientRect().width,
        iconeHaut: h.querySelector("svg")!.getBoundingClientRect().width,
        texteBas: px(t.querySelector("span span:last-child")),
        texteHaut: px(h.querySelector("span span:last-child")),
      };
    });
    expect(tailles).toEqual({ iconeBas: 24, iconeHaut: 24, texteBas: "16px", texteHaut: "16px" });
    await expect(bar.getByText(/Aujourd'hui|Mes lettres|Plus/)).toHaveCount(0);
  });

  test("vue Bureau : Réglages et Documents (par « Plus ») gardent leur titre visible", async ({ page }) => {
    await page.goto(`${DEMO}#/dashboard`);
    for (const [url, titre] of [["reglages", "Réglages"], ["mes-documents", "Documents"]] as const) {
      await page.goto(`${DEMO}#/${url}`);
      const h1 = page.getByRole("heading", { level: 1, name: titre });
      await expect(h1).toBeVisible();
      expect((await h1.boundingBox())!.width).toBeGreaterThan(40);
    }
  });

  test("barre du bas bureau : 3 raccourcis + « Plus » (menu complet conservé)", async ({ page, isMobile }) => {
    test.skip(!isMobile, "mobile");
    await page.goto(`${DEMO}#/dashboard`);
    const bar = page.getByRole("navigation", { name: "Navigation rapide" });
    for (const n of ["Tableau", "Lettres", "Planning", "Plus"]) await expect(bar.getByRole("tab", { name: n, exact: true })).toHaveCount(1);
    await bar.getByRole("tab", { name: "Lettres", exact: true }).click();
    await expect(page).toHaveURL(/#\/lv$/);
    await bar.getByRole("tab", { name: "Plus", exact: true }).click();
    const menu = page.getByRole("navigation", { name: "Toutes les sections" });
    await menu.getByRole("link", { name: "Documents" }).click();
    await expect(page).toHaveURL(/#\/mes-documents$/);
    // Section du menu : « Plus » marqué actif.
    await expect(bar.getByRole("tab", { name: "Plus" })).toHaveAttribute("aria-selected", "true");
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
      await page.getByRole("tab", { name: "Plus", exact: true }).click();
      const menu = page.getByRole("navigation", { name: "Toutes les sections" });
      await expect(menu).toBeVisible();
      await expect(menu.locator('[aria-current="page"]')).toHaveCount(1);
      await expect(page.getByRole("dialog").getByRole("button", { name: "Se déconnecter" })).toBeVisible();
      await page.waitForTimeout(400);
      await axe(page);
    });
  }
});
