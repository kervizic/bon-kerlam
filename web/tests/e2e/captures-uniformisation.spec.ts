import { test, type Page } from "@playwright/test";

/** Uniformisation (09/12) : UN_DIR=/chemin PHASE=avant|apres npx playwright test captures-uniformisation --project=iphone. */
const DIR = process.env.UN_DIR;
const PHASE = process.env.PHASE ?? "apres";

async function activer(page: Page, ...noms: RegExp[]) {
  for (const n of noms) {
    const b = page.getByRole("button", { name: n }).first();
    if (await b.count()) {
      await b.focus();
      await b.press("Enter");
      return true;
    }
  }
  return false;
}

test.describe("captures uniformisation", () => {
  test.skip(!DIR, "UN_DIR non défini");
  for (const largeur of [393, 360] as const)
    for (const theme of ["clair", "sombre"] as const) {
      test(`${largeur} ${theme}`, async ({ page, isMobile }) => {
        test.skip(!isMobile, "mobile");
        await page.setViewportSize({ width: largeur, height: largeur === 393 ? 852 : 780 });
        const nom = (n: string) => `${DIR}/${n}-${largeur}-${theme}-${PHASE}.png`;
        const t = `?demo=1&theme=${theme}`;
        const attendre = (ms = 700) => page.waitForTimeout(ms);
        await page.goto(`partage.html${t}#jeton-demo`);
        await page.getByRole("list", { name: "Documents partagés" }).waitFor();
        await attendre();
        await page.screenshot({ path: nom("01-page-publique") });
        await page.goto(`${t}#/mes-lv`);
        await page.getByRole("listitem").filter({ hasText: "KER-03045" }).getByRole("button", { name: /^KER-03045/ }).click();
        await page.getByRole("heading", { name: /^Informations|^Fiche du bon/ }).first().waitFor();
        await attendre();
        await page.screenshot({ path: nom("03-bon-informations") });
        await page.getByRole("article", { name: /^Tour n°1/ }).first().scrollIntoViewIfNeeded().catch(() => undefined);
        await page.getByRole("heading", { name: /^Tours/ }).first().scrollIntoViewIfNeeded();
        await attendre(400);
        await page.screenshot({ path: nom("03b-bon-tours") });
        await page.goto(`${t}#/mes-lv`);
        await page.getByText("KER-03042").first().waitFor();
        await attendre();
        await page.screenshot({ path: nom("04-liste") });
        await page.goto(`${t}#/mes-documents`);
        await page.getByText("Permis").first().waitFor();
        await attendre();
        await page.screenshot({ path: nom("05-documents-chauffeur") });
        await page.goto(`${t}&role=admin#/chauffeurs`);
        await page.getByRole("button", { name: /^Ouvrir Marc Dubreuil/ }).click();
        const fiche = page.getByRole("dialog").first();
        await fiche.waitFor();
        await attendre();
        await page.screenshot({ path: nom("02-fiche-civilite") });
        await fiche.getByRole("heading", { name: "Documents" }).scrollIntoViewIfNeeded();
        await attendre(500);
        await page.screenshot({ path: nom("06-documents-bureau") });
        await activer(page, /^Modifier : Permis/, /^Modifier Permis/);
        await attendre(900);
        await page.screenshot({ path: nom("07-document-bureau-modification") });
        await page.goto(`${t}&recharge=1#/lv`); // vrai rechargement : la fiche ne reste pas ouverte
        await page.getByText("KER-03042").first().waitFor();
        await page.getByRole("checkbox", { name: "Tout sélectionner" }).click();
        await page.getByRole("button", { name: "Annuler la sélection" }).click();
        await page.getByRole("dialog").waitFor();
        await attendre(900);
        await page.screenshot({ path: nom("08-panneau") });
      });
    }
});
