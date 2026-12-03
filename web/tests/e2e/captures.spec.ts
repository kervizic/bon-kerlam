import { test } from "@playwright/test";

/**
 * Captures de la coquille (revue visuelle). Désactivées par défaut : lancer avec
 *   CAPTURES_DIR=/chemin/vers/dossier npx playwright test captures
 */
const DIR = process.env.CAPTURES_DIR;

test.describe("captures", () => {
  test.skip(!DIR, "CAPTURES_DIR non défini");

  for (const theme of ["clair", "sombre"] as const) {
    test(`coquille ${theme}`, async ({ page, isMobile }) => {
      const device = isMobile ? "mobile-390x844" : "bureau-1440x900";
      const shot = async (name: string) => {
        await page.waitForTimeout(500);
        await page.screenshot({ path: `${DIR}/${device}-${name}-${theme}.png` });
      };
      await page.goto(`?demo=1&theme=${theme}#/mes-lv`);
      await page.getByRole("heading", { level: 1 }).waitFor();
      await shot("chauffeur-mes-lettres");
      await page.goto(`?demo=1&theme=${theme}#/dashboard`);
      await page.getByRole("heading", { level: 1 }).waitFor();
      await shot("bureau-tableau-de-bord");
      if (isMobile) {
        await page.getByRole("tab", { name: "Plus" }).click();
        await page.getByRole("link", { name: "Clients", exact: true }).waitFor();
        await shot("bureau-menu-plus");
      } else {
        await page.getByRole("button", { name: /^Thème/ }).click();
        await page.getByRole("menuitemradio", { name: "Sombre" }).waitFor();
        await shot("bureau-menu-theme");
        await page.keyboard.press("Escape");
      }
      await page.goto(`?demo=1&theme=${theme}&etat=chargement#/clients`);
      await shot("etat-chargement");
      await page.goto(`?demo=1&theme=${theme}&etat=erreur#/clients`);
      await page.getByRole("alert").waitFor();
      await shot("etat-erreur");
    });
  }
});
