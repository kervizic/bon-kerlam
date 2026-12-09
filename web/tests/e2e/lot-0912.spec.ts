import { expect, test } from "@playwright/test";
import { expectNoAxeViolations } from "./helpers/axe";

/** Lots du 09/12/2026 (midi) : poubelle d'un bon terminé, vignette PDF, noms longs, recherche du bureau. */

/** PDF valide d'une page (texte), pour la vignette de la 1re page. */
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

test("bon terminé : poubelle en tête ; bon signé : aucune", async ({ page }) => {
  await page.goto("?demo=1#/mes-lv");
  await page.getByRole("listitem").filter({ hasText: "KER-03042" }).getByRole("button", { name: /^KER-03042/ }).click();
  await expect(page.getByText(/Bon terminé, à signer/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Annuler la lettre" })).toBeVisible();
  await page.goto("?demo=1#/mes-lv");
  await page.getByRole("tab", { name: "Signées" }).click();
  await page.getByRole("list", { name: "Lettres signées" }).getByRole("listitem").first().getByRole("button").first().click();
  await expect(page.getByText(/Lettre signée/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Annuler la lettre" })).toHaveCount(0);
});

test("documents : PDF ajouté = vignette de la 1re page ; noms longs entiers", async ({ page }) => {
  await page.goto("?demo=1#/mes-documents?doc=nouveau");
  await page.getByRole("button", { name: /^Autre/ }).click();
  await page.getByLabel("Nom (facultatif)").fill("Autorisation de conduite");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Ajouter le recto" }).click();
  await (await chooser).setFiles({ name: "autorisation.pdf", mimeType: "application/pdf", buffer: pdfUnePage() });
  await expect(page.getByRole("button", { name: "Voir le recto" }).locator("img")).toBeVisible({ timeout: 15000 });
  await page.getByRole("button", { name: "Documents" }).first().click();
  const ligne = page.getByRole("list", { name: "Documents" }).getByRole("listitem").filter({ hasText: "Autorisation de conduite" });
  await expect(ligne.locator("img").first()).toBeVisible();
  // Noms longs, jamais tronqués (liste unique des types).
  for (const nom of ["Permis de conduire", "Carte conducteur", "Carte CQC (FCO/FIMO)"]) {
    const t = page.locator("[data-doc-id] .font-medium").filter({ hasText: new RegExp(`^Voir ${nom.replace(/[()]/g, "\\$&")}$`) }).first();
    await expect(t).toBeVisible();
    expect(await t.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  }
});

test("bureau : chauffeur sur chaque ligne ; recherche par morceaux dans les deux ordres", async ({ page, isMobile }) => {
  await page.goto("?demo=1#/lv");
  await page.getByText("KER-03042").first().waitFor();
  if (isMobile) await expect(page.getByRole("list", { name: "Lettres à signer" }).getByRole("listitem").filter({ hasText: /Dubreuil|Diallo/ }).first()).toBeVisible();
  else await expect(page.getByRole("columnheader", { name: /^Chauffeur/ })).toBeVisible();
  if (isMobile) await page.getByRole("button", { name: "Rechercher une lettre" }).click();
  const champ = page.getByRole("searchbox", { name: "Rechercher une lettre" });
  const lignes = () => (isMobile ? page.getByRole("list", { name: "Lettres à signer" }).getByRole("listitem") : page.getByRole("row").filter({ hasText: /KER-|Bon du/ }));
  for (const saisie of ["dubr chant", "CHANT dubr", "ubreu antere"]) {
    await champ.fill(saisie);
    await expect(lignes().first()).toBeVisible();
    for (const l of await lignes().all()) await expect(l).toContainText(/Dubreuil/i);
  }
  await champ.fill("dubr veolia-inexistant");
  await expect(lignes()).toHaveCount(0);
  await champ.fill("");
  await expectNoAxeViolations(page);
});
