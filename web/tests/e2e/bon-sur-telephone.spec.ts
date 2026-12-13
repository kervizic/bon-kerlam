/**
 * Bon sur le téléphone (Manu 13/12/2026) : le chauffeur travaille une journée sans réseau sur son
 * bon complet ; tout remonte au retour du réseau, sans doublon, sans perte, sans bon en plus.
 * Démarrage réel hors démo sur l'API simulée à état (helpers/api-simulee) ; coupure par cookie
 * (WebKit compris : réseau « présent » mais muet). Captures : BT_DIR=/chemin … --project=iphone
 */
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test as base, type BrowserContext, type Page } from "@playwright/test";
import { expectNoAxeViolations } from "./helpers/axe";
import { E2E, sessionE2E } from "./helpers/api-simulee";

/**
 * Contexte à stockage PERSISTANT (sur disque), comme un vrai téléphone. En CI, le processus réseau
 * de WebKit plante parfois (« WebKit encountered an internal error ») ; dans un contexte éphémère,
 * il emporte alors tout le stockage en mémoire (session, copie du bon, journal), ce qu'un téléphone
 * ne vit jamais : les tests échouaient pour une raison étrangère à l'appli.
 */
const test = base.extend({
  context: async ({ playwright, browserName, viewport, userAgent, isMobile, hasTouch, deviceScaleFactor, baseURL, locale, timezoneId, colorScheme }, fournir) => {
    const dossier = await mkdtemp(join(tmpdir(), "bon-tel-"));
    const ctx = await playwright[browserName].launchPersistentContext(dossier, {
      viewport, userAgent, isMobile, hasTouch, deviceScaleFactor, baseURL, locale, timezoneId, colorScheme,
    });
    await fournir(ctx);
    await ctx.close();
    await rm(dossier, { recursive: true, force: true });
  },
});

const DIR = process.env.BT_DIR;
const BASE = "http://localhost:" + (process.env.PW_PORT ?? 4180);
const CLE_SESSION = "undefined"; // clé réelle de la session en production

type Ligne = Record<string, unknown> & { id: number };
interface EtatServeur { lvs: Ligne[]; tours: Ligne[]; lignes: Ligne[]; refus: unknown[] }

async function ouvrirContexte(context: BrowserContext, theme = "clair") {
  const id = randomUUID();
  await context.addCookies([{ name: "e2e_id", value: id, url: BASE }]);
  await context.addInitScript(
    ([k, s, t]) => {
      if (!localStorage.getItem(k) && !sessionStorage.getItem("deconnecte")) localStorage.setItem(k, s);
      localStorage.setItem("bon_theme", t);
    },
    [CLE_SESSION, JSON.stringify(sessionE2E(3600, E2E.email, id)), theme] as const,
  );
  const serveur = {
    etat: async (): Promise<EtatServeur> => (await context.request.get(`${BASE}/e2e-api/__etat?id=${id}`)).json(),
    bureau: async (p: unknown) => context.request.post(`${BASE}/e2e-api/__bureau?id=${id}`, { data: p }),
    // Coupure côté serveur, par état (sous WebKit, les cookies d'une page rouverte ne partent pas toujours).
    couper: async () => void (await context.request.post(`${BASE}/e2e-api/__coupure?id=${id}&on=1`)),
    retablir: async () => void (await context.request.post(`${BASE}/e2e-api/__coupure?id=${id}&on=0`)),
    id,
  };
  return serveur;
}

/** Première ouverture avec réseau : bon en cours KER-03042, service worker actif. */
async function installer(context: BrowserContext): Promise<Page> {
  const page = await context.newPage();
  await page.goto("/#/today");
  await expect(page.locator("#page-title")).toContainText(E2E.numero, { timeout: 20_000 });
  await page.evaluate(async () => void (await navigator.serviceWorker.ready));
  return page;
}

/** Réouverture « à froid » (appli fermée puis rouverte). */
async function rouvrir(context: BrowserContext, avant: Page): Promise<Page> {
  await avant.close();
  const page = await context.newPage();
  await page.goto("/#/today");
  await expect(page.locator("#page-title")).toBeVisible({ timeout: 10_000 });
  return page;
}

const quantite = (page: Page, n = 1) => page.getByLabel(`Quantité de la ligne ${n}`).first();
/** Saisies au journal du téléphone (base IndexedDB « …-bon », magasin « entrees »). */
const saisiesAuJournal = (page: Page) =>
  page.evaluate(async () => {
    const nom = (await indexedDB.databases()).map((d) => d.name ?? "").find((n) => n.endsWith("-bon"));
    if (!nom) return 0;
    return new Promise<number>((ok) => {
      const r = indexedDB.open(nom);
      r.onsuccess = () => {
        const db = r.result;
        if (!db.objectStoreNames.contains("entrees")) return ok(0);
        const c = db.transaction("entrees").objectStore("entrees").count();
        c.onsuccess = () => {
          ok(c.result);
          db.close();
        };
      };
      r.onerror = () => ok(0);
    });
  });
/** Saisie d'une quantité, puis le temps de l'écrire au journal du téléphone. */
async function saisirQuantite(page: Page, v: string) {
  await quantite(page).fill(v);
  await quantite(page).blur();
  await page.waitForTimeout(600);
}

test.describe("bon sur le téléphone, sans réseau", () => {
  test("tour et ligne créés sans réseau, appli fermée puis rouverte, retour du réseau : tout part, sans doublon", async ({ context }) => {
    const s = await ouvrirContexte(context);
    let page = await installer(context);
    await s.couper();
    page = await rouvrir(context, page);
    await expect(page.locator("#page-title")).toContainText(E2E.numero); // le bon complet du téléphone
    await page.getByRole("button", { name: "Ajouter un tour" }).first().click();
    await expect(page.getByRole("article", { name: "Tour n°1" })).toBeVisible();
    // Le tour et sa ligne sont créés (au journal) avant la saisie, au rythme d'un humain.
    await expect.poll(() => saisiesAuJournal(page), { timeout: 10_000 }).toBeGreaterThanOrEqual(2);
    await saisirQuantite(page, "3");
    // Appli fermée puis rouverte, toujours sans réseau : la saisie est là.
    page = await rouvrir(context, page);
    await expect(page.getByRole("article", { name: "Tour n°1" })).toBeVisible();
    await expect(quantite(page)).toHaveValue("3");
    expect((await s.etat()).tours).toHaveLength(0);
    // Retour du réseau : réouverture, envoi dans l'ordre.
    await s.retablir();
    page = await rouvrir(context, page);
    await expect.poll(async () => (await s.etat()).lignes.map((l) => Number(l.quantite)), { timeout: 15_000 }).toEqual([3]);
    const e = await s.etat();
    expect(e.tours).toHaveLength(1);
    expect(e.tours[0]!.lv_id).toBe(42);
    expect(e.lvs).toHaveLength(1); // aucun bon en plus
    await expect(page.getByRole("article", { name: "Tour n°1" })).toBeVisible();
  });

  test("Valider sans réseau : bon suivant provisoire, saisie dessus ; au retour, validation puis bon suivant, saisie rattachée", async ({ context }) => {
    const s = await ouvrirContexte(context);
    await s.bureau({ lv: { client_id: 1 } });
    let page = await installer(context);
    await s.couper();
    page = await rouvrir(context, page);
    await page.getByRole("group", { name: "Fin du bon" }).getByRole("button", { name: "Valider le bon" }).click();
    await page.getByRole("dialog", { name: `Valider ${E2E.numero} ?` }).getByRole("button", { name: "Valider", exact: true }).click();
    await expect(page.locator("#page-title")).toContainText("Numéro attribué à la connexion", { timeout: 10_000 });
    await page.getByRole("button", { name: "Ajouter un tour" }).first().click();
    await expect(page.getByRole("article", { name: "Tour n°1" })).toBeVisible();
    expect((await s.etat()).lvs.find((l) => l.id === 42)!.statut).toBe("en_cours");
    await s.retablir();
    page = await rouvrir(context, page);
    await expect.poll(async () => (await s.etat()).lvs.length, { timeout: 15_000 }).toBe(2);
    const e = await s.etat();
    const suivant = e.lvs.find((l) => l.id !== 42)!;
    expect(e.lvs.find((l) => l.id === 42)!.statut).toBe("a_signer");
    expect(suivant.statut).toBe("en_cours");
    await expect.poll(async () => (await s.etat()).tours.map((t) => t.lv_id), { timeout: 15_000 }).toEqual([suivant.id]);
    await expect(page.locator("#page-title")).toContainText(String(suivant.numero), { timeout: 15_000 });
  });

  test("le bureau modifie entre-temps : la saisie du chauffeur gagne, le reste du bureau est gardé", async ({ context }) => {
    const s = await ouvrirContexte(context);
    let page = await installer(context);
    await page.getByRole("button", { name: "Ajouter un tour" }).first().click();
    // Tour ET ligne enregistrés avant la coupure.
    await expect.poll(async () => { const e = await s.etat(); return [e.tours.length, e.lignes.length]; }, { timeout: 15_000 }).toEqual([1, 1]);
    await s.couper();
    page = await rouvrir(context, page);
    await saisirQuantite(page, "7");
    await expect(quantite(page)).toHaveValue("7");
    // Pendant ce temps, le bureau change le contact et la quantité, puis supprime le tour.
    await s.bureau({ lv: { contact_id: 9 }, lignes: { quantite: 1 }, supprimerTours: true });
    await s.retablir();
    await rouvrir(context, page);
    await expect.poll(async () => (await s.etat()).lignes.map((l) => Number(l.quantite)), { timeout: 15_000 }).toEqual([7]);
    const e = await s.etat();
    expect(e.tours[0]!.deleted_at).toBeNull(); // le chauffeur travaille dessus : le tour reste
    expect(e.lvs[0]!.contact_id).toBe(9); // le bureau, sur ce que le chauffeur n'a pas touché
  });

  test("saisie refusée par le serveur (bon signé entre-temps) : mise de côté, dite en clair, la suite n'est pas bloquée", async ({ context }) => {
    const s = await ouvrirContexte(context);
    let page = await installer(context);
    await page.getByRole("button", { name: "Ajouter un tour" }).first().click();
    // Tour ET ligne enregistrés avant la coupure.
    await expect.poll(async () => { const e = await s.etat(); return [e.tours.length, e.lignes.length]; }, { timeout: 15_000 }).toEqual([1, 1]);
    await s.couper();
    page = await rouvrir(context, page);
    await saisirQuantite(page, "5");
    await s.bureau({ lv: { statut: "signee" } });
    await s.retablir();
    const apres = await rouvrir(context, page);
    page = apres;
    const alerte = page.getByRole("alert").filter({ hasText: "Saisie non enregistrée" });
    await expect(alerte).toBeVisible({ timeout: 15_000 });
    await expect(alerte).toContainText("Lettre signée");
    await expect.poll(async () => (await s.etat()).refus.length).toBe(1); // signalée au bureau
    await expectNoAxeViolations(page);
    await alerte.getByRole("button", { name: "J'ai noté" }).click();
    await expect(alerte).toBeHidden();
  });

  test("déconnexion avec des saisies en attente : rien n'est envoyé sous un autre compte ; renvoyé quand le compte revient", async ({ context }) => {
    const s = await ouvrirContexte(context);
    let page = await installer(context);
    await s.couper();
    page = await rouvrir(context, page);
    await page.getByRole("button", { name: "Ajouter un tour" }).first().click();
    await expect(page.getByRole("article", { name: "Tour n°1" })).toBeVisible();
    // Un autre chauffeur se connecte sur ce téléphone (réseau revenu).
    await page.evaluate(([k, autre]) => localStorage.setItem(k, autre), [CLE_SESSION, JSON.stringify(sessionE2E(3600, "autre.chauffeur@kerlam.fr", s.id))] as const);
    await s.retablir();
    page = await rouvrir(context, page);
    await page.waitForTimeout(2000);
    expect((await s.etat()).tours).toHaveLength(0);
    // Le premier chauffeur revient : sa saisie part.
    await page.evaluate(([k, moi]) => localStorage.setItem(k, moi), [CLE_SESSION, JSON.stringify(sessionE2E(3600, E2E.email, s.id))] as const);
    await rouvrir(context, page);
    await expect.poll(async () => (await s.etat()).tours.map((t) => t.lv_id), { timeout: 15_000 }).toEqual([42]);
  });

  test("envoi en signature sans réseau : refusé avec un message clair", async ({ context }) => {
    const s = await ouvrirContexte(context);
    await s.bureau({ lv: { client_id: 1 } });
    const page = await installer(context);
    await context.setOffline(true);
    await expect.poll(() => page.evaluate(() => navigator.onLine)).toBe(false);
    await page.getByRole("group", { name: "Fin du bon" }).getByRole("button", { name: "Signer" }).click();
    await expect(page.getByText("L'envoi en signature demande du réseau. Réessayez une fois connecté.")).toBeVisible();
    await context.setOffline(false).catch(() => undefined);
  });
});

test("un seul écran actif : le second onglet le dit et peut reprendre la main", async ({ context }) => {
  await ouvrirContexte(context);
  const premier = await installer(context);
  const second = await context.newPage();
  await second.goto("/#/today");
  await expect(second.getByRole("heading", { name: "Application ouverte ailleurs" })).toBeVisible({ timeout: 10_000 });
  await expectNoAxeViolations(second);
  await second.getByRole("button", { name: "Utiliser ici" }).click();
  await expect(second.locator("#page-title")).toBeVisible({ timeout: 10_000 });
  await expect(premier.getByRole("heading", { name: "Application ouverte ailleurs" })).toBeVisible({ timeout: 10_000 });
});

for (const theme of ["clair", "sombre"] as const) {
  test(`captures ${theme} : saisie non enregistrée, écran ouvert ailleurs, signature sans réseau`, async ({ context, isMobile }) => {
    test.skip(!DIR || !isMobile, "BT_DIR non défini");
    const s = await ouvrirContexte(context, theme);
    await s.bureau({ lv: { client_id: 1 } });
    let page = await installer(context);
    // Écran ouvert ailleurs.
    const second = await context.newPage();
    await second.goto("/#/today");
    await expect(second.getByRole("heading", { name: "Application ouverte ailleurs" })).toBeVisible({ timeout: 10_000 });
    await second.screenshot({ path: `${DIR}/ecran-ailleurs-${theme}.png` });
    await second.close();
    // Signature sans réseau.
    await context.setOffline(true);
    await expect.poll(() => page.evaluate(() => navigator.onLine)).toBe(false);
    await page.getByRole("group", { name: "Fin du bon" }).getByRole("button", { name: "Signer" }).click();
    await expect(page.locator("[data-sonner-toast]").filter({ hasText: "L'envoi en signature demande du réseau." })).toBeVisible();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${DIR}/signature-sans-reseau-${theme}.png` });
    await context.setOffline(false);
    // Saisie refusée (bon signé entre-temps).
    await page.getByRole("button", { name: "Ajouter un tour" }).first().click();
    await expect.poll(async () => { const e = await s.etat(); return [e.tours.length, e.lignes.length]; }, { timeout: 15_000 }).toEqual([1, 1]);
    await s.couper();
    page = await rouvrir(context, page);
    await saisirQuantite(page, "5");
    await s.bureau({ lv: { statut: "signee" } });
    await s.retablir();
    page = await rouvrir(context, page);
    await expect(page.getByRole("alert").filter({ hasText: /Saisies? non enregistrées?/ })).toBeVisible({ timeout: 15_000 });
    await page.screenshot({ path: `${DIR}/saisie-non-enregistree-${theme}.png` });
  });

  test(`capture ${theme} : bon provisoire après Valider sans réseau`, async ({ context, isMobile }) => {
    test.skip(!DIR || !isMobile, "BT_DIR non défini");
    const s = await ouvrirContexte(context, theme);
    await s.bureau({ lv: { client_id: 1 } });
    let page = await installer(context);
    await s.couper();
    page = await rouvrir(context, page);
    await page.getByRole("group", { name: "Fin du bon" }).getByRole("button", { name: "Valider le bon" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Valider", exact: true }).click();
    await expect(page.locator("#page-title")).toContainText("Numéro attribué à la connexion", { timeout: 10_000 });
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${DIR}/bon-provisoire-${theme}.png` });
  });
}
