/**
 * Panneaux du bas AU-DESSUS de la barre de menu (Manu 09/12/2026 : « Peut être passe au-dessus du
 * menu pour ne pas choquer ? », puis « Non pour tout c'est bien »). Téléphone seulement ; la
 * signature du client reste en plein écran ; l'ordinateur ne change pas.
 * Captures à la demande : PM_DIR=/chemin npx playwright test panneaux-menu --project=iphone
 */
import { expect, test, type Page } from "@playwright/test";
import { nouvelleLettre } from "./helpers/screens";
import { expectNoAxeViolations } from "./helpers/axe";

const DIR = process.env.PM_DIR;

async function ouvrirSigner(page: Page) {
  await page.getByRole("listitem").filter({ hasText: "KER-03042" }).getByRole("checkbox").click();
  await page.getByRole("region", { name: "Sélection" }).getByRole("button", { name: /^Signer/ }).click();
  const sheet = page.getByRole("dialog", { name: "Signer" });
  await expect(sheet).toBeVisible();
  await page.waitForTimeout(600); // fin de l'animation d'ouverture
  return sheet;
}

async function bords(page: Page, sheet: import("@playwright/test").Locator) {
  const nav = page.locator('nav[aria-label="Navigation rapide"]'); // modale : hors arbre accessible
  await expect(nav).toBeVisible();
  const n = (await nav.boundingBox())!;
  const s = (await sheet.boundingBox())!;
  // Rien du panneau ne recouvre la barre (ni le prolongement de vaul sous le panneau).
  const dessus = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest("[data-vaul-drawer]") != null, [n.x + n.width / 2, n.y + n.height / 2]);
  expect(dessus).toBe(false);
  const apres = await sheet.evaluate((e) => getComputedStyle(e, "::after").display);
  expect(apres).toBe("none");
  return { basPanneau: s.y + s.height, hautBarre: n.y, basBarre: n.y + n.height };
}

test("téléphone : « Signer » et photo se posent au-dessus de la barre de menu, qui reste visible", async ({ page, isMobile }) => {
  test.skip(!isMobile, "téléphone seulement");
  await page.goto("?demo=1#/mes-lv");
  const signer = await ouvrirSigner(page);
  const b = await bords(page, signer);
  expect(Math.abs(b.basPanneau - b.hautBarre)).toBeLessThanOrEqual(1);
  await page.keyboard.press("Escape");

  await page.getByRole("listitem").filter({ hasText: "KER-03042" }).getByRole("button", { name: /^KER-03042/ }).click();
  await page.getByRole("button", { name: /^Photos de la ligne 1/ }).first().click();
  const photo = page.getByRole("dialog", { name: "Photo" });
  await expect(photo).toBeVisible();
  await page.waitForTimeout(600);
  const p = await bords(page, photo);
  expect(Math.abs(p.basPanneau - p.hautBarre)).toBeLessThanOrEqual(1);
});

/** Pile d'éléments au point : aucun voile ni flou ; la barre (ou un de ses enfants) est dessus. */
async function barreDessus(page: Page, x: number, y: number) {
  return page.evaluate(([xx, yy]) => {
    const pile = document.elementsFromPoint(xx, yy);
    return {
      barreEnHaut: !!pile[0]?.closest('nav[aria-label="Navigation rapide"]'),
      voile: pile.some((el) => el.hasAttribute("data-vaul-overlay")),
      flou: pile.filter((el) => el.closest('nav[aria-label="Navigation rapide"]') == null && el !== document.body && el !== document.documentElement).some((el) => !["none", ""].includes(getComputedStyle(el).backdropFilter)),
    };
  }, [x, y]);
}

test("téléphone : barre NETTE et CLIQUABLE sous un panneau ; « Bon » depuis la Liste = panneau fermé ET page Bon", async ({ page, isMobile }) => {
  test.skip(!isMobile, "téléphone seulement");
  await page.goto("?demo=1#/mes-lv");
  const signer = await ouvrirSigner(page);
  const nav = page.getByRole("navigation", { name: "Navigation rapide" });
  // Plus inerte : lisible aux lecteurs d'écran pendant le panneau.
  await expect(nav).toBeVisible();
  const n = (await nav.boundingBox())!;
  for (const y of [n.y + n.height / 2, n.y + n.height - 2]) expect(await barreDessus(page, n.x + n.width / 2, y)).toEqual({ barreEnHaut: true, voile: false, flou: false });
  const voile = (await page.locator("[data-vaul-overlay]").boundingBox())!;
  expect(voile.y + voile.height).toBeLessThanOrEqual(n.y + 1);
  await expectNoAxeViolations(page);
  // Un seul toucher sur « Bon » : le panneau se ferme et la page passe sur Bon.
  const bon = (await nav.getByRole("tab").first().boundingBox())!;
  await page.mouse.click(bon.x + bon.width / 2, bon.y + bon.height / 2);
  await expect(signer).toBeHidden();
  await expect.poll(() => new URL(page.url()).hash).toBe("#/today");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("téléphone : onglet ACTIF touché sous un panneau = panneau fermé, on reste sur la page", async ({ page, isMobile }) => {
  test.skip(!isMobile, "téléphone seulement");
  await page.goto("?demo=1#/mes-lv");
  const signer = await ouvrirSigner(page);
  const liste = (await page.getByRole("navigation", { name: "Navigation rapide" }).getByRole("tab", { selected: true }).boundingBox())!;
  await page.mouse.click(liste.x + liste.width / 2, liste.y + liste.height / 2);
  await expect(signer).toBeHidden();
  await page.waitForTimeout(500);
  expect(new URL(page.url()).hash).toBe("#/mes-lv");
});

test("téléphone : panneau à formulaire (motif d'annulation) : changer d'onglet = même effet qu'un toucher en dehors", async ({ page, isMobile }) => {
  test.skip(!isMobile, "téléphone seulement");
  const ouvrir = async () => {
    const caseLettre = page.getByRole("listitem").filter({ hasText: "KER-03042" }).getByRole("checkbox");
    if ((await caseLettre.getAttribute("aria-checked")) !== "true") await caseLettre.click();
    await page.getByRole("region", { name: "Sélection" }).getByRole("button", { name: "Annuler la sélection" }).click();
    const fiche = page.getByRole("dialog", { name: /^Annuler/ });
    await expect(fiche).toBeVisible();
    await page.waitForTimeout(500);
    return fiche;
  };
  await page.goto("?demo=1#/mes-lv");
  // Référence : toucher en dehors (le voile) = panneau fermé, motif effacé, rien d'annulé.
  let fiche = await ouvrir();
  await fiche.getByLabel("Motif (facultatif)").fill("essai dehors");
  await page.mouse.click(200, 120);
  await expect(fiche).toBeHidden();
  fiche = await ouvrir();
  await expect(fiche.getByLabel("Motif (facultatif)")).toHaveValue("");
  // Même saisie, puis toucher « Documents » : panneau fermé, page Documents, rien d'annulé.
  await fiche.getByLabel("Motif (facultatif)").fill("essai onglet");
  const docs = (await page.getByRole("navigation", { name: "Navigation rapide" }).getByRole("tab").nth(2).boundingBox())!;
  await page.mouse.click(docs.x + docs.width / 2, docs.y + docs.height / 2);
  await expect(fiche).toBeHidden();
  await expect.poll(() => new URL(page.url()).hash).toBe("#/mes-documents");
  await page.goto("?demo=1#/mes-lv");
  await expect(page.getByRole("listitem").filter({ hasText: "KER-03042" })).toBeVisible();
  fiche = await ouvrir();
  await expect(fiche.getByLabel("Motif (facultatif)")).toHaveValue("");
});

test("téléphone : la signature du client couvre tout l'écran (du haut jusqu'au bas)", async ({ page, isMobile }) => {
  test.skip(!isMobile, "téléphone seulement");
  await page.goto("?demo=1#/mes-lv");
  const signer = await ouvrirSigner(page);
  await signer.getByRole("button", { name: /^Signer sur place/ }).first().click();
  const plein = page.getByRole("dialog", { name: "Signature du client" });
  await plein.getByRole("article").first().waitFor();
  await page.waitForTimeout(600);
  const s = (await plein.boundingBox())!;
  expect(Math.abs(s.y + s.height - page.viewportSize()!.height)).toBeLessThanOrEqual(1);
  // Manu 10/12/2026 : « il ne va pas jusqu'en haut » -> tout l'écran, « Valider » visible.
  expect(s.y).toBeLessThanOrEqual(1);
  const valider = (await plein.getByRole("button", { name: /^Valider/ }).boundingBox())!;
  expect(valider.y + valider.height).toBeLessThanOrEqual(page.viewportSize()!.height);
  expect(valider.y).toBeGreaterThan(page.viewportSize()!.height / 2);
});

test("ordinateur : fenêtre centrée inchangée, pas de barre du bas", async ({ page, isMobile }) => {
  test.skip(isMobile, "ordinateur seulement");
  await page.goto("?demo=1#/mes-lv");
  await page.getByRole("listitem").filter({ hasText: "KER-03042" }).getByRole("button", { name: /^KER-03042/ }).click();
  await page.getByRole("button", { name: /^Photos de la ligne 1/ }).first().click();
  const photo = page.getByRole("dialog", { name: "Photo" });
  await expect(photo).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Navigation rapide" })).toBeHidden();
  const s = (await photo.boundingBox())!;
  const vp = page.viewportSize()!;
  expect(Math.abs(s.y + s.height / 2 - vp.height / 2)).toBeLessThanOrEqual(40);
});

test.describe("captures 393 sombre", () => {
  test.skip(!DIR, "PM_DIR non défini");
  test.beforeEach(async ({ page, isMobile }) => {
    test.skip(!isMobile, "téléphone");
    await page.setViewportSize({ width: 393, height: 852 });
  });
  test("panneau Signer au-dessus du menu", async ({ page }) => {
    await page.goto("?demo=1&theme=sombre#/mes-lv");
    await ouvrirSigner(page);
    await page.screenshot({ path: `${DIR}/signer-393-sombre.png` });
  });
  for (const theme of ["sombre", "clair"] as const)
    test(`v2 : barre nette sous le panneau Signer (${theme})`, async ({ page }) => {
      await page.goto(`?demo=1&theme=${theme}#/mes-lv`);
      await ouvrirSigner(page);
      await page.screenshot({ path: `${DIR}/signer-393-${theme}-v2.png` });
    });
  test("panneau Photo au-dessus du menu", async ({ page }) => {
    await page.goto("?demo=1&theme=sombre#/mes-lv");
    await page.getByRole("listitem").filter({ hasText: "KER-03042" }).getByRole("button", { name: /^KER-03042/ }).click();
    await page.getByRole("button", { name: /^Photos de la ligne 1/ }).first().click();
    await page.getByRole("dialog", { name: "Photo" }).waitFor();
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${DIR}/photo-393-sombre.png` });
  });
  test("retour chargé : filet et icône de retour", async ({ page }) => {
    await page.goto("?demo=1&theme=sombre#/mes-lv");
    await nouvelleLettre(page);
    const tour = page.getByRole("article", { name: "Tour n°1" });
    for (const [quoi, texte] of [["chargement", "Lagny"], ["déchargement", "12 rue du Port, 93460 Gournay-sur-Marne"]] as const) {
      await tour.getByRole("button", { name: new RegExp(`Lieu de ${quoi}`) }).click();
      await page.getByLabel("Rechercher un lieu").fill(texte);
      await page.getByRole("button", { name: /Utiliser cette adresse/ }).first().click();
    }
    const action = tour.getByRole("button", { name: /^Ajouter un retour chargé vers / });
    await action.scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
    await tour.screenshot({ path: `${DIR}/retour-charge-393-sombre.png` });
  });
});
