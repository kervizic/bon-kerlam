/** Lot « Tours et listes de choix » (Manu 09/12/2026). LC_DIR (facultatif) : capture de la liste des sites. */
import { expect, test } from "@playwright/test";
import { nouvelleLettre } from "./helpers/screens";

const DIR = process.env.LC_DIR;

async function nouveauBon(page: import("@playwright/test").Page, theme = "clair") {
  await page.goto(`?demo=1&theme=${theme}#/mes-lv`);
  await page.getByText("KER-03042").first().waitFor();
  await nouvelleLettre(page);
  await page.getByRole("article", { name: "Tour n°1" }).waitFor();
}

test("liste des sites : « Les plus utilisés » en tête (5 au plus), puis la liste complète", async ({ page, isMobile }) => {
  if (isMobile) await page.setViewportSize({ width: 393, height: 852 });
  await nouveauBon(page, "sombre");
  await page.getByRole("article", { name: "Tour n°1" }).getByRole("button", { name: /Lieu de déchargement/ }).click();
  const fen = page.getByRole("dialog", { name: /^Déchargement - tour n°1/ });
  await fen.waitFor();
  const groupe = fen.getByRole("heading", { name: "Les plus utilisés" });
  await expect(groupe).toBeVisible();
  const titres = await fen.locator("h3").allTextContents();
  expect(titres[0]).toBe("Les plus utilisés"); // tout en haut
  const n = await groupe.locator("xpath=following-sibling::ul[1]/li").count();
  expect(n).toBeGreaterThan(0);
  expect(n).toBeLessThanOrEqual(5);
  await expect(fen.getByRole("heading", { name: "Sites" })).toBeVisible(); // la liste complète suit
  if (DIR && isMobile) {
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${DIR}/liste-sites-393-sombre.png` });
  }
});

test("« Inverser » : icône seule à droite de « Chargement », plus de ligne « Inverser »", async ({ page }) => {
  await nouveauBon(page);
  const tour = page.getByRole("article", { name: "Tour n°1" });
  // « Inverser » n'existe qu'une fois le tour enregistré (premier lieu choisi), comme avant.
  await tour.getByRole("button", { name: /Lieu de chargement/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: /Site Nord Valoris/ }).first().click();
  await expect(tour.getByText(/^Inverser$/)).toHaveCount(0);
  const icone = tour.getByRole("list", { name: "Itinéraire du tour n°1" }).getByRole("button", { name: "Inverser chargement et déchargement" });
  await expect(icone).toBeVisible();
  const b = (await icone.boundingBox())!;
  expect(Math.round(b.width)).toBe(48);
});

test("chantier sans adresse : « Ici » enregistre l'adresse de la position sur le chantier", async ({ page, context, browserName }) => {
  test.skip(browserName === "webkit", "géolocalisation simulée : Chromium");
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 48.8773, longitude: 2.705 });
  await nouveauBon(page);
  await page.getByRole("article", { name: "Tour n°1" }).getByRole("button", { name: /Lieu de déchargement/ }).click();
  const fen = page.getByRole("dialog", { name: /^Déchargement - tour n°1/ });
  const ici = fen.getByRole("button", { name: /^Ici : adresse de votre position pour / }).first();
  await expect(ici).toBeVisible();
  const nom = ((await ici.getAttribute("aria-label")) ?? "").replace(/^Ici : adresse de votre position pour /, "");
  await ici.click();
  await expect(page.getByText(`Adresse enregistrée pour ${nom}.`)).toBeVisible();
  await expect(page.getByRole("article", { name: "Tour n°1" }).getByRole("button", { name: /Lieu de déchargement : (?!Choisir)/ })).toBeVisible();
});

test("Réglages : le lien « Licences » affiche le fichier", async ({ page }) => {
  const r = await page.request.get("LICENSES-THIRD-PARTY.txt");
  expect(r.status()).toBe(200);
  expect(r.headers()["content-type"]).toMatch(/text\/plain/);
  expect(await r.text()).toContain("LICENCES TIERCES - bon.kerlam.fr");
  await page.goto("?demo=1#/reglages");
  await expect(page.getByRole("link", { name: "Licences" })).toHaveAttribute("href", "/LICENSES-THIRD-PARTY.txt");
});
