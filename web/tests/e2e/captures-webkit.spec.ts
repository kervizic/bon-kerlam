import { test } from "@playwright/test";
import { SCREENS, screenUrl } from "./helpers/screens";

/** Captures WebKit iPhone : WEBKIT_DIR=/chemin npx playwright test captures-webkit --project=iphone */
const DIR = process.env.WEBKIT_DIR;
const CHAUFFEUR = ["connexion", "aujourdhui", "mes-lettres", "signature"];

test.describe("captures WebKit", () => {
  test.skip(!DIR, "WEBKIT_DIR non défini");
  for (const theme of ["clair", "sombre"] as const) {
    for (const s of SCREENS.filter((x) => CHAUFFEUR.includes(x.name)))
      test(`${s.name} ${theme}`, async ({ page }) => {
        await page.goto(screenUrl(s, theme));
        await s.ready(page);
        await page.waitForTimeout(450);
        await page.screenshot({ path: `${DIR}/${s.name}-mobile-${theme}.png` });
        if (s.name === "aujourdhui")
          // Page entière en écrans successifs (une capture pleine page mêle les barres fixes).
          for (let k = 2; k <= 5; k++) {
            await page.evaluate(() => window.scrollBy(0, window.innerHeight - 180));
            await page.waitForTimeout(200);
            await page.screenshot({ path: `${DIR}/${s.name}-${k}-mobile-${theme}.png` });
          }
      });

    test(`horaires et lieu ${theme}`, async ({ page }) => {
      await page.goto(`?demo=1&theme=${theme}#/mes-lv`);
      await page.getByRole("button", { name: "Nouvelle lettre de voiture" }).click();
      const bloc = page.getByRole("region", { name: /^Horaires/ });
      await bloc.waitFor();
      await bloc.getByRole("button", { name: "Ajouter un créneau" }).click();
      await page.waitForTimeout(300);
      await bloc.screenshot({ path: `${DIR}/horaires-mobile-${theme}.png`, style: 'header{position:static!important}.fixed.inset-x-0.bottom-0,[aria-label="Action principale"]{display:none!important}' });
      await page.getByRole("article", { name: "Tour n°1" }).getByRole("button", { name: /Lieu de chargement/ }).click();
      await page.getByRole("searchbox", { name: "Rechercher un lieu" }).waitFor();
      await page.waitForTimeout(450);
      await page.screenshot({ path: `${DIR}/lieu-mobile-${theme}.png` });
    });
  }
});
