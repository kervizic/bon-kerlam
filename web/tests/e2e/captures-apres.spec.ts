import { test } from "@playwright/test";
import { SCREENS, screenUrl } from "./helpers/screens";

/** Captures « APRÈS » : APRES_DIR=/chemin npx playwright test captures-apres */
const DIR = process.env.APRES_DIR;
test.describe("captures après", () => {
  test.skip(!DIR, "APRES_DIR non défini");
  for (const s of SCREENS)
    for (const theme of ["clair", "sombre"] as const)
      test(`${s.name} ${theme}`, async ({ page, isMobile }) => {
        await page.goto(screenUrl(s, theme));
        await s.ready(page);
        await page.waitForTimeout(450);
        await page.screenshot({ path: `${DIR}/${s.name}-${isMobile ? "mobile" : "bureau"}-${theme}.png` });
      });
});
