import { expect, test } from "@playwright/test";
import { expectNoAxeViolations as axe } from "./helpers/axe";

const DEMO = "?demo=1";

test.describe("coquille (mode démo)", () => {
  test("accueil chauffeur, puis bascule Bureau", async ({ page, isMobile }) => {
    await page.goto(`${DEMO}`);
    // Première ouverture : Bon (Manu 09/12/2026).
    await expect(page).toHaveURL(/#\/today$/);
    void isMobile; // la bascule est dans l'en-tête (mobile) ou le menu de gauche (ordinateur)
    await page.getByRole("tablist", { name: "Changer de vue" }).getByRole("tab", { name: "Bureau" }).click();
    // Menu du bureau (Manu 09/12/2026) : Lettres à la première ouverture.
    await expect(page).toHaveURL(/#\/lv$/);
    await expect(page.getByRole("heading", { level: 1, name: "Lettres de voiture" })).toBeVisible();
  });

  test("navigation vers chaque menu du bureau", async ({ page, isMobile }) => {
    await page.goto(`${DEMO}#/lv`);
    for (const name of ["Clients", "Entreprise", "Réglages", "Lettres"]) {
      if (isMobile) await page.getByRole("navigation", { name: "Navigation rapide" }).getByRole("tab", { name, exact: true }).click();
      else await page.getByRole("navigation", { name: "Menus bureau" }).getByRole("link", { name, exact: true }).click();
      await expect(page.getByRole("heading", { level: 1, name: name === "Lettres" ? "Lettres de voiture" : name })).toBeVisible();
      // Une seule entrée active dans le menu (la barre du bas a son propre repère).
      if (!isMobile) await expect(page.locator('[aria-current="page"]:not(nav[aria-label="Navigation rapide"] *)')).toHaveCount(1);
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

  test("vue Bureau : plus de titre visible sur Lettres, Clients, Entreprise, Réglages (lecteurs d'écran seulement) ; Documents le garde", async ({ page }) => {
    // Manu 10/12/2026 : « Eneleve le titre de la page aussi come entreprise !! c'est inutile le menu est deja affiché !! »
    for (const [url, titre] of [["lv", "Lettres de voiture"], ["clients", "Clients"], ["entreprise", "Entreprise"], ["reglages", "Réglages"]] as const) {
      await page.goto(`${DEMO}#/${url}`);
      const h1 = page.getByRole("heading", { level: 1, name: titre });
      await expect(h1).toBeAttached();
      await expect(h1).toHaveClass(/sr-only/);
    }
    await page.goto(`${DEMO}#/mes-documents`);
    const h1 = page.getByRole("heading", { level: 1, name: "Documents" });
    await expect(h1).toBeVisible();
    expect((await h1.boundingBox())!.width).toBeGreaterThan(40);
  });

  test("barre du bas bureau : Lettres, Clients, Entreprise, Réglages, sans « Plus »", async ({ page, isMobile }) => {
    test.skip(!isMobile, "mobile");
    await page.goto(`${DEMO}#/lv`);
    const bar = page.getByRole("navigation", { name: "Navigation rapide" });
    await expect(bar.getByRole("tab")).toHaveCount(4);
    for (const n of ["Lettres", "Clients", "Entreprise", "Réglages"]) await expect(bar.getByRole("tab", { name: n, exact: true })).toHaveCount(1);
    await expect(bar.getByRole("tab", { name: "Plus" })).toHaveCount(0);
    await bar.getByRole("tab", { name: "Entreprise", exact: true }).click();
    await expect(page).toHaveURL(/#\/entreprise$/);
    await expect(bar.getByRole("tab", { name: "Entreprise" })).toHaveAttribute("aria-selected", "true");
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
    await page.goto(`${DEMO}#/lv`);
    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: "Aller au contenu" });
    await expect(skip).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("#main")).toBeFocused();
    // Retour au menu : on atteint les liens au clavier et Entrée navigue.
    const menus = page.getByRole("navigation", { name: "Menus bureau" });
    await menus.getByRole("link", { name: "Clients", exact: true }).focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/#\/clients$/);
    await expect(menus.getByRole("link", { name: "Clients", exact: true })).toHaveAttribute("aria-current", "page");
  });

  for (const theme of ["clair", "sombre"] as const) {
    test(`axe : aucune violation WCAG A/AA (${theme})`, async ({ page }) => {
      await page.goto(`${DEMO}&theme=${theme}#/lv`);
      await expect(page.getByRole("heading", { level: 1, name: "Lettres de voiture" })).toBeVisible();
      await page.waitForTimeout(400); // fin des fondus d'entrée
      await axe(page);
      await page.goto(`${DEMO}&theme=${theme}&etat=erreur#/camions`);
      await expect(page.getByRole("alert").first()).toBeVisible();
      await axe(page);
    });
  }
});
