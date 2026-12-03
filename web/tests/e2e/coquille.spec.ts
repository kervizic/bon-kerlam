import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const DEMO = "?demo=1";

/**
 * Exceptions ciblées, documentées :
 * - logo KERLAM : WCAG 1.4.3 exempte les logotypes, et ses couleurs (#808080 /
 *   #FD8008) sont imposées par la charte ;
 * - règle `list` sur le <ul> du menu latéral @fluid : le composant (non modifiable,
 *   cf. skill fluid-functionalism) y place ses calques de survol en <div>. À
 *   remonter au registre ; les entrées restent des <li> lus correctement.
 */
async function axe(page: Page) {
  // cast : @axe-core/playwright embarque ses propres types de Page
  const { violations: all } = await new AxeBuilder({ page } as unknown as ConstructorParameters<typeof AxeBuilder>[0])
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .exclude("[data-logo]")
    .analyze();
  const violations = all
    .map((v) => ({
      ...v,
      nodes: v.id === "list" ? v.nodes.filter((n) => !n.html.includes('data-sidebar="menu"')) : v.nodes,
    }))
    .filter((v) => v.nodes.length > 0);
  expect(
    violations.map((v) => `${v.id}: ${v.nodes.map((n) => `${n.target.join(" ")} ${n.failureSummary ?? ""}`).join(" | ")}`),
  ).toEqual([]);
}

test.describe("coquille (mode démo)", () => {
  test("accueil chauffeur, puis bascule Bureau", async ({ page, isMobile }) => {
    await page.goto(`${DEMO}`);
    await expect(page).toHaveURL(/#\/mes-lv$/);
    await expect(page.getByRole("heading", { level: 1, name: "Mes lettres de voiture" })).toBeVisible();
    if (isMobile) {
      await page.getByRole("navigation", { name: "Navigation rapide" }).getByRole("tab", { name: "Plus" }).click();
    }
    await page.getByRole("tab", { name: "Bureau" }).click();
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

  test("thème Auto / Clair / Sombre : appliqué, mémorisé, rechargé sans perte", async ({ page, isMobile }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto(`${DEMO}#/dashboard`);
    const html = page.locator("html");
    await expect(html).not.toHaveAttribute("data-theme", /.+/);
    if (isMobile) await page.getByRole("tab", { name: "Plus" }).click();
    await page.getByRole("button", { name: /^Thème/ }).click();
    await page.getByRole("menuitemradio", { name: "Sombre" }).click();
    await expect(html).toHaveAttribute("data-theme", "sombre");
    const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(bg).toBe("rgb(27, 27, 26)");
    await page.reload();
    await expect(html).toHaveAttribute("data-theme", "sombre");
    // Auto suit le système
    if (isMobile) await page.getByRole("tab", { name: "Plus" }).click();
    await page.getByRole("button", { name: /^Thème/ }).click();
    await page.getByRole("menuitemradio", { name: "Auto (système)" }).click();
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
      await page.goto(`${DEMO}&theme=${theme}&etat=erreur#/clients`);
      await expect(page.getByRole("alert")).toBeVisible();
      await axe(page);
    });
  }
});
