/**
 * Écrans PENDANT le chargement (réponse retardée, `&lent=`) : aucun reste d'élément retiré
 * (bouton orange « Nouvelle lettre de voiture », Manu 09/12/2026), puis dernière vue mémorisée.
 * CH_DIR (facultatif) : captures 393 px clair / sombre.
 */
import { expect, test } from "@playwright/test";

const DIR = process.env.CH_DIR;
const PAGES = [
  ["liste", "#/mes-lv"],
  ["bon", "#/today"],
  ["documents", "#/mes-documents"],
] as const;

for (const theme of ["clair", "sombre"] as const)
  for (const [nom, route] of PAGES)
    test(`${nom} ${theme} pendant le chargement : aucun bouton principal ni « Nouvelle lettre »`, async ({ page, isMobile }) => {
      if (isMobile) await page.setViewportSize({ width: 393, height: 852 });
      await page.goto(`?demo=1&lent=4000&theme=${theme}${route}`);
      await page.waitForTimeout(800); // en plein chargement
      await expect(page.getByText(/Nouvelle lettre de voiture/)).toHaveCount(0);
      if (nom === "liste") {
        await expect(page.locator(".btn-principal")).toHaveCount(0);
        await expect(page.getByRole("status")).toHaveCount(1); // squelettes : première ouverture
      }
      // Jamais de faux état vide pendant le chargement.
      await expect(page.getByText(/^Aucun document\.$|^Aucune lettre/)).toHaveCount(0);
      if (DIR && isMobile) await page.screenshot({ path: `${DIR}/${nom}-chargement-393-${theme}.png` });
      // Et une fois chargé : toujours pas de bouton orange sur la Liste.
      if (nom === "liste") {
        await page.getByText("KER-03042").first().waitFor({ timeout: 15000 });
        await expect(page.locator(".btn-principal")).toHaveCount(0);
      }
    });

test("Liste : dernière vue affichée tout de suite à la réouverture, sans squelette", async ({ page }) => {
  await page.goto("?demo=1&vue=1#/mes-lv");
  await page.getByText("KER-03042").first().waitFor();
  await page.goto("about:blank");
  await page.goto("?demo=1&vue=1&lent=5000#/mes-lv");
  // Avant la fin de la réponse retardée (5 s) : la liste est déjà là.
  await expect(page.getByText("KER-03042").first()).toBeVisible({ timeout: 2500 });
  await expect(page.getByRole("status").filter({ hasText: "Chargement" })).toHaveCount(0);
});

test("Liste vide : simple texte, sans bouton", async ({ page }) => {
  await page.goto("?demo=1#/mes-lv");
  await page.getByRole("searchbox", { name: "Rechercher une lettre" }).fill("zzz-introuvable");
  const vide = page.getByRole("heading", { name: "Aucune lettre trouvée" });
  await expect(vide).toBeVisible();
  await expect(page.locator(".btn-principal")).toHaveCount(0);
});
