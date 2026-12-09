/** « + Ajouter un retour chargé vers … » et récapitulatif sans « Aller » (Manu 09/12/2026). */
import { expect, test } from "@playwright/test";
import { nouvelleLettre } from "./helpers/screens";
import { expectNoAxeViolations } from "./helpers/axe";

const DIR = process.env.RC_DIR;

async function lieu(page: import("@playwright/test").Page, tour: import("@playwright/test").Locator, quoi: "chargement" | "déchargement", texte: string) {
  await tour.getByRole("button", { name: new RegExp(`Lieu de ${quoi}`) }).click();
  await page.getByLabel("Rechercher un lieu").fill(texte);
  await page.getByRole("button", { name: /Utiliser cette adresse/ }).click();
}

test("action masquée tant que les deux lieux manquent ; texte « + » ; clic = partie Retour ; nom long à 320 px", async ({ page, isMobile }) => {
  if (isMobile) await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("?demo=1#/mes-lv");
  await nouvelleLettre(page);
  const tour = page.getByRole("article", { name: "Tour n°1" });
  const long = "Plateforme de recyclage des matériaux inertes de Saint-Thibault-des-Vignes";
  await lieu(page, tour, "chargement", `${long}, 77400 Saint-Thibault`);
  await expect(tour.getByRole("button", { name: /retour chargé/i })).toHaveCount(0); // masquée, pas grisée
  await lieu(page, tour, "déchargement", "12 rue du Port, 93460 Gournay-sur-Marne");
  const action = tour.getByRole("button", { name: `Ajouter un retour chargé vers ${long}` });
  await expect(action).toBeVisible();
  // Même brique que « + Ajouter une ligne » : action en texte orange, sans cadre, juste dessous.
  const ligne = tour.getByRole("button", { name: "Ajouter une ligne" }).first();
  const [sa, sl] = await Promise.all([action, ligne].map((l) => l.evaluate((e) => { const s = getComputedStyle(e); return `${s.color}|${s.borderTopWidth}|${s.fontWeight}`; })));
  expect(sa).toBe(sl);
  const ba = (await action.boundingBox())!, bl = (await ligne.boundingBox())!;
  expect(ba.y).toBeGreaterThan(bl.y);
  expect(ba.y - (bl.y + bl.height)).toBeLessThanOrEqual(8);
  // Nom long : deux lignes propres, rien ne déborde.
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
  if (isMobile) expect(ba.height).toBeGreaterThan(48);
  if (DIR && isMobile) await tour.screenshot({ path: `${DIR}/tour-retour-320.png` });
  await expectNoAxeViolations(page);
  await action.click();
  await expect(tour.getByRole("heading", { name: "Retour" })).toBeVisible();
  await expect(tour.getByRole("button", { name: "Supprimer le retour" })).toBeVisible();
  await expect(tour.getByRole("button", { name: /retour chargé/i })).toHaveCount(0);
});
