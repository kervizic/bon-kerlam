/**
 * Hors réseau à froid, démarrage RÉEL (hors démo : session supabase, profil, fiche, bon) sur l'API
 * simulée (/e2e-api, helpers/api-simulee). Manu 13/12/2026, iPhone en mode avion : « Ca ne
 * fonctionne pas hors reseau » (squelette « Ouverture de la session… » sans fin, puis déconnexion).
 * - WebKit : la coupure de Playwright empêche le service worker lui-même de servir la page ; on
 *   coupe donc l'API côté serveur (cookie e2e_coupure) : réseau « présent » mais muet.
 * - Chromium : coupure réelle (mode avion).
 * Critère : en moins de 7 s, l'onglet Bon (ou « Pas de réseau ») ; jamais le squelette seul, jamais
 * l'écran de connexion, aucun bon créé.
 * Captures : HR_DIR=/chemin npx playwright test hors-reseau-iphone --project=iphone
 */
import { randomUUID } from "node:crypto";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { expectNoAxeViolations } from "./helpers/axe";
import { sessionE2E } from "./helpers/api-simulee";

const DIR = process.env.HR_DIR;
const CLE_SESSION = "undefined"; // clé réelle de la session en production (storageKey undefined explicite)
const BASE = "http://localhost:" + (process.env.PW_PORT ?? 4180);

async function identifier(context: BrowserContext) {
  const id = randomUUID();
  await context.addCookies([{ name: "e2e_id", value: id, url: BASE }]);
  return id;
}
const couper = (context: BrowserContext) => context.addCookies([{ name: "e2e_coupure", value: "1", url: BASE }]);
async function journal(context: BrowserContext, id: string): Promise<string[]> {
  return (await context.request.get(`${BASE}/e2e-api/__journal?id=${id}`)).json();
}
const ecrituresBon = (l: string[]) => l.filter((x) => /lettres_voiture|ouvrir_bon/.test(x)).length;

/** Ouverture complète avec réseau, theme donné : service worker actif, configuration et fiche gardées. */
async function installer(context: BrowserContext, theme: string): Promise<Page> {
  await context.addInitScript(
    ([k, s, t]) => {
      if (!localStorage.getItem(k)) localStorage.setItem(k, s);
      localStorage.setItem("bon_theme", t);
    },
    [CLE_SESSION, JSON.stringify(sessionE2E(-60)), theme] as const,
  );
  const page = await context.newPage();
  await page.goto("/#/today");
  await expect(page.locator("#page-title")).toContainText("KER-03042", { timeout: 20_000 });
  await page.evaluate(async () => void (await navigator.serviceWorker.ready));
  await page.reload();
  await expect(page.locator("#page-title")).toContainText("KER-03042", { timeout: 20_000 });
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 15_000 }).toBe(true);
  await expect.poll(() => page.evaluate(async () => (await caches.keys()).some((k) => k.endsWith("-config"))), { timeout: 15_000 }).toBe(true);
  // Jeton expiré : son rafraîchissement échouera hors réseau.
  await page.evaluate(([k]) => {
    const s = JSON.parse(localStorage.getItem(k)!);
    s.expires_at = Math.floor(Date.now() / 1000) - 60;
    localStorage.setItem(k, JSON.stringify(s));
  }, [CLE_SESSION] as const);
  await page.close();
  return page;
}

/** Ouverture à froid ; rend le délai d'apparition de l'écran utile. */
async function ouvrirAFroid(context: BrowserContext) {
  const page = await context.newPage();
  const t0 = Date.now();
  await page.goto("/#/today").catch(() => undefined);
  const utile = page.locator("#page-title").or(page.getByText("Pas de réseau", { exact: true }));
  await expect(utile.first()).toBeVisible({ timeout: 7000 });
  return { page, ms: Date.now() - t0 };
}

async function jamaisBloque(page: Page) {
  await page.waitForTimeout(1500);
  await expect(page.getByText("Ouverture de la session…")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Connexion", exact: true })).toHaveCount(0);
}

for (const theme of ["clair", "sombre"] as const) {
  test(`serveur muet à froid, jeton expiré : onglet Bon en moins de 7 s, jamais déconnecté, aucun bon créé (${theme})`, async ({ context, isMobile }) => {
    const id = await identifier(context);
    await installer(context, theme);
    const avant = await journal(context, id);
    await couper(context);
    const { page, ms } = await ouvrirAFroid(context);
    expect(ms).toBeLessThan(7000);
    await expect(page.locator("#page-title")).toBeVisible();
    await expect(page.getByRole("navigation").first()).toBeVisible();
    await jamaisBloque(page);
    await expectNoAxeViolations(page);
    if (DIR && isMobile) await page.screenshot({ path: `${DIR}/hors-reseau-bon-${theme}.png` });
    // Rien d'écrit pendant la coupure (aucun bon créé ni demandé).
    expect(ecrituresBon(await journal(context, id))).toBe(ecrituresBon(avant));
  });
}

test("mode avion réel (Chromium) à froid, jeton expiré : onglet Bon en moins de 7 s", async ({ context, browserName }) => {
  test.skip(browserName !== "chromium", "coupure de Playwright : sous WebKit, le service worker ne sert plus la page");
  await identifier(context);
  await installer(context, "clair");
  await context.setOffline(true);
  const { page, ms } = await ouvrirAFroid(context);
  expect(ms).toBeLessThan(7000);
  await expect(page.locator("#page-title")).toBeVisible();
  await jamaisBloque(page);
  await context.setOffline(false);
});

for (const theme of ["clair", "sombre"] as const) {
  test(`rien de connu sur ce téléphone, serveur muet : « Pas de réseau » et « Réessayer » en moins de 7 s (${theme})`, async ({ context, isMobile }) => {
    await identifier(context);
    // Session enregistrée mais ni profil ni fiche connus sur ce téléphone.
    await context.addInitScript(
      ([k, s, t]) => {
        localStorage.setItem(k, s);
        localStorage.setItem("bon_theme", t);
      },
      [CLE_SESSION, JSON.stringify(sessionE2E(-60)), theme] as const,
    );
    await couper(context);
    const { page, ms } = await ouvrirAFroid(context);
    expect(ms).toBeLessThan(7000);
    await expect(page.getByText("Pas de réseau", { exact: true })).toBeVisible();
    await expect(page.getByText("Ouvrez l'application une première fois avec du réseau.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Réessayer" })).toBeVisible();
    await jamaisBloque(page);
    await expectNoAxeViolations(page);
    if (DIR && isMobile) await page.screenshot({ path: `${DIR}/hors-reseau-rien-de-connu-${theme}.png` });
  });
}
