import { test } from "@playwright/test";
import { expectNoAxeViolations } from "./helpers/axe";
import { SCREENS, screenUrl } from "./helpers/screens";

/** Fin de passe impeccable : 0 violation axe sur chaque écran principal, clair et sombre. */
test.describe("axe : tous les écrans principaux", () => {
  for (const s of SCREENS)
    for (const theme of ["clair", "sombre"] as const)
      test(`${s.name} (${theme})`, async ({ page }) => {
        await page.goto(screenUrl(s, theme));
        await s.ready(page);
        await page.waitForTimeout(350);
        await expectNoAxeViolations(page);
      });
});
