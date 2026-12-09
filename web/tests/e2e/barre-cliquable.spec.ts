/** Barre d'outils de la Liste entièrement cliquable vers le champ (Manu 09/12/2026). */
import { expect, test } from "@playwright/test";
import { expectNoAxeViolations } from "./helpers/axe";

for (const [vue, url] of [["chauffeur", "#/mes-lv"], ["bureau", "#/lv"]] as const)
  for (const theme of ["clair", "sombre"] as const)
    test(`${vue} ${theme} : zone vide -> champ ; case, poubelle inchangées ; un seul cadre, focus sur la barre`, async ({ page }) => {
      await page.goto(`?demo=1&theme=${theme}${url}`);
      const barre = page.getByRole("region", { name: "Sélection" });
      const champ = barre.getByRole("searchbox", { name: "Rechercher une lettre" });
      await champ.waitFor();
      // Un seul cadre : le champ n'a ni bordure ni fond propres.
      const style = await champ.evaluate((el) => { const s = getComputedStyle(el); return [s.borderTopWidth, s.backgroundColor]; });
      expect(style).toEqual(["0px", "rgba(0, 0, 0, 0)"]);
      // Zone vide de la barre (marge haute, au milieu ; la marge gauche est la zone tactile
      // 48 px de la case) puis la loupe -> le champ prend le focus.
      const b = (await barre.boundingBox())!;
      const c = (await champ.boundingBox())!;
      await page.mouse.click(c.x + c.width / 2, b.y + 2);
      await expect(champ).toBeFocused();
      await page.locator("body").click({ position: { x: 2, y: 2 } });
      const loupe = (await champ.boundingBox())!;
      await page.mouse.click(loupe.x + 18, loupe.y + loupe.height / 2);
      await expect(champ).toBeFocused();
      // Focus visible dessiné par la barre.
      expect(await barre.evaluate((el) => getComputedStyle(el).boxShadow)).not.toBe("none");
      // Case « tout cocher » : coche, le champ ne prend pas le focus.
      const caseTout = barre.getByRole("checkbox", { name: "Tout sélectionner" });
      if (await caseTout.isVisible()) {
        await caseTout.click();
        await expect(caseTout).toHaveAttribute("aria-checked", /true|mixed/);
        await expect(champ).not.toBeFocused();
        // Poubelle : ouvre l'annulation comme avant, sans passer par le champ.
        await barre.getByRole("button", { name: "Annuler la sélection" }).click();
        await expect(page.getByRole("dialog")).toContainText(/annulée/);
        expect(await page.evaluate(() => (document.activeElement as HTMLInputElement | null)?.type)).not.toBe("search");
        await page.keyboard.press("Escape");
      } else {
        await page.getByRole("row").filter({ hasText: "KER-03042" }).getByRole("checkbox").click();
        await barre.getByRole("button", { name: "Annuler la sélection" }).click();
        await expect(page.getByRole("dialog")).toContainText(/annulée/);
        expect(await page.evaluate(() => (document.activeElement as HTMLInputElement | null)?.type)).not.toBe("search");
        await page.keyboard.press("Escape");
      }
      // Clavier : le champ reste atteignable et nommé ; aucun bouton ajouté.
      await expect(barre.getByRole("button", { name: /Rechercher/ })).toHaveCount(0);
      await expectNoAxeViolations(page);
    });
