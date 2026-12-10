import { expect, test } from "@playwright/test";

test.describe("bascule Chauffeur / Bureau", () => {
  test("mobile : dans l'en-tête, actif = icône + texte, inactif = icône seule, 360 px sans débordement", async ({ page, isMobile }) => {
    test.skip(!isMobile, "mobile");
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto("?demo=1#/lv");
    const header = page.locator("header").first();
    const sw = header.getByRole("tablist", { name: "Changer de vue" });
    await expect(sw).toBeVisible();
    await expect(sw.getByRole("tab", { name: "Bureau" })).toHaveAttribute("aria-selected", "true");
    await expect(sw.getByRole("tab", { name: "Chauffeur" })).toHaveAttribute("aria-selected", "false");
    const box = await sw.getByRole("tab", { name: "Chauffeur" }).boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(44);
    expect(await header.evaluate((h) => h.scrollWidth <= h.clientWidth)).toBe(true);
    await sw.getByRole("tab", { name: "Chauffeur" }).click();
    await expect(page).toHaveURL(/#\/mes-lv$/);
    await expect(sw.getByRole("tab", { name: "Chauffeur" })).toHaveAttribute("aria-selected", "true");
    // Plus de menu « … » ni côté chauffeur (Manu 08/12/2026) ni côté bureau (Manu 09/12/2026).
    await expect(page.getByRole("tab", { name: "Plus", exact: true })).toHaveCount(0);
    await sw.getByRole("tab", { name: "Bureau" }).click();
    await expect(page).toHaveURL(/#\/lv$/);
    await expect(page.getByRole("tab", { name: "Plus", exact: true })).toHaveCount(0);
  });

  test("ordinateur : même bascule, en haut à droite (Manu 09/12/2026)", async ({ page, isMobile }) => {
    test.skip(isMobile, "ordinateur");
    await page.goto("?demo=1#/lv");
    const sw = page.getByRole("tablist", { name: "Changer de vue" });
    await expect(sw.getByRole("tab", { name: "Bureau" })).toHaveAttribute("aria-selected", "true");
    await sw.getByRole("tab", { name: "Chauffeur" }).click();
    await expect(page).toHaveURL(/#\/mes-lv$/);
  });

  test("compte chauffeur seul : pas de bascule", async ({ page }) => {
    await page.goto("?demo=1&role=chauffeur#/mes-lv");
    await expect(page.getByRole("tablist", { name: "Changer de vue" })).toHaveCount(0);
  });
});
