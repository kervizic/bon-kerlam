import { expect, test, type Page } from "@playwright/test";

/**
 * Horaires (retour iPhone de Manu : champs d'heure collés, tiret « avalé ») et
 * contrôle général des champs natifs à 360 px : rien ne se touche ni ne déborde.
 * Tourne sous Chromium ET WebKit (projet « iphone »).
 */
async function newLetter(page: Page) {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto("?demo=1#/mes-lv");
  await page.getByRole("button", { name: "Nouvelle lettre de voiture" }).click();
  await page.getByRole("article", { name: "Tour n°1" }).waitFor();
}

test("créneaux : heures de même largeur, tiret entre elles, croix à part", async ({ page, isMobile }) => {
  test.skip(!isMobile, "mise en page mobile");
  await newLetter(page);
  const bloc = page.getByRole("region", { name: /^Horaires/ });
  await expect(bloc.getByRole("heading", { name: /^Horaires/ })).toBeVisible();
  await bloc.getByRole("button", { name: "Ajouter un créneau" }).click();
  const rows = bloc.getByRole("listitem");
  const n = await rows.count();
  expect(n).toBeGreaterThan(0);
  for (let i = 0; i < n; i++) {
    const row = rows.nth(i);
    const li = (await row.boundingBox())!;
    const debut = (await row.getByLabel(`Début du créneau ${i + 1}`).boundingBox())!;
    const fin = (await row.getByLabel(`Fin du créneau ${i + 1}`).boundingBox())!;
    const tiret = (await row.getByText("-", { exact: true }).boundingBox())!;
    const croix = (await row.getByRole("button", { name: `Supprimer le créneau ${i + 1}` }).boundingBox())!;
    expect(await row.getByText("-", { exact: true }).textContent()).toBe("-");
    expect(Math.abs(debut.width - fin.width)).toBeLessThanOrEqual(1);
    expect(tiret.x).toBeGreaterThanOrEqual(debut.x + debut.width + 4);
    expect(fin.x).toBeGreaterThanOrEqual(tiret.x + tiret.width + 4);
    expect(croix.x).toBeGreaterThanOrEqual(fin.x + fin.width + 4);
    expect(croix.width).toBeGreaterThanOrEqual(47.5);
    expect(croix.x + croix.width).toBeLessThanOrEqual(li.x + li.width + 0.5);
    expect(debut.height).toBeCloseTo(48, 0);
  }
});

test("Aujourd'hui à 360 px : aucun champ ni bouton ne se chevauche", async ({ page, isMobile }) => {
  test.skip(!isMobile, "mise en page mobile");
  await newLetter(page);
  await page.waitForTimeout(400); // fiche dépliée et polices posées : mesure stable
  const overlaps = await page.evaluate(() => {
    const els = Array.from(document.querySelectorAll<HTMLElement>("main input:not([type=checkbox]):not([type=hidden]), main select, main button, main textarea")).filter((e) => {
      const r = e.getBoundingClientRect();
      // La barre d'action fixe (« Signer ») passe volontairement au-dessus du contenu.
      return r.width > 0 && r.height > 0 && !e.closest(".sr-only,[aria-hidden=true],[aria-label='Fin du bon']");
    });
    const out: string[] = [];
    const name = (e: HTMLElement) => (e.getAttribute("aria-label") || e.textContent || e.tagName).trim().slice(0, 30);
    for (let i = 0; i < els.length; i++)
      for (let j = i + 1; j < els.length; j++) {
        const a = els[i]!, b = els[j]!;
        if (a.contains(b) || b.contains(a)) continue;
        const r = a.getBoundingClientRect(), s = b.getBoundingClientRect();
        const w = Math.min(r.right, s.right) - Math.max(r.left, s.left);
        const h = Math.min(r.bottom, s.bottom) - Math.max(r.top, s.top);
        if (w > 1 && h > 1) out.push(`${name(a)} / ${name(b)}`);
      }
    const over = Array.from(document.querySelectorAll<HTMLElement>("main input, main select")).filter((e) => e.getBoundingClientRect().right > document.documentElement.clientWidth + 0.5).map(name);
    return [...out, ...over.map((x) => `déborde : ${x}`)];
  });
  expect(overlaps).toEqual([]);
});
