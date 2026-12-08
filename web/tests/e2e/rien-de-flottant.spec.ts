import { expect, test, type Page } from "@playwright/test";
import { glisserAGauche } from "./helpers/glisser";
import { SCREENS, screenUrl } from "./helpers/screens";

/**
 * Règle de Manu (08/12/2026) : « tout reste dans la page, rien par-dessus tout ».
 * Resserrée le 08/12 au soir (listes sans « ⋮ ») : ce que le test ADMET encore, et rien d'autre :
 * - le bandeau du haut (en-tête) et la barre de navigation du bas (mobile) ;
 * - le menu de gauche (ordinateur) ;
 * - la visionneuse plein écran ([data-viewer]), exception voulue par Manu ;
 * - les confirmations (role="alertdialog" : supprimer, se déconnecter…) ;
 * - les messages temporaires (sonner) ;
 * - le texte réservé aux lecteurs d'écran (.sr-only, invisible).
 * Plus admis : menus (role="menu"), listes déroulantes flottantes, info-bulles, calques Radix.
 */
const ADMIS =
  'header, nav[aria-label="Navigation rapide"], [data-sidebar], [data-slot="sidebar"], [data-viewer], [role="alertdialog"], [data-sonner-toaster], .sr-only';

async function flottants(page: Page) {
  return page.evaluate((admisSel) => {
    const out: string[] = [];
    for (const el of document.body.querySelectorAll("*")) {
      const st = getComputedStyle(el);
      if (st.position !== "fixed" && st.position !== "sticky") continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0 || st.visibility === "hidden" || st.display === "none") continue;
      if (el.closest(admisSel)) continue;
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
