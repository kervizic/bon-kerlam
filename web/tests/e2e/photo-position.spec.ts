/**
 * Position à la prise de photo (Manu 09/12/2026, iPhone : « Il m'affiche ça après la prise sans
 * me demander de débloquer le gps !!! Regarde comment on fait sur kertec. »).
 * La position est demandée AVANT l'appareil photo ; panneau « Position non autorisée » sur refus
 * réel (code 1) seulement ; délai / indisponible = photo sans lieu, message discret ; on redemande.
 * La géolocalisation est simulée (stub) pour maîtriser la réponse et son moment.
 */
import { expect, test, type Page } from "@playwright/test";
import { fileURLToPath } from "node:url";
import { nouvelleLettre } from "./helpers/screens";

const PHOTO = fileURLToPath(new URL("./fixtures/photo.png", import.meta.url));

type Mode = "ok" | "refus" | "delai" | "manuel";

async function stubGeo(page: Page, mode: Mode) {
  await page.addInitScript((m) => {
    const w = window as unknown as { __geo: { appels: number; repondre?: () => void } };
    w.__geo = { appels: 0 };
    const pos = { coords: { latitude: 48.85, longitude: 2.35, accuracy: 10 }, timestamp: Date.now() };
    Object.defineProperty(navigator, "geolocation", {
      configurable: true,
      value: {
        getCurrentPosition(ok: (p: unknown) => void, ko: (e: unknown) => void) {
          w.__geo.appels++;
          if (m === "ok") setTimeout(() => ok(pos), 50);
          else if (m === "refus") setTimeout(() => ko({ code: 1, message: "" }), 5);
          else if (m === "delai") setTimeout(() => ko({ code: 3, message: "" }), 50);
          else w.__geo.repondre = () => ok(pos);
        },
        watchPosition: () => 0,
        clearWatch: () => undefined,
      },
    });
  }, mode);
}

const appels = (page: Page) => page.evaluate(() => (window as unknown as { __geo: { appels: number } }).__geo.appels);

async function ouvrirPhotos(page: Page) {
  await page.goto("?demo=1#/mes-lv");
  await page.getByRole("listitem").filter({ hasText: "KER-03042" }).getByRole("button", { name: /^KER-03042/ }).click();
  await page.getByRole("button", { name: /^Photos de la ligne 1/ }).first().click();
  return page.getByRole("dialog", { name: "Photo" });
}

/** Appareil ouvert directement, ou par le bouton relais si le geste n'est plus actif. */
async function prendre(page: Page, type: "Avant" | "Après") {
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("dialog", { name: "Photo" }).getByRole("button", { name: `Prendre une photo : ${type}` }).click();
  const relais = page.getByRole("dialog", { name: "Photo" }).getByRole("button", { name: `Prendre la photo : ${type}` });
  await Promise.race([chooser, relais.waitFor({ timeout: 10_000 }).then(() => relais.click()).catch(() => undefined)]);
  await (await chooser).setFiles(PHOTO);
}

test("autorisée : position demandée avant l'appareil ; photos suivantes sans nouvelle attente", async ({ page }) => {
  await stubGeo(page, "ok");
  await ouvrirPhotos(page);
  await prendre(page, "Avant");
  await expect(page.getByRole("button", { name: /^Photo avant/ })).toHaveCount(1);
  expect(await appels(page)).toBe(1);
  // 2e photo : appareil tout de suite (aucune étape intermédiaire)
  await page.getByRole("button", { name: /^Photos de la ligne 1/ }).first().click();
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("dialog", { name: "Photo" }).getByRole("button", { name: "Prendre une photo : Après" }).click();
  await (await chooser).setFiles(PHOTO);
  await expect(page.getByRole("button", { name: /^Photo après/ })).toHaveCount(1);
  await expect(page.getByRole("dialog", { name: "Position non autorisée" })).toHaveCount(0);
});

test("invite en cours : l'appareil photo ne s'ouvre PAS avant la réponse", async ({ page }) => {
  await stubGeo(page, "manuel");
  const sheet = await ouvrirPhotos(page);
  let ouvert = false;
  page.on("filechooser", () => (ouvert = true));
  await sheet.getByRole("button", { name: "Prendre une photo : Avant" }).click();
  await expect(sheet.getByRole("status").filter({ hasText: "Recherche de la position…" })).toBeVisible();
  await page.waitForTimeout(500);
  expect(ouvert).toBe(false);
  const chooser = page.waitForEvent("filechooser");
  await page.evaluate(() => (window as unknown as { __geo: { repondre: () => void } }).__geo.repondre());
  const relais = sheet.getByRole("button", { name: "Prendre la photo : Avant" });
  await Promise.race([chooser, relais.waitFor().then(() => relais.click()).catch(() => undefined)]);
  await (await chooser).setFiles(PHOTO);
  await expect(page.getByRole("button", { name: /^Photo avant/ })).toHaveCount(1);
});

test("refusée (code 1) : panneau du seul appareil, photo sans lieu possible, on redemande ensuite", async ({ page }) => {
  await stubGeo(page, "refus");
  const sheet = await ouvrirPhotos(page);
  let ouvert = false;
  page.on("filechooser", () => (ouvert = true));
  await sheet.getByRole("button", { name: "Prendre une photo : Avant" }).click();
  const refus = page.getByRole("dialog", { name: "Position non autorisée" });
  await expect(refus).toBeVisible();
  expect(ouvert).toBe(false);
  const texte = (await refus.innerText()).replace(/\s+/g, " ");
  const appareils = ["iPhone", "Android", "Ordinateur"].filter((a) => texte.includes(a));
  expect(appareils).toHaveLength(1);
  const chooser = page.waitForEvent("filechooser");
  await refus.getByRole("button", { name: "Prendre la photo sans lieu" }).click();
  await (await chooser).setFiles(PHOTO);
  await expect(page.getByRole("button", { name: /^Photo avant/ })).toHaveCount(1);
  // Rien de mémorisé : la photo suivante redemande la position.
  await page.getByRole("button", { name: /^Photos de la ligne 1/ }).first().click();
  await page.getByRole("dialog", { name: "Photo" }).getByRole("button", { name: "Prendre une photo : Après" }).click();
  await expect(page.getByRole("dialog", { name: "Position non autorisée" })).toBeVisible();
  expect(await appels(page)).toBe(2);
});

test("trop lente (code 3) : photo sans lieu, message discret, pas de panneau de refus", async ({ page }) => {
  await stubGeo(page, "delai");
  await ouvrirPhotos(page);
  await prendre(page, "Avant");
  await expect(page.getByRole("button", { name: /^Photo avant/ })).toHaveCount(1);
  await expect(page.getByRole("dialog", { name: "Position non autorisée" })).toHaveCount(0);
  await expect(page.getByText("La position met trop de temps à arriver.").first()).toBeVisible();
  // On redemande à la photo suivante.
  await page.getByRole("button", { name: /^Photos de la ligne 1/ }).first().click();
  await prendre(page, "Après");
  expect(await appels(page)).toBe(2);
});

for (const [mode, attendu] of [
  ["refus", "Position non autorisée."],
  ["delai", "La position met trop de temps à arriver."],
] as const) {
  test(`« Ici » : ${mode} annoncé selon le vrai code`, async ({ page }) => {
    await stubGeo(page, mode);
    await page.goto("?demo=1#/mes-lv");
    await nouvelleLettre(page);
    await page.getByRole("article", { name: "Tour n°1" }).getByRole("button", { name: /Lieu de déchargement/ }).click();
    const sheet = page.getByRole("dialog", { name: /^Déchargement - tour n°/ });
    await sheet.getByRole("button", { name: "Ici", exact: true }).click();
    await expect(page.getByText(attendu).first()).toBeVisible();
    if (mode === "delai") await expect(page.getByText("Position non autorisée.")).toHaveCount(0);
  });
}
