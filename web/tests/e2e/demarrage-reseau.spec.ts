/**
 * Démarrage sur réseau faible ou absent (Manu 13/12/2026 : « Le site n'etait pas censé fonctionner
 * sans reseau ? Avec un faible reseau data j'ai une page blanche », « Ou noir »).
 * - écran de démarrage (logo, « Ouverture… ») visible tout de suite, sans JS ni réseau ;
 * - configuration (/assets/config.js) gardée par le service worker : plus bloquante ;
 * - au-delà de 6 s : message « réseau lent » et « Réessayer » ; JAMAIS d'effacement du cache ;
 * - effacement seulement sur une vraie erreur d'un de nos fichiers.
 * Captures : DR_DIR=/chemin npx playwright test demarrage-reseau --project=mobile
 */
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { expectNoAxeViolations } from "./helpers/axe";

const DIR = process.env.DR_DIR;
const CLE_RECUP = "bon_blank_recovered";

/** /assets/config.js : ne répond jamais (ou après `ms`). */
async function configLente(context: BrowserContext, ms: number | null) {
  await context.route("**/assets/config.js", async (route) => {
    if (ms == null) return; // jamais de réponse
    await new Promise((r) => setTimeout(r, ms));
    await route.continue().catch(() => undefined);
  });
}

async function etatCache(page: Page) {
  return page.evaluate(async () => ({
    caches: (await caches.keys()).sort(),
    sw: (await navigator.serviceWorker.getRegistrations()).length,
  }));
}

/** Première visite complète : service worker actif, contrôlant la page, configuration en cache. */
async function installer(page: Page, theme = "clair") {
  await page.goto(`?demo=1&theme=${theme}#/today`);
  await expect(page.locator("#page-title")).toBeVisible({ timeout: 20_000 });
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect(page.locator("#page-title")).toBeVisible({ timeout: 20_000 });
  await expect.poll(() => page.evaluate(async () => (await caches.keys()).some((k) => k.endsWith("-config"))), { timeout: 15_000 }).toBe(true);
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
}

test.describe("démarrage sur réseau faible", () => {
  test("configuration qui ne répond pas (première visite) : écran de démarrage tout de suite, puis « réseau lent » et « Réessayer » ; rien n'est effacé", async ({ page, context, isMobile }) => {
    if (DIR && isMobile) await page.setViewportSize({ width: 393, height: 852 });
    await configLente(context, null);
    await page.goto("?demo=1&theme=clair#/today", { waitUntil: "commit" });
    const ecran = page.getByRole("status").filter({ hasText: "Ouverture…" });
    await expect(ecran).toBeVisible({ timeout: 3000 });
    await expect(page.getByRole("img", { name: "KERLAM" })).toBeVisible();
    await expect(page.getByText("Le réseau est lent.", { exact: false })).toBeHidden();
    if (DIR && isMobile) await page.screenshot({ path: `${DIR}/demarrage-393-clair.png` });
    await expect(page.getByText("Le réseau est lent. L'application s'ouvrira dès qu'il répondra.")).toBeVisible({ timeout: 9000 });
    const reessayer = page.getByRole("button", { name: "Réessayer" });
    await expect(reessayer).toBeVisible();
    expect((await reessayer.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await expectNoAxeViolations(page);
    if (DIR && isMobile) await page.screenshot({ path: `${DIR}/reseau-lent-393-clair.png` });
    // Toujours rien d'effacé, même longtemps après (ancien garde-fou : effacement à 8 s).
    await page.waitForTimeout(4000);
    expect(await page.evaluate((k) => sessionStorage.getItem(k), CLE_RECUP)).toBeNull();
  });

  test("configuration qui répond en 10 s : l'appli s'ouvre ensuite, sans rien effacer", async ({ page, context }) => {
    await configLente(context, 10_000);
    await page.goto("?demo=1#/today", { waitUntil: "commit" });
    await expect(page.getByText("Ouverture…")).toBeVisible({ timeout: 3000 });
    await expect(page.locator("#page-title")).toBeVisible({ timeout: 25_000 });
    expect(await page.evaluate((k) => sessionStorage.getItem(k), CLE_RECUP)).toBeNull();
  });

  test("appli déjà installée, configuration qui ne répond pas : ouverture immédiate (configuration du téléphone)", async ({ page, context, browserName }) => {
    test.skip(browserName !== "chromium", "requêtes du service worker interceptables seulement sous Chromium");
    await installer(page);
    const avant = await etatCache(page);
    await configLente(context, null);
    const t0 = Date.now();
    await page.reload();
    await expect(page.locator("#page-title")).toBeVisible({ timeout: 8000 });
    expect(Date.now() - t0).toBeLessThan(6000);
    expect(await etatCache(page)).toEqual(avant); // rien d'effacé
  });

  test("appli déjà installée, hors ligne complet : l'appli s'ouvre sur le bon du téléphone, rien d'effacé, aucun bon en plus", async ({ page, context, browserName }) => {
    test.skip(browserName === "webkit", "émulation hors réseau de WebKit (constaté le 10/12/2026)");
    await installer(page);
    const numero = await page.locator("#page-title > span:not(.sr-only)").textContent();
    const avant = await etatCache(page);
    await context.setOffline(true);
    await page.reload();
    await expect(page.locator("#page-title")).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText("Configuration indisponible")).toHaveCount(0);
    await expect(page.locator("#page-title > span:not(.sr-only)")).toHaveText(numero ?? "");
    expect(await etatCache(page)).toEqual(avant);
    await context.setOffline(false);
  });

  test("mise à niveau : service worker actif sans configuration en cache (ancienne version) ; avec réseau, ouverture puis configuration gardée", async ({ page, context, browserName }) => {
    test.skip(browserName !== "chromium", "requêtes du service worker interceptables seulement sous Chromium");
    await installer(page);
    await page.evaluate(async () => {
      for (const k of await caches.keys()) if (k.endsWith("-config")) await caches.delete(k);
    });
    await configLente(context, 2000); // réseau faible mais présent
    await page.reload();
    await expect(page.locator("#page-title")).toBeVisible({ timeout: 15_000 });
    await expect.poll(() => page.evaluate(async () => (await caches.keys()).some((k) => k.endsWith("-config"))), { timeout: 15_000 }).toBe(true);
    // Ouverture suivante, réseau muet : immédiate.
    await context.unroute("**/assets/config.js");
    await configLente(context, null);
    await page.reload();
    await expect(page.locator("#page-title")).toBeVisible({ timeout: 8000 });
  });

  test("vraie erreur d'un de nos fichiers (introuvable) : service worker et cache vidés, un seul rechargement", async ({ page, context }) => {
    let refus = 0;
    await context.route(/\/assets\/main-[^/]+\.js$/, (route) => (refus++, route.fulfill({ status: 404, body: "" })));
    await page.goto("?demo=1#/today");
    await expect.poll(() => page.evaluate((k) => sessionStorage.getItem(k), CLE_RECUP), { timeout: 10_000 }).toBe("1");
    await page.waitForTimeout(2500);
    expect(refus).toBe(2); // chargement + UN rechargement, jamais de boucle
  });
});

test("captures sombre : écran de démarrage et « réseau lent »", async ({ page, context, isMobile }) => {
  test.skip(!DIR || !isMobile, "DR_DIR non défini");
  await page.setViewportSize({ width: 393, height: 852 });
  await configLente(context, null);
  await page.goto("?demo=1&theme=sombre#/today", { waitUntil: "commit" });
  await expect(page.getByText("Ouverture…")).toBeVisible({ timeout: 3000 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${DIR}/demarrage-393-sombre.png` });
  await expect(page.getByRole("button", { name: "Réessayer" })).toBeVisible({ timeout: 9000 });
  await page.screenshot({ path: `${DIR}/reseau-lent-393-sombre.png` });
});
