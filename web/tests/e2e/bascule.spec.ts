import { expect, test } from "@playwright/test";

test.describe("bascule Chauffeur / Bureau", () => {
  test("mobile : dans l'en-tête, actif = icône + texte, inactif = icône seule, 360 px sans débordement", async ({ page, isMobile }) => {
    test.skip(!isMobile, "mobile");
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto("?demo=1#/dashboard");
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
    // Chauffeur : plus de menu « … » (Manu 08/12/2026) ; bureau : le menu ne contient pas la bascule.
    await expect(page.getByRole("button", { name: "Plus", exact: true })).toHaveCount(0);
    await sw.getByRole("tab", { name: "Bureau" }).click();
    await page.getByRole("button", { name: "Plus", exact: true }).click();
    await expect(page.getByRole("dialog").getByRole("tablist", { name: "Changer de vue" })).toHaveCount(0);
  });

  test("ordinateur : même bascule dans le menu de gauche", async ({ page, isMobile }) => {
    test.skip(isMobile, "ordinateur");
    await page.goto("?demo=1#/dashboard");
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
