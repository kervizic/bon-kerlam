/**
 * Panneaux du bas à formulaire (Manu 09/12/2026 : « Je ne peux pas ouvrir le panneau. Ça ne
 * défile pas ») : pour chaque panneau, clavier simulé ouvert puis fermé, le DERNIER contrôle
 * s'atteint (défilement du contenu) et se touche, au-dessus du clavier. PA_DIR : capture.
 */
import { expect, test, type Page } from "@playwright/test";
import { nouvelleLettre } from "./helpers/screens";

const DIR = process.env.PA_DIR;
const CLAVIER = 300;

async function preparer(page: Page, w: number, h: number) {
  await page.setViewportSize({ width: w, height: h });
  await page.addInitScript(() => {
    class Z extends EventTarget {
      get height() { return innerHeight - ((window as unknown as { __k?: number }).__k ?? 0); }
      get width() { return innerWidth; }
      offsetTop = 0; offsetLeft = 0; pageTop = 0; pageLeft = 0; scale = 1;
    }
    const z = new Z();
    Object.defineProperty(window, "visualViewport", { configurable: true, get: () => z });
    (window as unknown as { __z: Z }).__z = z;
  });
}
const clavier = (page: Page, k: number) =>
  page.evaluate((v) => {
    (window as unknown as { __k: number }).__k = v;
    (window as unknown as { __z: EventTarget }).__z.dispatchEvent(new Event("resize"));
  }, k);

async function dernierAtteignable(page: Page, k: number) {
  const dlg = page.getByRole("dialog").last();
  const ctrls = dlg.locator("input:not([type=hidden]), textarea, select, button:not([aria-label='Fermer'])");
  const dernier = ctrls.last();
  await dernier.scrollIntoViewIfNeeded();
  await page.waitForTimeout(200);
  const b = (await dernier.boundingBox())!;
  const bas = await page.evaluate((v) => innerHeight - v, k);
  expect(b.y).toBeGreaterThanOrEqual(0);
  expect(b.y + b.height).toBeLessThanOrEqual(bas + 1);
  await dernier.click({ trial: true });
  // Le contenu défile nativement (le tiroir ne capte pas le geste).
  expect(await dlg.locator("[data-vaul-no-drag]").count()).toBeGreaterThan(0);
}

const PANNEAUX: Array<[string, (page: Page) => Promise<void>]> = [
  ["contact", async (page) => {
    await page.goto("?demo=1&theme=sombre#/mes-lv");
    await page.getByText("KER-03042").first().waitFor();
    await nouvelleLettre(page);
    await page.getByRole("button", { name: "Modifier le contact" }).click();
  }],
  ["client", async (page) => {
    await page.goto("?demo=1&theme=sombre#/mes-lv");
    await page.getByText("KER-03042").first().waitFor();
    await nouvelleLettre(page);
    await page.getByRole("button", { name: "Modifier le client" }).click();
  }],
  ["site", async (page) => {
    await page.goto("?demo=1&theme=sombre#/mes-lv");
    await page.getByText("KER-03042").first().waitFor();
    await nouvelleLettre(page);
    await page.getByRole("article", { name: "Tour n°1" }).getByRole("button", { name: /Lieu de chargement/ }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Créer un site" }).click();
  }],
  ["annulation", async (page) => {
    await page.goto("?demo=1&theme=sombre#/mes-lv");
    await page.getByRole("listitem").filter({ hasText: "KER-03042" }).getByRole("checkbox").click();
    await page.getByRole("region", { name: "Sélection" }).getByRole("button", { name: "Annuler la sélection" }).click();
  }],
  ["partage", async (page) => {
    await page.goto("?demo=1&theme=sombre#/mes-documents");
    await page.locator("[data-doc-id]").first().waitFor();
    await page.getByRole("button", { name: /^Partager (mes|les) documents$/ }).click();
  }],
];

for (const [w, h] of [[393, 852], [320, 568]] as const)
  for (const [nom, ouvrir] of PANNEAUX)
    test(`${nom} ${w}×${h} : dernier contrôle atteint, clavier ouvert puis fermé`, async ({ page, isMobile }) => {
      test.skip(!isMobile, "téléphone");
      await preparer(page, w, h);
      await ouvrir(page);
      const dlg = page.getByRole("dialog").last();
      await dlg.waitFor();
      await page.waitForTimeout(600);
      await clavier(page, CLAVIER);
      await page.waitForTimeout(300);
      await dernierAtteignable(page, CLAVIER);
      await clavier(page, 0);
      await page.waitForTimeout(300);
      await dernierAtteignable(page, 0);
      if (DIR && nom === "contact" && w === 393) {
        await page.screenshot({ path: `${DIR}/panneau-contact-393-sombre.png` });
      }
    });

test("capture : signature du client en plein écran (sombre, 393)", async ({ page, isMobile }) => {
  test.skip(!DIR || !isMobile, "capture à la demande (PA_DIR)");
  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto("?demo=1&theme=sombre#/mes-lv");
  await page.getByRole("listitem").filter({ hasText: "KER-03042" }).getByRole("checkbox").click();
  await page.getByRole("region", { name: "Sélection" }).getByRole("button", { name: /^Signer/ }).click();
  await page.getByRole("dialog", { name: "Signer" }).getByRole("button", { name: /^Signer sur place/ }).first().click();
  await page.getByRole("dialog", { name: "Signature du client" }).getByRole("article").first().waitFor();
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${DIR}/signature-plein-ecran-393-sombre.png` });
});
