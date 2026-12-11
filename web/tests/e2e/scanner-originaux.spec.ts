/**
 * Photo d'origine en sauvegarde (Manu 10/12/2026 : « on peut garder aussi la photo d'origine en
 * backup ? », « stockage en BDD uniquement pas sur le tel », « Attaché au doc que le chquffeur
 * voit »). En démo, le « serveur » des originaux est lisible par les tests seuls
 * (window.__originauxDemo) ; l'interface est inchangée (aucun texte, aucun bouton nouveau).
 */
import { expect, test, type Page } from "@playwright/test";
import { expectNoAxeViolations } from "./helpers/axe";
import { validerCadrage } from "./helpers/scanner-documents";

const CAMERA = "Photographier le document";

/** JPEG fabriqué (aucune vraie photo) avec un segment EXIF ajouté, pour vérifier qu'il est retiré. */
async function photo(page: Page, w: number, h: number) {
  const url = await page.evaluate(([w, h]) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const x = c.getContext("2d")!;
    x.fillStyle = "#2a2622";
    x.fillRect(0, 0, w, h);
    x.fillStyle = "#f4f1ea";
    x.fillRect(w * 0.15, h * 0.2, w * 0.7, h * 0.6);
    return c.toDataURL("image/jpeg", 0.9);
  }, [w, h] as const);
  const jpeg = Buffer.from(url.split(",")[1]!, "base64");
  const exif = Buffer.concat([Buffer.from("Exif\0\0", "binary"), Buffer.alloc(32, 7)]);
  const app1 = Buffer.concat([Buffer.from([0xff, 0xe1, (exif.length + 2) >> 8, (exif.length + 2) & 255]), exif]);
  return { name: "photo.jpg", mimeType: "image/jpeg", buffer: Buffer.concat([jpeg.subarray(0, 2), app1, jpeg.subarray(2)]) };
}

interface Original { path: string; w: number; h: number; exif: boolean; type: string }
async function originaux(page: Page): Promise<Original[]> {
  return page.evaluate(async () => {
    const lire = (window as unknown as { __originauxDemo?: () => Array<[string, Blob]> }).__originauxDemo;
    return Promise.all((lire ? lire() : []).map(async ([path, b]) => {
      const u = new Uint8Array(await b.arrayBuffer());
      let exif = false;
      for (let i = 2; i + 3 < u.length && u[i] === 0xff && u[i + 1] !== 0xda; i += 2 + ((u[i + 2]! << 8) | u[i + 3]!)) if (u[i + 1] === 0xe1) exif = true;
      const bmp = await createImageBitmap(b);
      return { path, w: bmp.width, h: bmp.height, exif, type: b.type };
    }));
  });
}

/** Entrée -> écran de prise de vue -> Photothèque -> cadrage validé. */
async function viaPhototheque(page: Page, entree: ReturnType<Page["getByRole"]>, w: number, h: number) {
  await entree.click();
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("dialog", { name: CAMERA }).getByRole("button", { name: "Photothèque", exact: true }).click();
  await (await chooser).setFiles(await photo(page, w, h));
  await validerCadrage(page);
}

const CHEMIN_FACE = /^u\/\d+\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.jpg$/;

test.describe("photo d'origine en sauvegarde", () => {
  test("recto : original déposé au chemin de la face (3000 px au plus, sans EXIF) ; « Remplacer » le change", async ({ page }) => {
    await page.goto("?demo=1#/mes-documents");
    await page.getByRole("button", { name: "Ajouter un document" }).click();
    await page.getByRole("button", { name: /^Autre/ }).click();
    expect(await originaux(page)).toEqual([]);
    await viaPhototheque(page, page.getByRole("button", { name: "Ajouter le recto" }), 4000, 3000);
    await expect(page.getByRole("status").filter({ hasText: /^Enregistré\.$/ })).toBeVisible();
    await expect.poll(async () => (await originaux(page)).length, { timeout: 15_000 }).toBe(1);
    const [o] = await originaux(page);
    expect(o!.path).toMatch(CHEMIN_FACE);
    expect([o!.w, o!.h, o!.exif, o!.type]).toEqual([3000, 2250, false, "image/jpeg"]);
    // Interface inchangée : aucun texte ni bouton de plus dans l'écran du document.
    await expect(page.getByText(/origine|sauvegarde|backup/i)).toHaveCount(0);
    await expectNoAxeViolations(page);
    // « Remplacer » : nouvel original pour la nouvelle face, l'ancien part avec l'ancienne face.
    await viaPhototheque(page, page.getByRole("button", { name: "Remplacer" }), 1200, 1600);
    // Attendre le NOUVEL original (l'ancien part avec l'ancienne face, la liste peut être vide un instant).
    await expect
      .poll(async () => { const l = await originaux(page); return l.length === 1 && l[0]!.path !== o!.path; }, { timeout: 15_000 })
      .toBe(true);
    const apres = await originaux(page);
    expect(apres).toHaveLength(1);
    expect(apres[0]!.path).toMatch(CHEMIN_FACE);
    expect([apres[0]!.w, apres[0]!.h]).toEqual([1200, 1600]); // plus petite : gardée telle quelle
  });

  test("PDF choisi dans Fichiers : enregistré tel quel, aucun original", async ({ page }) => {
    await page.goto("?demo=1#/mes-documents");
    await page.getByRole("button", { name: "Ajouter un document" }).click();
    await page.getByRole("button", { name: /^Autre/ }).click();
    await page.getByRole("button", { name: "Ajouter le recto" }).click();
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("dialog", { name: CAMERA }).getByRole("button", { name: "Fichiers", exact: true }).click();
    await (await chooser).setFiles({ name: "doc.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF") });
    await expect(page.getByRole("status").filter({ hasText: /^Enregistré\.$/ })).toBeVisible();
    await page.waitForTimeout(500);
    expect(await originaux(page)).toEqual([]);
  });

  test("hors réseau : l'original attend sur le téléphone, puis part après sa face au retour du réseau", async ({ page, context, browserName }) => {
    test.skip(browserName === "webkit", "émulation hors réseau de WebKit : lecture de photo impossible (constaté le 10/12/2026)");
    await page.goto("?demo=1#/mes-documents");
    // 1er passage en ligne : écrans du scanner chargés (en production : précache).
    await page.getByRole("button", { name: "Ajouter un document" }).click();
    await page.getByRole("button", { name: /^Autre/ }).click();
    await viaPhototheque(page, page.getByRole("button", { name: "Ajouter le recto" }), 1600, 1200);
    await expect.poll(async () => (await originaux(page)).length, { timeout: 15_000 }).toBe(1);
    await page.getByRole("button", { name: "Documents" }).first().click();
    await context.setOffline(true);
    await page.getByRole("button", { name: "Ajouter un document" }).click();
    await page.getByRole("button", { name: /^Autre/ }).click();
    await viaPhototheque(page, page.getByRole("button", { name: "Ajouter le recto" }), 1600, 1200);
    await expect(page.getByRole("status").filter({ hasText: "Enregistré sur le téléphone" })).toBeVisible();
    await page.waitForTimeout(800);
    expect(await originaux(page)).toHaveLength(1); // le second attend sur le téléphone
    await context.setOffline(false);
    // Retour sur Documents (envoi de la file au chargement de la page, comme pour les faces).
    await page.getByRole("button", { name: "Documents" }).first().click();
    await page.goto("?demo=1#/");
    await page.goto("?demo=1#/mes-documents");
    await expect.poll(async () => (await originaux(page)).length, { timeout: 20_000 }).toBe(2);
    for (const o of await originaux(page)) expect(o.path).toMatch(CHEMIN_FACE);
    expect((await originaux(page))[0]!.path).toMatch(CHEMIN_FACE);
  });

  test("bureau : document d'une fiche chauffeur, original déposé", async ({ page }) => {
    await page.goto("?demo=1&role=admin#/entreprise/equipe");
    await page.locator("#section-equipe").getByRole("button", { name: /^Ouvrir Marc Dubreuil/ }).first().click();
    const fiche = page.getByRole("dialog", { name: "Marc Dubreuil" });
    await fiche.getByRole("button", { name: "Ajouter un document" }).click();
    await fiche.getByRole("button", { name: /^Autre/ }).click();
    await viaPhototheque(page, fiche.getByRole("button", { name: "Ajouter le recto" }), 1600, 1200);
    await expect.poll(async () => (await originaux(page)).length, { timeout: 15_000 }).toBe(1);
    expect((await originaux(page))[0]!.path).toMatch(/^(u|c)\/\d+\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.jpg$/);
  });

  test("documents partagés (bureau) : original déposé au chemin du fichier d'album", async ({ page }) => {
    await page.goto("?demo=1&role=admin#/entreprise/documents");
    await page.locator("#section-documents").getByRole("button", { name: "Ajouter un document" }).click();
    const fiche = page.getByRole("dialog", { name: "Ajouter un document" });
    await viaPhototheque(page, fiche.getByRole("button", { name: "Ajouter des fichiers" }), 1600, 1200);
    await expect(fiche.getByRole("list", { name: "Ordre des fichiers" }).getByRole("listitem")).toHaveCount(1);
    expect(await originaux(page)).toEqual([]); // rien tant que le document n'est pas enregistré
    await fiche.getByRole("button", { name: "Enregistrer" }).click();
    await expect(fiche).toBeHidden();
    await expect.poll(async () => (await originaux(page)).length, { timeout: 15_000 }).toBe(1);
    expect((await originaux(page))[0]!.path).toMatch(/^d\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.jpg$/);
  });
});
