/**
 * Essai du scanner, TOUTES les entrées (Manu 10/12/2026 : « remplacé me revoie sur l'apapreil
 * photo »). Interrupteur allumé : chaque entrée ouvre l'écran de prise de vue de l'essai (jamais
 * directement le sélecteur d'iOS) ; « Photothèque » (images) et « Fichiers » (PDF) y restent
 * visibles. Éteint : le sélecteur du téléphone s'ouvre directement, comme avant.
 * Captures : SEE_DIR=/chemin npx playwright test scanner-essai-entrees --project=mobile
 */
import { expect, test, type Page } from "@playwright/test";
import { imageEssai } from "./helpers/images-essai";

const DIR = process.env.SEE_DIR;
const CAMERA = "Photographier le document";

async function essai(page: Page, on: boolean) {
  if (on) await page.addInitScript(() => localStorage.setItem("bon_scanner_essai", "1"));
}

/** Compte les ouvertures du sélecteur de fichiers du téléphone. */
function compterSelecteur(page: Page) {
  const c = { n: 0 };
  page.on("filechooser", () => void c.n++);
  return c;
}

/** Depuis l'écran de l'essai : Photothèque -> photo -> cadrage -> Valider. */
async function viaPhototheque(page: Page) {
  const camera = page.getByRole("dialog", { name: CAMERA });
  const img = await imageEssai(page, "carte");
  const chooser = page.waitForEvent("filechooser");
  await camera.getByRole("button", { name: "Photothèque" }).click();
  const ch = await chooser;
  expect(await ch.element().getAttribute("accept")).toBe("image/*");
  await ch.setFiles({ name: "carte.jpg", mimeType: "image/jpeg", buffer: img.buffer });
  const cadrage = page.getByRole("dialog", { name: "Cadrer le document", exact: true });
  await expect(cadrage.getByTestId("cadrage-scene")).not.toHaveAttribute("data-detection", "en-cours", { timeout: 15_000 });
  await cadrage.getByRole("button", { name: "Valider" }).click();
  await expect(cadrage).toBeHidden();
}

/** Ouvre un nouveau document « Autre » dans l'onglet Documents. */
async function nouveauDocument(page: Page) {
  await page.goto("?demo=1#/mes-documents");
  await page.getByRole("button", { name: "Ajouter un document" }).click();
  await page.getByRole("button", { name: /^Autre/ }).click();
}

/** Entrée allumée : écran de l'essai, aucun sélecteur d'iOS ouvert d'office. */
async function attendreEssai(page: Page, sel: { n: number }) {
  const camera = page.getByRole("dialog", { name: CAMERA });
  await expect(camera).toBeVisible();
  await expect(camera.getByRole("button", { name: "Photothèque" })).toBeVisible();
  await expect(camera.getByRole("button", { name: "Fichiers" })).toBeVisible();
  await expect(camera.getByRole("button", { name: "Photo", exact: true })).toBeVisible();
  for (const n of ["Photothèque", "Fichiers", "Photo", "Fermer"]) expect((await camera.getByRole("button", { name: n, exact: true }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
  expect(sel.n).toBe(0);
  return camera;
}

async function capture(page: Page, nom: string) {
  if (!DIR) return;
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${DIR}/entree-${nom}-393-sombre.png` });
}

test.describe("toutes les entrées passent par l'essai (interrupteur allumé)", () => {
  test.beforeEach(async ({ page, isMobile }) => {
    if (DIR && isMobile) {
      await page.setViewportSize({ width: 393, height: 852 });
      await page.addInitScript(() => localStorage.setItem("bon_theme", "sombre"));
    }
  });

  test("« Ajouter le recto » (nouveau document)", async ({ page }) => {
    await essai(page, true);
    const sel = compterSelecteur(page);
    await nouveauDocument(page);
    await page.getByRole("button", { name: "Ajouter le recto" }).click();
    await attendreEssai(page, sel);
    await capture(page, "ajouter-recto");
  });

  test("« Ajouter le verso »", async ({ page }) => {
    await essai(page, true);
    const sel = compterSelecteur(page);
    await nouveauDocument(page);
    await page.getByRole("button", { name: "Ajouter le verso" }).click();
    await attendreEssai(page, sel);
    await capture(page, "ajouter-verso");
  });

  test("« Remplacer » le recto puis le verso", async ({ page }) => {
    await essai(page, true);
    await nouveauDocument(page);
    await page.getByRole("button", { name: "Ajouter le recto" }).click();
    await viaPhototheque(page);
    await page.getByRole("button", { name: "Ajouter le verso" }).click();
    await viaPhototheque(page);
    const remplacer = page.getByRole("button", { name: "Remplacer" });
    await expect(remplacer).toHaveCount(2);
    const sel = compterSelecteur(page);
    await remplacer.first().click();
    const camera = await attendreEssai(page, sel);
    await capture(page, "remplacer");
    await camera.getByRole("button", { name: "Fermer" }).click();
    await remplacer.last().click();
    await attendreEssai(page, sel);
    // Remplacement complet : nouvelle photo cadrée, enregistrée comme avant.
    await viaPhototheque(page);
    await expect(page.getByRole("button", { name: "Remplacer" })).toHaveCount(2);
  });

  test("« Fichiers » : choix d'un PDF (application Fichiers), enregistré sans cadrage", async ({ page }) => {
    await essai(page, true);
    await nouveauDocument(page);
    await page.getByRole("button", { name: "Ajouter le recto" }).click();
    const camera = page.getByRole("dialog", { name: CAMERA });
    const chooser = page.waitForEvent("filechooser");
    await camera.getByRole("button", { name: "Fichiers" }).click();
    const ch = await chooser;
    expect(await ch.element().getAttribute("accept")).toBe("application/pdf");
    await ch.setFiles({ name: "doc.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF") });
    await expect(page.getByRole("button", { name: "Remplacer" })).toBeVisible();
  });

  test("« Reprendre » du cadrage revient à l'écran de l'essai", async ({ page }) => {
    await essai(page, true);
    await nouveauDocument(page);
    await page.getByRole("button", { name: "Ajouter le recto" }).click();
    const camera = page.getByRole("dialog", { name: CAMERA });
    const img = await imageEssai(page, "carte");
    const chooser = page.waitForEvent("filechooser");
    await camera.getByRole("button", { name: "Photothèque" }).click();
    await (await chooser).setFiles({ name: "carte.jpg", mimeType: "image/jpeg", buffer: img.buffer });
    const cadrage = page.getByRole("dialog", { name: "Cadrer le document", exact: true });
    const sel = compterSelecteur(page);
    await cadrage.getByRole("button", { name: "Reprendre" }).click();
    await attendreEssai(page, sel);
  });

  test("bureau : documents d'une fiche chauffeur, « Ajouter le recto »", async ({ page }) => {
    await essai(page, true);
    const sel = compterSelecteur(page);
    await page.goto("?demo=1&role=admin#/entreprise/equipe");
    await page.locator("#section-equipe").getByRole("button", { name: /^Ouvrir Marc Dubreuil/ }).first().click();
    const fiche = page.getByRole("dialog", { name: "Marc Dubreuil" });
    await fiche.getByRole("button", { name: "Ajouter un document" }).click();
    await fiche.getByRole("button", { name: /^Autre/ }).click();
    await fiche.getByRole("button", { name: "Ajouter le recto" }).click();
    await attendreEssai(page, sel);
    await capture(page, "fiche-chauffeur");
  });

  for (const [nom, aller] of [
    ["entreprise", async (page: Page) => {
      await page.goto("?demo=1&role=admin#/entreprise/documents");
      await page.locator("#section-documents").getByRole("button", { name: "Ajouter un document" }).click();
      return page.getByRole("dialog", { name: "Ajouter un document" });
    }],
    ["client (fiche du client)", async (page: Page) => {
      await page.goto("?demo=1&role=admin#/clients");
      await page.locator("#section-clients").getByRole("button", { name: /^Ouvrir Veolia/ }).first().click();
      await page.getByRole("dialog").getByRole("button", { name: "Ajouter un document" }).click();
      return page.getByRole("dialog", { name: "Nouveau document client" });
    }],
  ] as const)
    test(`documents partagés, ${nom} : « Ajouter des fichiers »`, async ({ page }) => {
      await essai(page, true);
      const sel = compterSelecteur(page);
      const fiche = await aller(page);
      await expect(fiche.getByRole("button", { name: "Prendre une photo (essai)" })).toHaveCount(0);
      await fiche.getByRole("button", { name: "Ajouter des fichiers" }).click();
      await attendreEssai(page, sel);
      await viaPhototheque(page);
      await expect(fiche.getByRole("list", { name: "Ordre des fichiers" }).getByRole("listitem")).toHaveCount(1);
      if (nom === "entreprise") await capture(page, "documents-partages");
    });
});

test.describe("interrupteur éteint : comme avant", () => {
  test("recto, verso, Remplacer : sélecteur du téléphone directement, ancien recadrage", async ({ page }) => {
    await nouveauDocument(page);
    const img = await imageEssai(page, "carte");
    for (const bouton of ["Ajouter le recto", "Ajouter le verso"]) {
      const chooser = page.waitForEvent("filechooser");
      await page.getByRole("button", { name: bouton }).click();
      const ch = await chooser;
      expect(await ch.element().getAttribute("accept")).toBe("image/*,application/pdf");
      await ch.setFiles({ name: "carte.jpg", mimeType: "image/jpeg", buffer: img.buffer });
      await page.getByRole("dialog", { name: "Recadrer le document" }).getByRole("button", { name: "Valider" }).click();
    }
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Remplacer" }).first().click();
    await chooser;
    await expect(page.getByRole("dialog", { name: CAMERA })).toHaveCount(0);
  });

  test("documents partagés : « Ajouter des fichiers » ouvre le sélecteur directement", async ({ page }) => {
    await page.goto("?demo=1&role=admin#/entreprise/documents");
    await page.locator("#section-documents").getByRole("button", { name: "Ajouter un document" }).click();
    const fiche = page.getByRole("dialog", { name: "Ajouter un document" });
    const chooser = page.waitForEvent("filechooser");
    await fiche.getByRole("button", { name: "Ajouter des fichiers" }).click();
    expect(await (await chooser).element().getAttribute("accept")).toBe("image/*,application/pdf");
    await expect(page.getByRole("dialog", { name: CAMERA })).toHaveCount(0);
  });
});

/**
 * Icônes seules et croix discrète (Manu 10/12/2026 : « ne laisse que les icone st !! pas besoin
 * d'ecrir phototeque fichier /// au pire met un i » ; croix discrète en haut à droite : « non c'est bien »).
 */
test.describe("prise de vue et cadrage : icônes seules, croix en haut à droite", () => {
  test("prise de vue : 4 boutons sans texte visible, noms conservés, 48 px, légende du « i », croix", async ({ page }) => {
    await essai(page, true);
    await nouveauDocument(page);
    await page.getByRole("button", { name: "Ajouter le recto" }).click();
    const camera = page.getByRole("dialog", { name: CAMERA });
    await expect(camera).toBeVisible();
    for (const n of ["Photothèque", "Fichiers", "Photo"]) {
      const b = camera.getByRole("button", { name: n, exact: true });
      await expect(b).toBeVisible();
      expect((await b.innerText()).trim(), `texte visible sur « ${n} »`).toBe("");
      const r = (await b.boundingBox())!;
      expect(Math.min(r.width, r.height), `cible de « ${n} »`).toBeGreaterThanOrEqual(48);
    }
    // Plus de bouton texte « Fermer » : une croix en haut à droite.
    await expect(camera.getByText("Fermer", { exact: true })).toHaveCount(0);
    const croix = camera.getByRole("button", { name: "Fermer", exact: true });
    const c = (await croix.boundingBox())!;
    const vp = page.viewportSize()!;
    expect(c.width).toBeGreaterThanOrEqual(48);
    expect(c.x + c.width).toBeGreaterThan(vp.width - 80);
    expect(c.y).toBeLessThan(80);
    // « i » : légende des icônes.
    await camera.getByRole("button", { name: "Aide : boutons de la prise de vue" }).click();
    for (const t of ["Photothèque", "Fichiers", "Lampe", "Photo"]) await expect(page.getByRole("dialog").last().getByText(new RegExp(`^${t} :`))).toBeVisible();
    await page.keyboard.press("Escape");
    await croix.click();
    await expect(camera).toBeHidden();
  });

  test("cadrage : croix en haut à droite, plus de « Fermer » ; Reprendre, Pivoter, Valider gardent leur texte", async ({ page }) => {
    await essai(page, true);
    await nouveauDocument(page);
    await page.getByRole("button", { name: "Ajouter le recto" }).click();
    const camera = page.getByRole("dialog", { name: CAMERA });
    const img = await imageEssai(page, "carte");
    const chooser = page.waitForEvent("filechooser");
    await camera.getByRole("button", { name: "Photothèque" }).click();
    await (await chooser).setFiles({ name: "carte.jpg", mimeType: "image/jpeg", buffer: img.buffer });
    const cadrage = page.getByRole("dialog", { name: "Cadrer le document", exact: true });
    await expect(cadrage.getByTestId("cadrage-scene")).not.toHaveAttribute("data-detection", "en-cours", { timeout: 15_000 });
    for (const n of ["Reprendre", "Pivoter", "Valider"]) await expect(cadrage.getByRole("button", { name: n })).toHaveText(n);
    await expect(cadrage.getByText("Fermer", { exact: true })).toHaveCount(0);
    const croix = cadrage.getByRole("button", { name: "Fermer", exact: true });
    const c = (await croix.boundingBox())!;
    expect(c.width).toBeGreaterThanOrEqual(48);
    expect(c.x + c.width).toBeGreaterThan(page.viewportSize()!.width - 80);
    expect(c.y).toBeLessThan(80);
    await croix.click();
    await expect(cadrage).toBeHidden();
    await expect(page.getByRole("button", { name: "Ajouter le recto" })).toBeVisible(); // rien n'est posé
  });
});

test("lampe (caméra simulée qui l'annonce) : icône seule, état allumé visible et annoncé", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "caméra simulée par captureStream (Chromium)");
  await essai(page, true);
  if (DIR) await page.addInitScript(() => localStorage.setItem("bon_theme", "sombre"));
  await page.addInitScript(() => {
    const c = document.createElement("canvas");
    c.width = 640;
    c.height = 480;
    const x = c.getContext("2d")!;
    setInterval(() => {
      x.fillStyle = "#335";
      x.fillRect(0, 0, 640, 480);
    }, 50);
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: async () => {
          const s = c.captureStream(10);
          const t = s.getVideoTracks()[0]! as MediaStreamTrack & { getCapabilities: () => object };
          t.getCapabilities = () => ({ torch: true });
          t.applyConstraints = async () => undefined;
          return s;
        },
      },
    });
  });
  await nouveauDocument(page);
  await page.getByRole("button", { name: "Ajouter le recto" }).click();
  const camera = page.getByRole("dialog", { name: CAMERA });
  const lampe = camera.getByRole("button", { name: "Lampe", exact: true });
  await expect(lampe).toHaveAttribute("aria-pressed", "false");
  expect((await lampe.innerText()).trim()).toBe("");
  expect(Math.min(...Object.values((await lampe.boundingBox())!).slice(2))).toBeGreaterThanOrEqual(48);
  const eteinte = await lampe.innerHTML();
  await lampe.click();
  await expect(lampe).toHaveAttribute("aria-pressed", "true");
  await expect(lampe).toHaveAttribute("title", "Lampe allumée");
  expect(await lampe.innerHTML()).not.toBe(eteinte); // icône différente, pas seulement la couleur
  await expect(camera.getByText("Lampe non disponible sur cet appareil")).toHaveCount(0);
  // Captures (SEE_DIR, téléphone 393 px, sombre) : prise de vue, légende du « i », cadrage.
  if (!DIR || !test.info().project.name.startsWith("mobile")) return;
  await page.setViewportSize({ width: 393, height: 852 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${DIR}/icones-prise-de-vue.png` });
  await camera.getByRole("button", { name: "Aide : boutons de la prise de vue" }).click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${DIR}/legende-i.png` });
  await page.keyboard.press("Escape");
  const img = await imageEssai(page, "carte");
  const chooser = page.waitForEvent("filechooser");
  await camera.getByRole("button", { name: "Photothèque" }).click();
  await (await chooser).setFiles({ name: "carte.jpg", mimeType: "image/jpeg", buffer: img.buffer });
  const cadrage = page.getByRole("dialog", { name: "Cadrer le document", exact: true });
  await expect(cadrage.getByTestId("cadrage-scene")).not.toHaveAttribute("data-detection", "en-cours", { timeout: 15_000 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${DIR}/icones-cadrage.png` });
});
