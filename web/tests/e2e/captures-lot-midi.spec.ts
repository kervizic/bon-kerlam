import { test, type Page } from "@playwright/test";

/** Lot du 09/12 midi : LM_DIR=/chemin npx playwright test captures-lot-midi --project=iphone (+ --project=bureau pour l'ordinateur). */
const DIR = process.env.LM_DIR;

function pdfUnePage(): Buffer {
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    "<< /Length 44 >>\nstream\nBT /F1 48 Tf 60 700 Td (AUTORISATION) Tj ET\nendstream",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let out = "%PDF-1.4\n";
  const offs: number[] = [];
  objs.forEach((o, i) => {
    offs.push(out.length);
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const x = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}

async function documentsBureau(page: Page, t: string) {
  await page.goto(`${t}&role=admin#/chauffeurs`);
  await page.getByRole("button", { name: /^Ouvrir Marc Dubreuil/ }).click();
  const fiche = page.getByRole("dialog").first();
  await fiche.getByRole("heading", { name: "Documents" }).scrollIntoViewIfNeeded();
  await page.waitForTimeout(900);
}

test.describe("captures lot midi", () => {
  test.skip(!DIR, "LM_DIR non défini");
  test("ordinateur : documents et lettres du bureau", async ({ page, isMobile }) => {
    test.skip(isMobile, "ordinateur");
    await documentsBureau(page, "?demo=1");
    await page.screenshot({ path: `${DIR}/09-ordinateur-documents-bureau.png` });
    await page.goto("?demo=1&n=2#/lv");
    await page.getByText("KER-03042").first().waitFor();
    await page.getByRole("searchbox", { name: "Rechercher une lettre" }).fill("dubr chant");
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${DIR}/10-ordinateur-lettres-recherche.png` });
  });
  for (const largeur of [393, 360] as const)
    for (const theme of ["clair", "sombre"] as const) {
      test(`${largeur} ${theme}`, async ({ page, isMobile }) => {
        test.skip(!isMobile, "mobile");
        await page.setViewportSize({ width: largeur, height: largeur === 393 ? 852 : 780 });
        const nom = (n: string) => `${DIR}/${n}-${largeur}-${theme}.png`;
        const t = `?demo=1&theme=${theme}`;
        await page.goto(`${t}#/mes-lv`);
        const l = page.getByRole("list", { name: "Lettres à signer" }).getByRole("listitem").filter({ hasText: "KER-03045" });
        await l.getByRole("checkbox").click();
        await page.getByRole("button", { name: "Annuler la sélection" }).click();
        await page.getByRole("dialog").waitFor();
        await page.waitForTimeout(900);
        await page.screenshot({ path: nom("01-panneau-annulation") });
        await page.goto(`${t}&n=1#/mes-lv`);
        await page.getByRole("listitem").filter({ hasText: "KER-03042" }).getByRole("button", { name: /^KER-03042/ }).click();
        await page.getByText(/Bon terminé, à signer/).waitFor();
        await page.waitForTimeout(500);
        await page.screenshot({ path: nom("02-tete-bon-termine"), clip: { x: 0, y: 0, width: largeur, height: 300 } });
        await page.goto(`${t}#/mes-documents?doc=nouveau`);
        await page.getByRole("button", { name: /^Autre/ }).click();
        await page.getByLabel("Nom (facultatif)").fill("Autorisation de conduite");
        const chooser = page.waitForEvent("filechooser");
        await page.getByRole("button", { name: "Ajouter le recto" }).click();
        await (await chooser).setFiles({ name: "autorisation.pdf", mimeType: "application/pdf", buffer: pdfUnePage() });
        await page.getByRole("button", { name: "Voir le recto" }).locator("img").waitFor({ timeout: 15000 });
        await page.getByRole("button", { name: "Documents" }).first().click();
        await page.getByText("Autorisation de conduite").first().scrollIntoViewIfNeeded();
        await page.waitForTimeout(600);
        await page.screenshot({ path: nom("03-documents-chauffeur-vignette-pdf") });
        await documentsBureau(page, t);
        await page.screenshot({ path: nom("04-documents-bureau") });
        await page.goto(`${t}&n=3#/lv`);
        await page.getByText("KER-03042").first().waitFor();
        await page.waitForTimeout(600);
        await page.screenshot({ path: nom("05-liste-bureau-chauffeur") });
        await page.getByRole("button", { name: "Rechercher une lettre" }).click();
        await page.getByRole("searchbox", { name: "Rechercher une lettre" }).fill("dubr chant");
        await page.waitForTimeout(600);
        await page.screenshot({ path: nom("06-recherche-par-morceaux") });
        await page.goto(`partage.html${t}#jeton-demo`);
        await page.getByRole("list", { name: "Documents partagés" }).waitFor();
        await page.waitForTimeout(500);
        await page.screenshot({ path: nom("07-page-publique") });
      });
    }
});
