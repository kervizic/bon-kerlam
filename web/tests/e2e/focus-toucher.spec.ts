import { expect, test, type Locator, type Page } from "@playwright/test";

/**
 * Manu 08/12/2026 (« des fois c'est entouré en orange, des fois non ») : l'anneau
 * de focus ne doit apparaître qu'au clavier, jamais après un toucher, et ne plus
 * être orange (contour orange = bouton principal). Projet iphone (WebKit) et mobile.
 */

/** Anneau visible sur l'élément actif : outline, anneau Tailwind ou anneau des onglets @fluid. */
async function anneauVisible(page: Page) {
  return page.evaluate(() => {
    const transparent = (c: string) => c === "transparent" || /rgba\(.*,\s*0\)$/.test(c);
    const a = document.activeElement as HTMLElement | null;
    if (!a || a === document.body) return false;
    const cs = getComputedStyle(a);
    const outline = cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0 && !transparent(cs.outlineColor);
    const ring = /\d+px \d+px 0px \d+px/.test(cs.boxShadow) && !cs.boxShadow.split(/,(?![^(]*\))/).every((s) => /rgba\([^)]*,\s*0\)|transparent/.test(s));
    const fluid = [...document.querySelectorAll<HTMLElement>('[role="tablist"] > div.pointer-events-none.z-20')].some(
      (el) => !transparent(getComputedStyle(el).borderTopColor) && el.parentElement?.contains(a),
    );
    return outline || ring || fluid;
  });
}

async function toucher(page: Page, cible: Locator) {
  const b = (await cible.boundingBox())!;
  await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  await page.waitForTimeout(400);
}

test.describe("anneau de focus : clavier seulement", () => {
  test("barre du bas, bascule de vue, onglets de liste : aucun contour après un toucher", async ({ page, isMobile }) => {
    test.skip(!isMobile, "toucher");
    await page.goto("?demo=1#/mes-lv");
    const bar = page.getByRole("navigation", { name: "Navigation rapide" });
    await bar.waitFor();
    for (const name of ["Bon", "Liste", "Documents", "Réglages", "Liste"]) {
      await toucher(page, bar.getByRole("tab", { name, exact: true }));
      expect(await anneauVisible(page), `après toucher sur ${name}`).toBe(false);
    }
    for (const name of ["Signées", "Annulées", "Signées", "Annulées"]) {
      await toucher(page, page.getByRole("button", { name: /^États affichés : / }));
      const panneau = page.getByRole("dialog", { name: "États affichés" });
      await toucher(page, panneau.getByRole("checkbox", { name, exact: true }));
      expect(await anneauVisible(page), `après toucher sur la case ${name}`).toBe(false);
      await page.keyboard.press("Escape");
      await panneau.waitFor({ state: "hidden" });
    }
    const vue = page.locator("header").getByRole("tablist", { name: "Changer de vue" });
    await toucher(page, vue.getByRole("tab", { name: "Bureau" }));
    expect(await anneauVisible(page), "après toucher sur Bureau").toBe(false);
    await toucher(page, vue.getByRole("tab", { name: "Chauffeur" }));
    expect(await anneauVisible(page), "après toucher sur Chauffeur").toBe(false);
  });

  test("au clavier (Tab), l'anneau est visible et n'est pas orange", async ({ page, isMobile, browserName }) => {
    test.skip(!isMobile, "même barre que le test au toucher");
    // Safari ne parcourt pas les liens avec Tab par défaut (réglage « Tab met en évidence ») : Chromium.
    test.skip(browserName === "webkit", "clavier : Chromium");
    await page.goto("?demo=1#/mes-lv");
    const bar = page.getByRole("navigation", { name: "Navigation rapide" });
    await toucher(page, bar.getByRole("tab", { name: "Liste", exact: true }));
    expect(await anneauVisible(page)).toBe(false);
    // Flèche depuis l'onglet touché : passage en mode clavier, l'anneau apparaît.
    await bar.getByRole("tab", { name: "Liste", exact: true }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(bar.getByRole("tab", { name: "Documents", exact: true })).toBeFocused();
    expect(await anneauVisible(page)).toBe(true);
    const couleur = await page.evaluate(() => getComputedStyle(document.querySelector('[role="tablist"] > div.pointer-events-none.z-20')!).borderTopColor);
    expect(couleur).not.toMatch(/rgb\((253, 128, 8|154, 74, 0|162, 80, 1)\)/);
    // Un toucher fait disparaître l'anneau.
    await toucher(page, bar.getByRole("tab", { name: "Réglages", exact: true }));
    expect(await anneauVisible(page)).toBe(false);
  });
});
