import { expect, test } from "@playwright/test";
import { SCREENS, screenUrl } from "./helpers/screens";

/**
 * Règle de Manu (08/12/2026) : « tout reste dans la page, rien par-dessus tout ».
 * Seuls éléments fixes / collants admis : le bandeau du haut (en-tête), la
 * barre de navigation du bas (mobile), le menu de gauche (ordinateur), et ce
 * qui se superpose par nature : tiroirs, dialogues, menus, messages temporaires.
 */
const ECRANS = SCREENS.filter((s) => s.name !== "signature" && s.name !== "connexion");

for (const s of ECRANS) {
  test(`rien de flottant : ${s.name}`, async ({ page }) => {
    await page.goto(screenUrl(s, "clair"));
    await s.ready(page);
    await page.waitForTimeout(300);
    const flottants = await page.evaluate(() => {
      const admis = (el: Element) =>
        !!el.closest(
          'header, nav[aria-label="Navigation rapide"], [data-sidebar], [data-slot="sidebar"], [role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"], [role="tooltip"], [data-sonner-toaster], [data-radix-popper-content-wrapper], .sr-only',
        );
      const out: string[] = [];
      for (const el of document.body.querySelectorAll("*")) {
        const st = getComputedStyle(el);
        if (st.position !== "fixed" && st.position !== "sticky") continue;
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0 || st.visibility === "hidden" || st.display === "none") continue;
        if (admis(el)) continue;
        out.push(`${el.tagName.toLowerCase()}[${el.getAttribute("aria-label") ?? el.className.toString().slice(0, 60)}] ${st.position}`);
      }
      return out;
    });
    expect(flottants).toEqual([]);
  });
}
