/** Captures de la partie A (Liste : interrupteurs d'état, barre d'outils). LA_DIR requis. */
import { test } from "@playwright/test";
import { etatsLettres } from "./helpers/screens";

const DIR = process.env.LA_DIR;
test.skip(!DIR, "captures à la demande (LA_DIR)");

for (const theme of ["clair", "sombre"] as const)
  for (const w of [393, 360])
    test(`liste chauffeur ${w} ${theme}`, async ({ page, isMobile }) => {
      test.skip(!isMobile, "téléphone");
      await page.setViewportSize({ width: w, height: 760 });
      await page.goto(`?demo=1&theme=${theme}#/mes-lv`);
      await page.getByText("KER-03042").first().waitFor();
      await page.screenshot({ path: `${DIR}/A-liste-chauffeur-${w}-${theme}-1-defaut.png` });
      await etatsLettres(page, ["À signer", "Signées", "Annulées"]);
      await page.getByRole("checkbox", { name: "Tout sélectionner" }).click();
      await page.screenshot({ path: `${DIR}/A-liste-chauffeur-${w}-${theme}-2-trois-etats-selection.png` });
      await page.getByRole("checkbox", { name: "Tout sélectionner" }).click();
      await page.getByRole("searchbox", { name: "Rechercher une lettre" }).fill("chant");
      await page.screenshot({ path: `${DIR}/A-liste-chauffeur-${w}-${theme}-3-recherche.png` });
      await page.goto(`?demo=1&theme=${theme}#/lv`);
      await page.getByText("KER-03042").first().waitFor();
      await page.getByRole("listitem").filter({ hasText: "KER-03042" }).getByRole("checkbox").click();
      await page.screenshot({ path: `${DIR}/A-liste-bureau-${w}-${theme}.png` });
    });

test("liste bureau ordinateur", async ({ page, isMobile }) => {
  test.skip(isMobile, "ordinateur");
  for (const theme of ["clair", "sombre"] as const) {
    await page.goto(`?demo=1&theme=${theme}#/lv`);
    await page.getByText("KER-03042").first().waitFor();
    await etatsLettres(page, ["À signer", "Signées"]);
    await page.getByRole("row").filter({ hasText: "KER-03042" }).getByRole("checkbox").click();
    await page.screenshot({ path: `${DIR}/A-liste-bureau-1440-${theme}.png` });
  }
});
