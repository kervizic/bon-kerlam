import { test } from "@playwright/test";

/** Partage QR (09/12) : PQ_DIR=/chemin npx playwright test captures-partage --project=iphone. */
const DIR = process.env.PQ_DIR;

test.describe("captures partage", () => {
  test.skip(!DIR, "PQ_DIR non défini");
  for (const largeur of [393, 360] as const)
    for (const theme of ["clair", "sombre"] as const) {
      test(`${largeur} ${theme}`, async ({ page, isMobile }) => {
        test.skip(!isMobile, "mobile");
        await page.setViewportSize({ width: largeur, height: largeur === 393 ? 852 : 780 });
        const nom = (n: string) => `${DIR}/${n}-${largeur}-${theme}.png`;
        const t = `?demo=1&theme=${theme}`;
        await page.goto(`${t}#/mes-documents`);
        await page.getByRole("button", { name: /^Partager (mes|les) documents$/ }).click();
        const fen = page.getByRole("dialog", { name: "Partager les documents" });
        await fen.waitFor();
        await page.waitForTimeout(1800);
        await page.screenshot({ path: nom("01-selection") });
        await fen.getByRole("button", { name: "Créer le lien (1 heure)" }).click();
        await fen.getByRole("img", { name: "QR code du lien de partage" }).waitFor();
        await page.waitForTimeout(500);
        await page.screenshot({ path: nom("02-qr") });
        await fen.getByLabel("Envoyer par e-mail").fill("controle@exemple.fr");
        await fen.getByLabel("Envoyer par e-mail").scrollIntoViewIfNeeded();
        await page.screenshot({ path: nom("03-envoi-email") });
        await fen.getByRole("button", { name: "Envoyer par e-mail" }).click();
        await page.waitForTimeout(1500);
        await page.keyboard.press("Escape");
        await page.getByRole("list", { name: "Journal des partages" }).scrollIntoViewIfNeeded();
        await page.waitForTimeout(500);
        await page.screenshot({ path: nom("04-journal") });
        await page.goto(`partage.html?demo=1&theme=${theme}#jeton-demo`);
        await page.getByRole("list", { name: "Documents partagés" }).waitFor();
        await page.waitForTimeout(500);
        await page.screenshot({ path: nom("05-public-liste") });
        await page.getByRole("button", { name: /Permis de conduire/ }).click();
        await page.getByRole("dialog").waitFor();
        await page.waitForTimeout(1200);
        await page.screenshot({ path: nom("06-public-document") });
        await page.goto(`partage.html?demo=1&theme=${theme}#expire`);
        await page.getByRole("heading", { name: "Lien expiré" }).waitFor();
        await page.screenshot({ path: nom("07-public-expire") });
        await page.goto(`${t}&role=admin#/chauffeurs`);
        await page.getByRole("button", { name: /^Ouvrir / }).first().click();
        await page.getByRole("dialog").first().getByRole("button", { name: /^Partager (mes|les) documents$/ }).scrollIntoViewIfNeeded();
        await page.waitForTimeout(500);
        await page.screenshot({ path: nom("08-bureau") });
      });
    }
});
