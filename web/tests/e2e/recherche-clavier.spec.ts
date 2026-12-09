import { expect, test, type Page } from "@playwright/test";
import { ADDRESS_WORDS } from "../../src/components/app/search-words";

/**
 * Pré-remplissage iOS (« Préremplir le contact ») et fiche avec clavier ouvert.
 * Safari devine un champ d'adresse d'après indication, libellé, name et id : aucun
 * champ de RECHERCHE ne doit porter de mot d'adresse.
 */
async function newLetter(page: Page) {
  await page.goto("?demo=1#/mes-lv");
  await page.getByRole("button", { name: "Nouvelle lettre de voiture" }).click();
  await page.getByRole("article", { name: "Tour n°1" }).waitFor();
}

async function searchFieldProblems(page: Page) {
  const fields = await page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLInputElement>("input[type=search], input[role=combobox]")).map((el) => ({
      placeholder: el.placeholder,
      name: el.name,
      id: el.id,
      label: el.getAttribute("aria-label") ?? "",
      title: el.title,
      search: el.type === "search",
      inSearchForm: !!el.closest("form[role=search]"),
      autocomplete: el.getAttribute("autocomplete"),
    })),
  );
  expect(fields.length).toBeGreaterThan(0);
  const out: string[] = [];
  for (const f of fields) {
    for (const k of ["placeholder", "name", "id", "label", "title"] as const)
      if (ADDRESS_WORDS.test(f[k])) out.push(`${f.id || f.name} : mot d'adresse dans ${k} « ${f[k]} »`);
    if (!/_search$/.test(f.name)) out.push(`${f.id} : name « ${f.name} » sans _search`);
    if (f.name.includes("-")) out.push(`${f.id} : tiret dans name`);
    if (f.autocomplete !== "off") out.push(`${f.id} : autocomplete ${f.autocomplete}`);
    if (f.search && !f.inSearchForm) out.push(`${f.id || f.name} : hors de form[role=search]`);
  }
  return out;
}

test.describe("champs de recherche à l'abri du pré-remplissage", () => {
  test("ADDRESS_WORDS repère les mots d'adresse", () => {
    for (const w of ["Site, chantier, rue, ville…", "Adresse du site", "street", "code postal", "kerlam-adresse"]) expect(ADDRESS_WORDS.test(w)).toBe(true);
    for (const w of ["Rechercher…", "Rechercher un lieu", "lieu_search", "Numéro, client…", "Rechercher : Sites"]) expect(ADDRESS_WORDS.test(w)).toBe(false);
  });

  test("lettre du jour : combobox et fiche de lieu", async ({ page }) => {
    await newLetter(page);
    expect(await searchFieldProblems(page)).toEqual([]);
    await page.getByRole("article", { name: "Tour n°1" }).getByRole("button", { name: /Lieu de chargement/ }).click();
    await page.getByRole("searchbox", { name: "Rechercher un lieu" }).waitFor();
    expect(await searchFieldProblems(page)).toEqual([]);
  });

  for (const route of ["#/lv", "#/sites", "#/clients"])
    test(`recherche de liste ${route}`, async ({ page, isMobile }) => {
      await page.goto(`?demo=1${route}`);
      await page.getByRole("heading", { level: 1 }).waitFor();
      const loupe = page.getByRole("button", { name: /^Rechercher/ });
      if (isMobile && (await loupe.count())) await loupe.first().click();
      await page.getByRole("searchbox").first().waitFor();
      expect(await searchFieldProblems(page)).toEqual([]);
    });
});

test.describe("fiche de lieu avec clavier ouvert (zone visible 390 × 400)", () => {
  test("titre, Fermer et champ visibles ; la liste défile", async ({ page, isMobile }) => {
    test.skip(!isMobile, "tiroir mobile");
    await newLetter(page);
    await page.setViewportSize({ width: 390, height: 400 });
    await page.getByRole("article", { name: "Tour n°1" }).getByRole("button", { name: /Lieu de déchargement/ }).click();
    const dialog = page.getByRole("dialog", { name: /^Déchargement - tour n°1/ });
    const field = page.getByRole("searchbox", { name: "Rechercher un lieu" });
    await field.focus();
    await page.waitForTimeout(500);
    for (const loc of [dialog.getByRole("heading", { name: /^Déchargement - tour n°1/ }), dialog.getByRole("button", { name: "Fermer" }), field]) {
      const b = (await loc.boundingBox())!;
      expect(b.y).toBeGreaterThanOrEqual(0);
      expect(b.y + b.height).toBeLessThanOrEqual(400);
    }
    const liste = dialog.locator("[data-lieu-liste]");
    const lb = (await liste.boundingBox())!;
    expect(lb.y + lb.height).toBeLessThanOrEqual(400.5);
    const { sh, ch } = await liste.evaluate((e) => ({ sh: e.scrollHeight, ch: e.clientHeight }));
    expect(sh).toBeGreaterThan(ch);
    await liste.evaluate((e) => e.scrollBy(0, 200));
    expect(await liste.evaluate((e) => e.scrollTop)).toBeGreaterThan(0);
    // Le titre n'a pas bougé pendant le défilement de la liste.
    expect((await dialog.getByRole("heading").first().boundingBox())!.y).toBeGreaterThanOrEqual(0);
  });
});

test("Aujourd'hui : en bas de page, « Signer » n'est pas caché par la barre du bas", async ({ page, isMobile }) => {
  test.skip(!isMobile, "barre du bas mobile");
  await page.goto("?demo=1#/mes-lv");
  await page.getByRole("listitem").filter({ hasText: "KER-03042" }).getByRole("button", { name: /^KER-03042/ }).click();
  await page.getByRole("article", { name: "Tour n°1" }).waitFor();
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(300);
  const signer = (await page.getByRole("group", { name: "Fin du bon" }).getByRole("button", { name: /Signer/ }).boundingBox())!;
  const barre = (await page.getByRole("navigation", { name: "Navigation rapide" }).boundingBox())!;
  expect(signer.y + signer.height).toBeLessThanOrEqual(barre.y);
});
