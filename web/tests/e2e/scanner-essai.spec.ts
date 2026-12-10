/**
 * Essai du nouveau scanner (Manu 10/12/2026), en démo, SOUS LA CSP EXACTE DU SITE (le cœur
 * WebAssembly de Scanic y est refusé : on prouve que son repli JavaScript détecte quand même).
 * Interrupteur éteint : scanner actuel (couvert par documents.spec, inchangé).
 * Captures : SE_DIR=/chemin npx playwright test scanner-essai --project=mobile
 */
import { expect, test, type Page } from "@playwright/test";
import { expectNoAxeViolations } from "./helpers/axe";
import { imageEssai, type Sorte } from "./helpers/images-essai";

const DIR = process.env.SE_DIR;
const CSP =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data: https://api.kerlam.fr; font-src 'self'; connect-src 'self' https://api.kerlam.fr wss://api.kerlam.fr https://api-adresse.data.gouv.fr; worker-src 'self' blob:; manifest-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'";

async function avecCsp(page: Page) {
  await page.route("**/*", async (route) => {
    if (route.request().resourceType() !== "document") return route.continue();
    for (let essai = 0; ; essai++) {
      try {
        const r = await route.fetch();
        return await route.fulfill({ response: r, headers: { ...r.headers(), "content-security-policy": CSP } });
      } catch (e) {
        if (essai >= 2) throw e; // serveur de test chargé : on réessaie
      }
    }
  });
}

/** Pincement à deux doigts (événements de pointeur tactiles, tous navigateurs). */
async function pincer(scene: ReturnType<Page["locator"]>, facteur: number) {
  await scene.evaluate((el, f) => {
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const ev = (type: string, id: number, x: number) =>
      el.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: "touch", clientX: x, clientY: cy, bubbles: true, isPrimary: id === 1 }));
    ev("pointerdown", 1, cx - 40);
    ev("pointerdown", 2, cx + 40);
    for (let i = 1; i <= 5; i++) ev("pointermove", 2, cx + 40 + ((f - 1) * 80 * i) / 5);
    ev("pointerup", 1, cx - 40);
    ev("pointerup", 2, cx + 40 * f);
  }, facteur);
}

/** Essai allumé (compte bureau + chauffeur de la démo), nouveau document, recto. */
async function ouvrirCadrage(page: Page, sorte: Sorte) {
  await avecCsp(page);
  await page.addInitScript(() => localStorage.setItem("bon_scanner_essai", "1"));
  await page.goto("?demo=1#/mes-documents");
  await page.getByRole("button", { name: "Ajouter un document" }).click();
  await page.getByRole("button", { name: /^Autre/ }).click();
  const img = await imageEssai(page, sorte);
  await page.getByRole("button", { name: "Ajouter le recto" }).click();
  // Caméra dans la page : absente (Chromium de test : « Choisir ») ou en attente d'autorisation
  // (WebKit : « Photothèque ») ; dans les deux cas, le champ de fichier reste accessible.
  const camera = page.getByRole("dialog", { name: "Photographier le document" });
  const chooser = page.waitForEvent("filechooser");
  await camera.getByRole("button", { name: /^(Choisir|Photothèque)$/ }).click();
  await (await chooser).setFiles({ name: `${sorte}.jpg`, mimeType: "image/jpeg", buffer: img.buffer });
  const cadrage = page.getByRole("dialog", { name: "Cadrer le document", exact: true });
  const scene = cadrage.getByTestId("cadrage-scene");
  await expect(scene).not.toHaveAttribute("data-detection", "en-cours", { timeout: 15_000 });
  return { cadrage, scene, img };
}

async function coins(scene: ReturnType<Page["locator"]>) {
  return scene.locator("[data-coin]").evaluateAll((els) => els.map((e) => ({ x: Number(e.getAttribute("data-x")), y: Number(e.getAttribute("data-y")) })));
}

test.describe("nouveau scanner (essai)", () => {
  test("interrupteur : Réglages, rôle bureau seulement, éteint par défaut, mémorisé", async ({ page }) => {
    await page.goto("?demo=1&role=chauffeur#/reglages");
    await page.getByRole("heading", { name: "Thème" }).waitFor();
    await expect(page.getByText("Nouveau scanner (essai)")).toHaveCount(0);
    await page.goto("?demo=1&role=admin#/reglages");
    const caseEssai = page.getByRole("checkbox", { name: "Nouveau scanner (essai)" });
    await expect(caseEssai).not.toBeChecked();
    await caseEssai.check();
    await page.reload();
    await expect(page.getByRole("checkbox", { name: "Nouveau scanner (essai)" })).toBeChecked();
    expect(await page.evaluate(() => localStorage.getItem("bon_scanner_essai"))).toBe("1");
  });

  test("éteint : le scanner actuel s'ouvre, comme avant", async ({ page }) => {
    await page.goto("?demo=1#/mes-documents");
    await page.getByRole("button", { name: "Ajouter un document" }).click();
    await page.getByRole("button", { name: /^Autre/ }).click();
    const img = await imageEssai(page, "carte");
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Ajouter le recto" }).click();
    await (await chooser).setFiles({ name: "carte.jpg", mimeType: "image/jpeg", buffer: img.buffer });
    await expect(page.getByRole("dialog", { name: "Recadrer le document" })).toBeVisible();
    await expect(page.getByRole("dialog", { name: "Cadrer le document", exact: true })).toHaveCount(0);
  });

  test("caméra absente : message et repli sur le champ de fichier", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "Chromium de test : aucune caméra");
    await page.addInitScript(() => localStorage.setItem("bon_scanner_essai", "1"));
    await page.goto("?demo=1#/mes-documents");
    await page.getByRole("button", { name: "Ajouter un document" }).click();
    await page.getByRole("button", { name: /^Autre/ }).click();
    await page.getByRole("button", { name: "Ajouter le recto" }).click();
    const camera = page.getByRole("dialog", { name: "Photographier le document" });
    await expect(camera.getByText("Caméra indisponible dans l'appli : choisissez une photo.")).toBeVisible();
    await expect(camera.getByRole("button", { name: "Photo" })).toBeDisabled();
    await expect(camera.getByRole("button", { name: "Lampe" })).toHaveCount(0);
  });

  test("la CSP du site refuse le WebAssembly dans Chromium (le repli JavaScript détecte alors)", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "WebKit de test n'applique pas cette règle : Scanic y garde son moteur rapide");
    await avecCsp(page);
    await page.goto("?demo=1#/reglages");
    const refuse = await page.evaluate(async () => {
      try {
        await WebAssembly.compile(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0]));
        return false;
      } catch {
        return true;
      }
    });
    expect(refuse).toBe(true);
  });

  for (const sorte of ["carte", "a4", "faible"] as const)
    test(`détection : ${{ carte: "carte de travers sur un tableau de bord", a4: "feuille A4 en perspective", faible: "faible contraste" }[sorte]}`, async ({ page }) => {
      const { scene, img } = await ouvrirCadrage(page, sorte);
      await expect(scene).toHaveAttribute("data-detection", "trouve");
      const trouves = await coins(scene);
      const tol = 0.05 * Math.max(img.largeur, img.hauteur);
      trouves.forEach((p, i) => {
        expect(Math.abs(p.x - img.coins![i]!.x), `coin ${i} x`).toBeLessThan(tol);
        expect(Math.abs(p.y - img.coins![i]!.y), `coin ${i} y`).toBeLessThan(tol);
      });
    });

  test("détection ratée : coins aux bords, message, cadrage manuel possible", async ({ page }) => {
    const { cadrage, scene, img } = await ouvrirCadrage(page, "rien");
    test.info().annotations.push({ type: "confiance", description: (await scene.getAttribute("data-confiance")) ?? "" });
    await expect(scene).toHaveAttribute("data-detection", "bords");
    await expect(cadrage.getByText("Bords non trouvés : placez les coins à la main.")).toBeVisible();
    expect(await coins(scene)).toEqual([{ x: 0, y: 0 }, { x: img.largeur, y: 0 }, { x: img.largeur, y: img.hauteur }, { x: 0, y: img.hauteur }]);
  });

  test("coin déplacé au doigt avec loupe, zoom, pivot, puis redressé et enregistré (circuit actuel)", async ({ page }) => {
    const { cadrage, scene, img } = await ouvrirCadrage(page, "carte");
    // Cibles de 48 px, boutons toujours visibles.
    for (const n of ["Reprendre", "Pivoter", "Valider"]) {
      const b = (await cadrage.getByRole("button", { name: n }).boundingBox())!;
      expect(b.height).toBeGreaterThanOrEqual(44);
    }
    const coin = cadrage.getByRole("button", { name: "Coin haut gauche" });
    const b = (await coin.boundingBox())!;
    expect(b.width).toBeGreaterThanOrEqual(48);
    const avant = (await coins(scene))[0]!;
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width / 2 + 30, b.y + b.height / 2 + 20, { steps: 5 });
    await expect(cadrage.getByTestId("cadrage-loupe")).toBeVisible();
    await page.mouse.up();
    await expect(cadrage.getByTestId("cadrage-loupe")).toHaveCount(0);
    const apres = (await coins(scene))[0]!;
    expect(apres.x).toBeGreaterThan(avant.x);
    // Zoom à deux doigts : le document grossit, le coin s'éloigne du centre.
    const avantZoom = (await coin.boundingBox())!;
    await pincer(scene, 2);
    await expect.poll(async () => (await coin.boundingBox())!.x).not.toBe(avantZoom.x);
    // Pivot de 90° : largeur et hauteur échangées.
    await cadrage.getByRole("button", { name: "Pivoter" }).click();
    await expect(scene).toHaveAttribute("data-largeur", String(img.hauteur));
    await cadrage.getByRole("button", { name: "Pivoter" }).click();
    await cadrage.getByRole("button", { name: "Pivoter" }).click();
    await cadrage.getByRole("button", { name: "Pivoter" }).click();
    await expect(scene).toHaveAttribute("data-largeur", String(img.largeur));
    await expectNoAxeViolations(page);
    await cadrage.getByRole("button", { name: "Valider" }).click();
    await expect(cadrage).toBeHidden();
    await expect(page.getByRole("button", { name: "Remplacer" })).toBeVisible();
    await page.getByLabel("Valable jusqu'au").fill("2027-03-01");
    await expect(page.getByRole("status").filter({ hasText: /^Enregistré/ })).toBeVisible();
  });

  test("hors réseau : le cadrage reste disponible et le document est gardé sur l'appareil", async ({ page, context, browserName }) => {
    // Constaté le 10/12/2026 : l'émulation hors réseau du WebKit de Playwright empêche de lire la
    // photo choisie, y compris avec le scanner ACTUEL ; vérifié ici sur Chromium.
    test.skip(browserName === "webkit", "émulation hors réseau de WebKit : lecture de photo impossible, scanner actuel compris");
    // 1er passage en ligne : l'écran de cadrage est chargé (en production : précache).
    const premier = await ouvrirCadrage(page, "carte");
    await premier.cadrage.getByRole("button", { name: "Valider" }).click();
    await expect(premier.cadrage).toBeHidden();
    await page.getByRole("button", { name: "Documents" }).first().click();
    await context.setOffline(true);
    await page.getByRole("button", { name: "Ajouter un document" }).click();
    await page.getByRole("button", { name: /^Autre/ }).click();
    const img = await imageEssai(page, "a4");
    await page.getByRole("button", { name: "Ajouter le recto" }).click();
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("dialog", { name: "Photographier le document" }).getByRole("button", { name: /^(Choisir|Photothèque)$/ }).click();
    await (await chooser).setFiles({ name: "a4.jpg", mimeType: "image/jpeg", buffer: img.buffer });
    const cadrage = page.getByRole("dialog", { name: "Cadrer le document", exact: true });
    const scene = cadrage.getByTestId("cadrage-scene");
    await expect(scene).not.toHaveAttribute("data-detection", "en-cours", { timeout: 15_000 });
    await cadrage.getByRole("button", { name: "Valider" }).click();
    await expect(cadrage).toBeHidden();
    await expect(page.getByRole("button", { name: "Remplacer" })).toBeVisible();
    await context.setOffline(false);
  });

  test("documents partagés (bureau) : l'image passe par le cadrage avant l'album", async ({ page }) => {
    await avecCsp(page);
    await page.addInitScript(() => localStorage.setItem("bon_scanner_essai", "1"));
    await page.goto("?demo=1&role=admin#/entreprise/documents");
    await page.locator("#section-documents").getByRole("button", { name: "Ajouter un document" }).click();
    const fiche = page.getByRole("dialog", { name: "Ajouter un document" });
    await expect(fiche.getByRole("button", { name: "Prendre une photo (essai)" })).toBeVisible();
    const img = await imageEssai(page, "a4");
    await fiche.getByTestId("partage-input").setInputFiles({ name: "a4.jpg", mimeType: "image/jpeg", buffer: img.buffer });
    const cadrage = page.getByRole("dialog", { name: "Cadrer le document", exact: true });
    await expect(cadrage.getByTestId("cadrage-scene")).toHaveAttribute("data-detection", "trouve", { timeout: 15_000 });
    await cadrage.getByRole("button", { name: "Valider" }).click();
    await expect(cadrage).toBeHidden();
    await expect(fiche.getByRole("list", { name: "Ordre des fichiers" }).getByRole("listitem")).toHaveCount(1);
  });
});

test.describe("captures", () => {
  test.skip(!DIR, "SE_DIR non défini");
  test("téléphone 393 sombre : coins détectés, coin déplacé avec la loupe, résultat redressé", async ({ page, isMobile }) => {
    test.skip(!isMobile, "téléphone");
    await page.setViewportSize({ width: 393, height: 852 });
    await page.emulateMedia({ colorScheme: "dark" });
    await page.addInitScript(() => localStorage.setItem("bon_theme", "sombre"));
    const { cadrage } = await ouvrirCadrage(page, "carte");
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${DIR}/telephone-393-sombre-1-coins-detectes.png` });
    const b = (await cadrage.getByRole("button", { name: "Coin bas droit" }).boundingBox())!;
    await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width / 2 - 12, b.y + b.height / 2 - 8, { steps: 4 });
    await page.screenshot({ path: `${DIR}/telephone-393-sombre-2-coin-loupe.png` });
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 4 });
    await page.mouse.up();
    await cadrage.getByRole("button", { name: "Valider" }).click();
    await expect(cadrage).toBeHidden();
    await page.getByRole("button", { name: "Voir le recto" }).click().catch(() => undefined);
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${DIR}/telephone-393-sombre-3-resultat-redresse.png` });
  });
});
