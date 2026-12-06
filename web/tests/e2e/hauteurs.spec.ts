import { expect, test, type Page } from "@playwright/test";
import { SCREENS, screenUrl } from "./helpers/screens";

/**
 * Hauteur uniforme 48 px (Manu 06/12/2026) : boutons, champs, listes, onglets,
 * hors tableaux et hors lignes de menus. Et aucun débordement horizontal à 360 px.
 */
const CONTROLS = [
  "button",
  "a.isolate",
  "input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=hidden])",
  "select",
  "[role=tab]",
  "div:has(> input[role=combobox])",
].join(",");

async function offenders(page: Page) {
  return page.evaluate((sel) => {
    const out: string[] = [];
    for (const el of Array.from(document.querySelectorAll<HTMLElement>(sel))) {
      if (el.closest("table, [role=menu], [role=listbox], [role=option], [role=dialog] [data-slot=calendar], .sr-only, [aria-hidden=true]")) continue;
      // Aide ⓘ : icône de 20 px, zone tactile de 48 × 48 portée par un pseudo-élément.
      if (el.matches("[data-hit-area='48']")) continue;
      // Pièces internes du Combobox (champ, effacer, ouvrir) : c'est son cadre qui mesure 48 px.
      if (el.matches("input[role=combobox]") || (el.tagName !== "DIV" && el.parentElement?.querySelector(":scope > input[role=combobox]"))) continue;
      if (el.getAttribute("role") === "checkbox" || el.getAttribute("role") === "switch" || el.getAttribute("role") === "radio") continue;
      const r = el.getBoundingClientRect();
      const st = getComputedStyle(el);
      if (r.width === 0 || r.height === 0 || st.visibility === "hidden") continue;
      // Boutons-cartes et liens de texte (plusieurs lignes) : au moins 48.
      const multi = el.matches("[data-allow-tall]") || r.height > 48;
      if (r.height < 47.5 || (!multi && r.height > 48.5)) {
        const name = (el.getAttribute("aria-label") || el.textContent || el.tagName).trim().slice(0, 40);
        out.push(`${el.tagName.toLowerCase()} « ${name} » ${Math.round(r.height)} px`);
      }
    }
    return out;
  }, CONTROLS);
}

test.describe("hauteur 48 px et largeur 360 px", () => {
  for (const s of SCREENS.filter((x) => !["signature"].includes(x.name)))
    test(`${s.name}`, async ({ page, isMobile }) => {
      if (isMobile) await page.setViewportSize({ width: 360, height: 780 });
      await page.goto(screenUrl(s, "clair"));
      await s.ready(page);
      await page.waitForTimeout(300);
      expect(await offenders(page)).toEqual([]);
      if (isMobile) {
        const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(over).toBeLessThanOrEqual(0);
      }
    });
});
