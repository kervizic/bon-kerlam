/**
 * Panneaux du bas AU-DESSUS de la barre de menu (Manu 09/12/2026 : « Peut être passe au-dessus du
 * menu pour ne pas choquer ? », puis « Non pour tout c'est bien »). Téléphone seulement ; la
 * signature du client reste en plein écran ; l'ordinateur ne change pas.
 * Captures à la demande : PM_DIR=/chemin npx playwright test panneaux-menu --project=iphone
 */
import { expect, test, type Page } from "@playwright/test";
import { nouvelleLettre } from "./helpers/screens";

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

test("téléphone : barre NETTE sous un panneau ouvert ; toucher la barre ferme le panneau sans changer d'onglet", async ({ page, isMobile }) => {
  test.skip(!isMobile, "téléphone seulement");
  await page.goto("?demo=1#/mes-lv");
  const signer = await ouvrirSigner(page);
  const nav = page.locator('nav[aria-label="Navigation rapide"]');
  const n = (await nav.boundingBox())!;
  // Au centre de la barre puis en bas (zone de l'encoche) : le calque du dessus est le calque
  // transparent sans filtre ; aucun voile ni flou dans la pile (elementsFromPoint ignore la page,
  // rendue inerte par la modale, mais pas le voile).
  for (const y of [n.y + n.height / 2, n.y + n.height - 2]) {
    const pile = await page.evaluate(([x, yy]) =>
      document.elementsFromPoint(x, yy).map((el) => {
        const st = getComputedStyle(el);
        return { capte: el.hasAttribute("data-barre-capte"), voile: el.hasAttribute("data-vaul-overlay"), fond: st.backgroundColor, flou: st.backdropFilter, filtre: st.filter };
      }), [n.x + n.width / 2, y]);
    expect(pile[0]?.capte).toBe(true);
    expect(pile[0]?.fond).toBe("rgba(0, 0, 0, 0)");
    expect(pile[0]?.filtre).toBe("none");
    for (const c of pile) {
      expect(c.voile).toBe(false);
      expect(["none", ""]).toContain(c.flou);
    }
  }
  // Le voile s'arrête au bord haut de la barre.
  const voile = (await page.locator("[data-vaul-overlay]").boundingBox())!;
  expect(voile.y + voile.height).toBeLessThanOrEqual(n.y + 1);
  // Toucher l'onglet « Bon » (inactif) : le panneau se ferme, on reste sur la Liste.
  const bon = (await nav.locator("[role=tab]").first().boundingBox())!; // modale : hors arbre accessible
  await page.mouse.click(bon.x + bon.width / 2, bon.y + bon.height / 2);
  await expect(signer).toBeHidden();
  await page.waitForTimeout(800);
  expect(new URL(page.url()).hash).toBe("#/mes-lv");
});

test("téléphone : la signature du client reste en plein écran (jusqu'au bas de l'écran)", async ({ page, isMobile }) => {
  test.skip(!isMobile, "téléphone seulement");
  await page.goto("?demo=1#/mes-lv");
  const signer = await ouvrirSigner(page);
  await signer.getByRole("button", { name: "Signer sur ce téléphone" }).click();
  const plein = page.getByRole("dialog", { name: "Signature du client" });
  await plein.getByRole("article").first().waitFor();
  await page.waitForTimeout(600);
  const s = (await plein.boundingBox())!;
  expect(Math.abs(s.y + s.height - page.viewportSize()!.height)).toBeLessThanOrEqual(1);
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
