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

test.describe("lignes de listes et menus à 48 px", () => {
  test("options du Combobox, entrée du menu ⋮, zone tactile des cases", async ({ page, isMobile }) => {
    if (isMobile) await page.setViewportSize({ width: 360, height: 780 });
    await page.goto("?demo=1#/mes-lv");
    await page.getByRole("button", { name: "Nouvelle lettre de voiture" }).click();
    await page.getByRole("region", { name: "En-tête de la lettre" }).waitFor();
    await page.locator("#f_client_search").click();
    const liste = page.getByRole("listbox");
    await liste.waitFor();
    const hauteurs = await liste.getByRole("option").evaluateAll((os) => os.map((o) => Math.round(o.getBoundingClientRect().height)));
    expect(hauteurs.length).toBeGreaterThan(1);
    for (const h of hauteurs) expect(h).toBeGreaterThanOrEqual(48);
    // La liste reste dans la fenêtre et défile si elle est longue.
    const lb = (await liste.boundingBox())!;
    expect(lb.y + lb.height).toBeLessThanOrEqual((page.viewportSize()?.height ?? 900) + 0.5);
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Actions sur le client" }).click();
    const item = page.getByRole("menuitem", { name: "Modifier le client" });
    expect((await item.boundingBox())!.height).toBeGreaterThanOrEqual(47.5);
    await page.keyboard.press("Escape");
    // Croix et chevron du Client à l'intérieur de son cadre, à côté du menu ⋮.
    const cadre = page.locator("div:has(> #f_client_search)");
    const c = (await cadre.boundingBox())!;
    for (const nom of ["Effacer", "Ouvrir la liste"]) {
      const b = (await cadre.getByRole("button", { name: nom }).boundingBox())!;
      expect(b.x + b.width).toBeLessThanOrEqual(c.x + c.width + 0.5);
    }
  });

  test("cases à cocher : zone tactile d'au moins 48 × 48", async ({ page }) => {
    await page.goto("?demo=1#/mes-lv");
    const box = page.getByRole("checkbox").first();
    await box.waitFor();
    const zone = await box.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const a = getComputedStyle(el, "::after");
      const t = parseFloat(a.top), l = parseFloat(a.left);
      return { w: r.width - 2 * Math.min(0, l), h: r.height - 2 * Math.min(0, t), content: a.content };
    });
    expect(zone.content).not.toBe("none");
    expect(zone.w).toBeGreaterThanOrEqual(47.5);
    expect(zone.h).toBeGreaterThanOrEqual(47.5);
  });
});
