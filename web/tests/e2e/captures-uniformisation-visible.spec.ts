/**
 * Uniformisation visible (Manu 09/12/2026) : capture de CHAQUE page (393 clair / sombre ;
 * 1440 pour le bureau) + relevé des styles calculés par rôle (titres, libellés, boutons,
 * champs, listes déroulantes, cartes) pour compter les variantes.
 * UV_DIR=/chemin UV_PHASE=avant|apres npx playwright test captures-uniformisation-visible --project=iphone --project=bureau
 */
import { test, type Page } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";

const DIR = process.env.UV_DIR;
const PHASE = process.env.UV_PHASE ?? "apres";

type Pg = { nom: string; url: string; bureau?: boolean; pret: (p: Page) => Promise<unknown> };

const ouvrirKer = async (p: Page) => {
  await p.getByRole("listitem").filter({ hasText: "KER-03042" }).getByRole("button", { name: /^KER-03042/ }).click();
  await p.getByRole("article", { name: "Tour n°1" }).waitFor();
};
const ouvrirPremiere = async (p: Page) => {
  await p.getByRole("button", { name: /^Ouvrir / }).first().click();
  await p.getByRole("dialog").first().waitFor();
  await p.waitForTimeout(700);
};
const vueBureau = async (p: Page) => {
  const t = p.getByRole("tablist", { name: "Changer de vue" }).first().getByRole("tab", { name: "Bureau" });
  if ((await t.getAttribute("aria-selected")) !== "true") await t.click();
};

const PAGES: Pg[] = [
  { nom: "connexion", url: "&screen=connexion", pret: (p) => p.getByRole("button", { name: /code par mail/i }).first().waitFor() },
  { nom: "chauffeur-bon", url: "#/mes-lv", pret: ouvrirKer },
  { nom: "chauffeur-liste", url: "#/mes-lv", pret: (p) => p.getByText("KER-03042").first().waitFor() },
  { nom: "chauffeur-documents", url: "#/mes-documents", pret: (p) => p.locator("[data-doc-id]").first().waitFor() },
  {
    nom: "chauffeur-document-ecran",
    url: "#/mes-documents",
    pret: async (p) => {
      await p.locator("[data-doc-id]").first().waitFor();
      await p.getByRole("button", { name: "Ajouter un document" }).first().click();
      await p.waitForTimeout(500);
    },
  },
  { nom: "chauffeur-reglages", url: "#/reglages", pret: (p) => p.getByRole("heading", { level: 1, name: "Réglages" }).waitFor() },
  { nom: "bureau-tableau-de-bord", url: "#/dashboard", bureau: true, pret: (p) => p.getByText("Camions actifs").waitFor() },
  { nom: "bureau-lettres", url: "#/lv", bureau: true, pret: (p) => p.getByText("KER-03042").first().waitFor() },
  { nom: "bureau-planning", url: "#/planning", bureau: true, pret: (p) => p.getByRole("heading", { level: 1, name: "Planning" }).waitFor() },
  ...(["projets", "clients", "sites", "camions", "chauffeurs", "articles", "prestations", "utilisateurs"] as const).map((r) => ({
    nom: `bureau-${r}`,
    url: `#/${r}`,
    bureau: true,
    pret: (p: Page) => p.getByRole("button", { name: /^Ouvrir / }).first().waitFor(),
  })),
  ...(["projets", "clients", "sites", "camions", "chauffeurs", "articles", "prestations", "utilisateurs"] as const).map((r) => ({
    nom: `bureau-${r}-fiche`,
    url: `#/${r}`,
    bureau: true,
    pret: ouvrirPremiere,
  })),
  {
    nom: "bureau-documents",
    url: "#/dashboard",
    bureau: true,
    pret: async (p: Page) => {
      await p.getByText("Camions actifs").waitFor();
      await vueBureau(p);
      await p.evaluate(() => (location.hash = "#/mes-documents"));
      await p.getByRole("heading", { level: 1 }).waitFor();
      await p.waitForTimeout(500);
    },
  },
  {
    nom: "bureau-reglages",
    url: "#/dashboard",
    bureau: true,
    pret: async (p: Page) => {
      await p.getByText("Camions actifs").waitFor();
      await vueBureau(p);
      await p.evaluate(() => (location.hash = "#/reglages"));
      await p.getByRole("heading", { level: 1, name: "Réglages" }).waitFor();
    },
  },
  { nom: "partage-public", url: "PARTAGE", pret: (p) => p.getByRole("list", { name: "Documents partagés" }).waitFor() },
];

/** Relevé des styles calculés visibles, par rôle (signature = propriétés qui se voient). */
async function releve(page: Page) {
  return page.evaluate(() => {
    const vis = (el: Element) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none" && !el.closest("[aria-hidden=true],[data-sr-only],.sr-only");
    };
    const px = (v: string | number) => Math.round(typeof v === "number" ? v : parseFloat(v) || 0);
    const col = (v: string) => (v === "rgba(0, 0, 0, 0)" ? "transparent" : v);
    const out: Record<string, Record<string, string[]>> = {};
    const add = (role: string, sig: string, ex: string) => {
      out[role] ??= {};
      const liste = (out[role][sig] ??= []);
      if (liste.length < 3) liste.push(ex.slice(0, 40));
    };
    const txt = (el: Element) => (el.textContent ?? "").trim().replace(/\s+/g, " ") || el.getAttribute("aria-label") || "";
    for (const el of document.querySelectorAll("h1")) if (vis(el)) { const s = getComputedStyle(el); add("titre de page", `${px(s.fontSize)}px ${s.fontWeight}`, txt(el)); }
    for (const el of document.querySelectorAll("h2,h3,h4")) if (vis(el) && !el.closest("[role=dialog]") ) { const s = getComputedStyle(el); add("titre de section", `${px(s.fontSize)}px ${s.fontWeight}`, txt(el)); }
    for (const el of document.querySelectorAll("label")) if (vis(el) && txt(el) && !el.querySelector("input[type=checkbox],button[role=checkbox]")) { const s = getComputedStyle(el); add("libellé de champ", `${px(s.fontSize)}px ${s.fontWeight} ${col(s.color)}`, txt(el)); }
    for (const el of document.querySelectorAll("button, a[href][class*=inline-flex]")) {
      if (!vis(el)) continue;
      const role = el.getAttribute("role");
      if (role && role !== "button") continue;
      if (el.closest("nav[aria-label='Navigation rapide'], [data-sidebar], [role=tablist], [data-viewer], [role=grid] th")) continue;
      const s = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      const texte = (el.textContent ?? "").trim();
      const iconeSeule = !texte || el.classList.contains("sr-only");
      if (r.width > 260 && r.height > 56) continue; // lignes cliquables (cartes)
      const bord = px(s.borderTopWidth) ? `${px(s.borderTopWidth)}px ${col(s.borderTopColor)}` : "sans cadre";
      const kind = iconeSeule ? "action en icône" : "bouton / action en texte";
      const svg = el.querySelector("svg");
      const ic = svg ? `icône ${px(getComputedStyle(svg).width)}` : "sans icône";
      add(kind, iconeSeule ? `${px(r.width)}x${px(r.height)} ${ic} ${col(s.color)}` : `${px(s.fontSize)}px ${s.fontWeight} h${px(r.height)} r${px(s.borderTopLeftRadius)} ${bord} fond ${col(s.backgroundColor)} texte ${col(s.color)} ${ic}`, txt(el));
    }
    for (const el of document.querySelectorAll("input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=hidden]), textarea")) {
      if (!vis(el)) continue;
      const s = getComputedStyle(el);
      add("champ de saisie", `h${px(el.getBoundingClientRect().height)} r${px(s.borderTopLeftRadius)} ${px(s.borderTopWidth)}px ${col(s.borderTopColor)} fond ${col(s.backgroundColor)} ${px(s.fontSize)}px`, el.getAttribute("aria-label") || el.getAttribute("name") || el.id);
    }
    for (const el of document.querySelectorAll("select, [role=combobox], button[aria-haspopup=listbox]")) {
      if (!vis(el)) continue;
      const s = getComputedStyle(el);
      add("liste déroulante", `${el.tagName === "SELECT" ? "NATIVE " : ""}h${px(el.getBoundingClientRect().height)} r${px(s.borderTopLeftRadius)} ${px(s.borderTopWidth)}px fond ${col(s.backgroundColor)} ${px(s.fontSize)}px`, el.getAttribute("aria-label") || el.id || txt(el));
    }
    for (const el of document.querySelectorAll("div, li, section, article, a, button")) {
      if (!vis(el)) continue;
      const s = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      if (r.width < 200 || r.height < 44 || px(s.borderTopLeftRadius) < 6) continue;
      if (!px(s.borderTopWidth) && col(s.backgroundColor) === "transparent") continue;
      if (el.closest("[role=dialog]") && !document.querySelector("[role=dialog]")) continue;
      if (["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName) || el.matches("[role=combobox], form[role=search] *")) continue;
      add("carte / ligne", `r${px(s.borderTopLeftRadius)} ${px(s.borderTopWidth) ? `${px(s.borderTopWidth)}px ${col(s.borderTopColor)}` : "sans cadre"} fond ${col(s.backgroundColor)} ombre ${s.boxShadow === "none" ? "non" : "oui"}`, txt(el));
    }
    return out;
  });
}

test.describe("uniformisation visible", () => {
  test.skip(!DIR, "UV_DIR non défini");
  for (const theme of ["clair", "sombre"] as const)
    test(`toutes les pages ${theme}`, async ({ page, isMobile }) => {
      test.setTimeout(240_000);
      const dir = `${DIR}/${PHASE}`;
      mkdirSync(dir, { recursive: true });
      const largeur = isMobile ? 393 : 1440;
      if (isMobile) await page.setViewportSize({ width: 393, height: 852 });
      const releves: Record<string, unknown> = {};
      for (const pg of PAGES) {
        if (!isMobile && !pg.bureau && pg.nom !== "connexion" && pg.nom !== "partage-public") continue;
        await page.goto(pg.url === "PARTAGE" ? `partage.html?demo=1&theme=${theme}#jeton-demo` : `?demo=1${pg.bureau ? "&role=admin" : ""}&theme=${theme}${pg.url}`);
        try {
          await pg.pret(page);
        } catch (e) {
          releves[pg.nom] = { erreur: String(e).slice(0, 200) };
          continue;
        }
        await page.waitForTimeout(400);
        await page.screenshot({ path: `${dir}/${pg.nom}-${largeur}-${theme}.png`, fullPage: true });
        if (theme === "clair") releves[pg.nom] = await releve(page);
      }
      if (theme === "clair") writeFileSync(`${dir}/releve-${largeur}.json`, JSON.stringify(releves, null, 1));
    });
});
