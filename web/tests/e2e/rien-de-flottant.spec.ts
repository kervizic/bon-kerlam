import { expect, test, type Page } from "@playwright/test";
import { glisserAGauche } from "./helpers/glisser";
import { SCREENS, screenUrl } from "./helpers/screens";
import { choisirPourDocument } from "./helpers/scanner-documents";

/**
 * Règle de Manu (08/12/2026), précisée le 09/12 : « ce sont des trucs métier pas du
 * cosmétique ». Interdits : les MENUS et les BARRES D'ACTION flottants. Admis, et rien
 * d'autre (liste nommée) :
 * - le bandeau du haut (en-tête), la barre de navigation du bas (mobile), le menu de
 *   gauche (ordinateur) ;
 * - les fenêtres d'OUTIL MÉTIER : visionneuse plein écran ([data-viewer]), recadrage
 *   d'une photo de document, liste des documents hors réseau de l'écran de connexion,
 *   partage par QR code (data-outil-metier="partage-qr", Manu 09/12/2026)
 *   (fenêtre contenant [data-outil-metier], et son fond assombri tant qu'elle est ouverte) ;
 * - les confirmations (role="alertdialog") ;
 * - les messages temporaires (sonner) et le texte réservé aux lecteurs d'écran (.sr-only).
 */
const ADMIS =
  'header, nav[aria-label="Navigation rapide"], aside[aria-label="Sections de la page"], [data-sidebar], [data-slot="sidebar"], [data-viewer], [role="dialog"]:has([data-outil-metier]), [data-outil-metier], [role="alertdialog"], [data-sonner-toaster], .sr-only';

async function flottants(page: Page) {
  return page.evaluate((admisSel) => {
    const out: string[] = [];
    // Fond assombri d'une fenêtre d'outil métier : admis seulement quand cet outil est ouvert.
    const fondDOutil = (el: Element) =>
      !!el.parentElement?.querySelector(':scope > [role="dialog"] [data-outil-metier], :scope > [role="dialog"][data-outil-metier], :scope > [data-viewer]');
    for (const el of document.body.querySelectorAll("*")) {
      const st = getComputedStyle(el);
      if (st.position !== "fixed" && st.position !== "sticky") continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0 || st.visibility === "hidden" || st.display === "none") continue;
      if (el.closest(admisSel)) continue;
      if (fondDOutil(el)) continue;
      out.push(`${el.tagName.toLowerCase()}[${el.getAttribute("aria-label") ?? el.className.toString().slice(0, 60)}] ${st.position}`);
    }
    for (const m of document.querySelectorAll('[role="menu"], [data-radix-popper-content-wrapper], [data-slot="popup-shield"]')) out.push(`menu flottant ${m.tagName.toLowerCase()}`);
    return out;
  }, ADMIS);
}

const ECRANS = SCREENS.filter((s) => s.name !== "signature" && s.name !== "connexion");

for (const s of ECRANS) {
  test(`rien de flottant : ${s.name}`, async ({ page }) => {
    await page.goto(screenUrl(s, "clair"));
    await s.ready(page);
    await page.waitForTimeout(300);
    expect(await flottants(page)).toEqual([]);
  });
}

// Listes de téléphone, ligne glissée (actions révélées) : toujours rien par-dessus la page.
const LISTES: [string, string, (p: Page) => ReturnType<Page["getByRole"]>][] = [
  ["lettres chauffeur", "#/mes-lv", (p) => p.getByRole("listitem").filter({ hasText: "KER-03042" }).first()],
  ["lettres bureau", "#/lv", (p) => p.getByRole("listitem").filter({ hasText: "KER-03042" }).first()],
  ["documents", "#/mes-documents", (p) => p.getByRole("list", { name: "Documents" }).getByRole("listitem").first()],
];
for (const [nom, url, ligne] of LISTES) {
  test(`rien de flottant : ${nom}, ligne glissée`, async ({ page, isMobile }) => {
    test.skip(!isMobile, "glisser : téléphone");
    await page.goto(`?demo=1${url}`);
    await ligne(page).waitFor();
    await glisserAGauche(page, ligne(page));
    await expect(ligne(page)).toHaveAttribute("data-ouvert", "true");
    expect(await flottants(page)).toEqual([]);
  });
}

// Outils métier admis (Manu 09/12/2026) : ils portent leur marque, la garde les reconnaît par leur nom.
test("outils métier : recadrage et documents hors réseau sont nommés", async ({ page }) => {
  await page.goto("?demo=1#/mes-documents?doc=nouveau");
  await page.getByRole("button", { name: /^Autre/ }).click();
  await choisirPourDocument(page, page.getByRole("button", { name: "Ajouter le recto" }), new URL("./fixtures/document.png", import.meta.url).pathname);
  // Scanner de documents (10/12/2026) : écran de cadrage plein écran, outil métier nommé.
  await expect(page.locator('[role="dialog"][data-outil-metier="cadrage-essai"]')).toHaveCount(1);
  await expect(page.getByRole("menu")).toHaveCount(0);
  await page.waitForTimeout(400);
  expect(await flottants(page)).toEqual([]);
});

test("outil métier : fenêtre du QR de partage admise, rien d'autre", async ({ page }) => {
  await page.goto("?demo=1#/mes-documents");
  await page.getByRole("button", { name: /^Partager (mes|les) documents$/ }).click();
  await expect(page.locator('[role="dialog"] [data-outil-metier="partage-qr"]')).toHaveCount(1);
  await page.waitForTimeout(400);
  expect(await flottants(page)).toEqual([]);
});
