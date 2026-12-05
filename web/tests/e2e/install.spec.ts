import { expect, test } from "@playwright/test";
import { expectNoAxeViolations } from "./helpers/axe";

test.describe("installation de l'appli (mode démo)", () => {
  test("Réglages : fiche d'aide adaptée à l'appareil + autres appareils", async ({ page, isMobile }) => {
    await page.goto("?demo=1#/reglages");
    const section = page.getByRole("region", { name: "Installer l'application" });
    await section.getByRole("button", { name: "Comment installer" }).click();
    const sheet = page.getByRole("dialog", { name: "Installer l'application" });
    await expect(sheet).toContainText(isMobile ? "Android - Chrome" : "Ordinateur - Chrome");
    await expect(sheet.getByRole("list", { name: /^Étapes/ }).getByRole("listitem").first()).toContainText("1.");
    await sheet.getByRole("button", { name: "Autres appareils" }).click();
    await expect(sheet.getByRole("list", { name: "Autres appareils" }).getByRole("button")).toHaveCount(11);
    await sheet.getByRole("button", { name: "iPhone / iPad - Safari (iOS 26)" }).click();
    await expect(sheet).toContainText("Toucher « ••• »");
    await expectNoAxeViolations(page);
  });

  test.describe("navigateur intégré iOS", () => {
    test.use({
      userAgent:
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 GSA/300.0.0",
    });
    test("« Ouvrir dans Safari » + copier le lien", async ({ page }) => {
      await page.goto("?demo=1#/reglages");
      await page.getByRole("button", { name: "Ouvrir dans Safari" }).click();
      const sheet = page.getByRole("dialog", { name: "Ouvrir dans Safari" });
      await expect(sheet).toContainText("Vous êtes dans le navigateur de Google (Gmail).");
      await sheet.getByRole("button", { name: "Copier le lien" }).click();
      await expect(sheet.getByRole("button", { name: /Lien copié|https:\/\/bon\.kerlam\.fr\// })).toBeVisible();
    });
  });

  test("déjà installée (standalone) : aucun bouton", async ({ page }) => {
    await page.addInitScript(() => {
      const orig = window.matchMedia.bind(window);
      window.matchMedia = (q: string) => (q.includes("display-mode: standalone") ? ({ ...orig(q), matches: true } as MediaQueryList) : orig(q));
    });
    await page.goto("?demo=1#/reglages");
    await expect(page.getByRole("heading", { name: "Compte" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Installer l'application" })).toHaveCount(0);
  });
});
