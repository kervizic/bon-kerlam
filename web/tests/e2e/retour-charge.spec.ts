/** « ↩ Ajouter un retour chargé vers … » après un filet (v2) et récapitulatif sans « Aller » (Manu 09/12/2026). */
import { expect, test } from "@playwright/test";
import { nouvelleLettre } from "./helpers/screens";
import { expectNoAxeViolations } from "./helpers/axe";

const DIR = process.env.RC_DIR;

async function lieu(page: import("@playwright/test").Page, tour: import("@playwright/test").Locator, quoi: "chargement" | "déchargement", texte: string) {
  await tour.getByRole("button", { name: new RegExp(`Lieu de ${quoi}`) }).click();
  await page.getByLabel("Rechercher un lieu").fill(texte);
  await page.getByRole("button", { name: /Utiliser cette adresse/ }).click();
}

test("action masquée tant que les deux lieux manquent ; filet + icône de retour (v2) ; clic = partie Retour ; nom long à 320 px", async ({ page, isMobile }) => {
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
  // v2 (Manu) : icône de retour (↩, Undo2) à la place du « + », et filet de séparation au-dessus.
  await expect(action.locator("svg.lucide-undo-2")).toHaveCount(1);
  await expect(action.locator("svg.lucide-plus")).toHaveCount(0);
  const filet = tour.locator("[data-filet-retour]");
  const fa = await filet.evaluate((e) => { const s = getComputedStyle(e); return { w: s.borderTopWidth, c: s.borderTopColor, x: e.getBoundingClientRect().width }; });
  const carte = (await tour.boundingBox())!;
  expect(fa.w).toBe("1px");
  expect(fa.x).toBeGreaterThan(carte.width - 4); // pleine largeur de la carte
  const fb = (await filet.boundingBox())!;
  expect(fb.y).toBeGreaterThan(bl.y + bl.height - 1);
  expect(ba.y).toBeGreaterThan(fb.y);
  // Nom long : deux lignes propres, rien ne déborde.
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
  if (isMobile) expect(ba.height).toBeGreaterThan(48);
  if (DIR && isMobile) await tour.screenshot({ path: `${DIR}/tour-retour-320.png` });
  await expectNoAxeViolations(page);
  await action.click();
  await expect(tour.getByRole("heading", { name: "Retour" })).toBeVisible();
  // Même filet que celui du bloc Retour.
  const bloc = tour.getByRole("heading", { name: "Retour" }).locator("xpath=../..");
  const fr = await bloc.evaluate((e) => { const s = getComputedStyle(e); return { w: s.borderTopWidth, c: s.borderTopColor }; });
  expect(fr).toEqual({ w: fa.w, c: fa.c });
  await expect(tour.getByRole("button", { name: "Supprimer le retour" })).toBeVisible();
  await expect(tour.getByRole("button", { name: /retour chargé/i })).toHaveCount(0);
});
