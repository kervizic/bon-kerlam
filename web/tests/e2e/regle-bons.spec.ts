/**
 * Règle des bons (0056, Manu 11/12/2026) : « A la place de terminer on met vailder. Et tant
 * qu'on a pas cliqué sur valider ou signer pas de nouveaux bon meme si on change de jours. »,
 * « pas possible de valider sans client date. Ok sans contact complet ou tour. », « La date ne
 * bouge pas mais est signalée en orange. »
 * Captures : RB_DIR=/chemin npx playwright test regle-bons --project=mobile
 */
import { expect, test, type Page } from "@playwright/test";
import { expectNoAxeViolations } from "./helpers/axe";
import { nouvelleLettre } from "./helpers/screens";

const DIR = process.env.RB_DIR;

async function capture(page: Page, nom: string, isMobile: boolean) {
  if (!DIR || !isMobile) return;
  await page.waitForTimeout(450);
  await page.screenshot({ path: `${DIR}/${nom}-393-sombre.png` });
}

test.beforeEach(async ({ page, isMobile }) => {
  if (DIR && isMobile) await page.setViewportSize({ width: 393, height: 852 });
});

const numero = (page: Page) => page.locator("#page-title > span:not(.sr-only)");
const valider = (page: Page) => page.getByRole("group", { name: "Fin du bon" }).getByRole("button", { name: "Valider le bon" });

/** Bon neuf (client du dernier bon repris), sans tour. */
async function bonNeuf(page: Page) {
  await page.goto("?demo=1&theme=sombre#/mes-lv");
  await nouvelleLettre(page);
  await expect(numero(page)).toHaveText(/^KER-\d+$/);
  return (await numero(page).textContent()) ?? "";
}

test.describe("« Valider » (ex « Terminer »)", () => {
  test("bouton « Valider » à la place de « Terminer »", async ({ page, isMobile }) => {
    await bonNeuf(page);
    await expect(valider(page)).toHaveText("Valider");
    await expect(page.getByRole("button", { name: /Terminer/ })).toHaveCount(0);
    await valider(page).scrollIntoViewIfNeeded();
    await capture(page, "bouton-valider", isMobile);
  });

  test("refusé sans client : message, fiche ouverte sur le client ; le bon reste en cours", async ({ page, isMobile }) => {
    const n = await bonNeuf(page);
    await page.locator("div:has(> #f_client_search)").getByRole("button", { name: "Effacer" }).click();
    await expect(page.locator("#f_client_search")).toHaveValue("");
    await valider(page).click();
    await expect(page.getByText("Choisissez le client avant de valider.")).toBeVisible();
    await expect(page.getByRole("dialog", { name: /^Valider KER-/ })).toHaveCount(0);
    await expect(page.locator("#f_client_search")).toBeFocused();
    await expect(numero(page)).toHaveText(n);
    await expectNoAxeViolations(page);
    await capture(page, "refus-sans-client", isMobile);
  });

  test("refusé sans date", async ({ page }) => {
    await bonNeuf(page);
    await page.locator("#f-date").fill("");
    await valider(page).click();
    await expect(page.getByText("Indiquez la date avant de valider.")).toBeVisible();
    await expect(page.getByRole("dialog", { name: /^Valider KER-/ })).toHaveCount(0);
  });

  test("accepté sans tour et sans contact ; puis UN seul bon suivant, toujours le même ensuite", async ({ page }) => {
    const n = await bonNeuf(page);
    const effacerContact = page.locator("div:has(> #f_interlocuteur_search)").getByRole("button", { name: "Effacer" });
    if (await effacerContact.count()) await effacerContact.click();
    await valider(page).click();
    const conf = page.getByRole("dialog", { name: `Valider ${n} ?` });
    await expect(conf).toBeVisible();
    await conf.getByRole("button", { name: "Valider", exact: true }).click();
    await expect(page.getByText(`${n} validé : à signer quand vous voulez.`)).toBeVisible();
    await expect(numero(page)).not.toHaveText(n);
    const suivant = (await numero(page).textContent()) ?? "";
    expect(suivant).toMatch(/^KER-\d+$/);
    // Revenir sur Aujourd'hui (ouverture suivante) : le même bon, aucun en plus.
    for (let i = 0; i < 2; i++) {
      await page.evaluate(() => (window.location.hash = "#/mes-lv"));
      await page.evaluate(() => (window.location.hash = "#/today"));
      await expect(numero(page)).toHaveText(suivant);
    }
  });
});

test("le lendemain : même bon (avec ses tours), date inchangée signalée en orange, aucun bon en plus", async ({ page, isMobile }) => {
  await page.clock.install({ time: new Date("2026-12-11T09:00:00+01:00") });
  await page.goto("?demo=1&theme=sombre#/today");
  await expect(numero(page)).toHaveText(/^KER-\d+$/);
  const n = (await numero(page).textContent()) ?? "";
  await expect(page.getByRole("article", { name: "Tour n°1" })).toBeVisible();
  await expect(page.getByText("Ce n'est pas la date du jour.")).toHaveCount(0);
  // Le lendemain (appli restée ouverte puis rouverte sur Aujourd'hui).
  await page.clock.setSystemTime(new Date("2026-12-12T07:30:00+01:00"));
  await page.evaluate(() => (window.location.hash = "#/mes-lv"));
  await page.evaluate(() => (window.location.hash = "#/today"));
  await expect(numero(page)).toHaveText(n);
  await expect(page.getByRole("article", { name: "Tour n°1" })).toBeVisible();
  // Téléphone : la fiche peut être repliée (bon avec tours) ; son résumé montre alors la date
  // en orange. On la déplie pour voir le champ et la mention.
  const fiche = page.locator("[aria-controls='fiche-contenu']");
  if ((await fiche.count()) && (await fiche.first().getAttribute("aria-expanded")) === "false") await fiche.first().click();
  await expect(page.locator("#f-date")).toHaveValue("2026-12-11");
  await expect(page.getByText("Ce n'est pas la date du jour.")).toBeVisible();
  await expect(page.locator("#f-date")).toHaveClass(/text-brand-text/);
  await expectNoAxeViolations(page);
  await page.locator("#f-date").scrollIntoViewIfNeeded();
  await capture(page, "date-autre-jour-orange", isMobile);
});
