import { test, type Page } from "@playwright/test";

/**
 * Captures (revue visuelle). Désactivées par défaut :
 *   CAPTURES_DIR=/chemin npx playwright test captures
 * Nommage : <ecran>-<etat>-<mobile|bureau>-<clair|sombre>.png
 */
const DIR = process.env.CAPTURES_DIR;
const ONLY = process.env.CAPTURES_ONLY; // filtre optionnel sur le nom d'écran

interface Shot {
  name: string;
  url: string;
  /** Action avant la capture (ouvrir un menu, remplir…). */
  prepare?: (page: Page, isMobile: boolean) => Promise<void>;
  fullPage?: boolean;
}

/** Fait défiler jusqu'en bas (captures sans « pleine page » : la barre du bas est fixe). */
export async function scrollToEnd(page: Page) {
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
}

const SHOTS: Shot[] = [
  { name: "coquille-chauffeur", url: "#/mes-lv" },
  {
    name: "menu-plus",
    url: "#/clients",
    prepare: async (page, isMobile) => {
      if (isMobile) await page.getByRole("button", { name: "Plus", exact: true }).click();
    },
  },
  { name: "connexion-choix", url: "&screen=connexion&faceid=1" },
  {
    name: "connexion-code",
    url: "&screen=connexion",
    prepare: async (page) => {
      await page.getByRole("button", { name: "Recevoir un code par mail" }).click();
      await page.getByLabel("Adresse e-mail").fill("demo.chauffeur@kerlam.fr");
      await page.getByRole("button", { name: "Recevoir le code" }).click();
      await page.getByLabel("Code reçu par e-mail").waitFor();
    },
  },
  { name: "non-autorise", url: "&screen=non-autorise" },
  { name: "reglages-haut", url: "#/reglages" },
  { name: "mes-lettres-liste", url: "#/mes-lv" },
  {
    name: "fiche-rapide-client",
    url: "#/today",
    prepare: async (page) => {
      await page.locator("#f_client_search").fill("Carrières Démo Nouvelles");
      await page.getByRole("option", { name: /Créer un client/ }).click();
      await page.getByRole("dialog", { name: "Nouveau client" }).getByLabel(/Adresse, CP et ville/).focus();
    },
  },
  {
    name: "lieu-recherche",
    url: "#/mes-lv",
    prepare: async (page) => {
      await page.getByRole("button", { name: "Nouvelle lettre de voiture" }).click();
      await page.getByRole("article", { name: "Tour n°1" }).getByRole("button", { name: /Lieu de déchargement/ }).click();
      await page.getByLabel("Rechercher un lieu").fill("Port");
      await page.getByRole("heading", { name: "Adresses" }).waitFor();
    },
  },
  ...(["documents-liste", "documents-fiche", "documents-scanner", "documents-montrer"] as const).map((name) => ({
    name,
    url: "#/mes-documents",
    prepare: async (page: Page) => {
      const doc = new URL("./fixtures/document.png", import.meta.url).pathname;
      await page.getByRole("button", { name: "Ajouter un document" }).click();
      const sheet = page.getByRole("dialog", { name: /Nouveau document/ });
      const chooser = page.waitForEvent("filechooser");
      await sheet.getByRole("button", { name: "Recto : photo" }).click();
      await (await chooser).setFiles(doc);
      const scanner = page.getByRole("dialog", { name: "Recadrer le document" });
      await scanner.getByRole("button", { name: "Coin haut gauche" }).waitFor();
      if (name === "documents-scanner") return;
      await scanner.getByRole("button", { name: "Valider" }).click();
      await scanner.waitFor({ state: "hidden" });
      await page.getByLabel("N° (facultatif)").fill("12AB34567");
      await page.getByLabel("Expiration (facultatif)").fill("2027-01-10");
      if (name === "documents-fiche") return;
      await page.keyboard.press("Escape");
      if (name === "documents-montrer") {
        await page.getByRole("button", { name: "Montrer" }).first().click();
        await page.getByRole("img", { name: /recto/ }).waitFor();
      }
    },
  })),
  {
    name: "photos-ligne",
    url: "#/mes-lv",
    prepare: async (page) => {
      await page.getByRole("listitem").filter({ hasText: "KER-03042" }).getByRole("button", { name: /^KER-03042/ }).click();
      const photoPath = new URL("./fixtures/photo.png", import.meta.url).pathname;
      for (const type of ["Avant", "Après"]) {
        await page.getByRole("button", { name: /^Photos de la ligne 1/ }).first().click();
        const chooser = page.waitForEvent("filechooser");
        await page.getByRole("dialog", { name: "Photo" }).getByRole("button", { name: type, exact: true }).click();
        await (await chooser).setFiles(photoPath);
      }
      await page.getByRole("button", { name: /^Photo après/ }).first().evaluate((el) => el.scrollIntoView({ block: "center" }));
    },
  },
  {
    name: "photos-visionneuse",
    url: "#/mes-lv",
    prepare: async (page) => {
      await page.getByRole("listitem").filter({ hasText: "KER-03042" }).getByRole("button", { name: /^KER-03042/ }).click();
      await page.getByRole("button", { name: /^Photos de la ligne 1/ }).first().click();
      const chooser = page.waitForEvent("filechooser");
      await page.getByRole("dialog", { name: "Photo" }).getByRole("button", { name: "Prendre une photo : Avant" }).click();
      await (await chooser).setFiles(new URL("./fixtures/photo.png", import.meta.url).pathname);
      await page.getByRole("button", { name: /^Photo avant/ }).first().click();
      await page.getByRole("dialog", { name: /Avant · 1\/1/ }).waitFor();
    },
  },
  {
    name: "installation",
    url: "#/reglages",
    prepare: async (page) => {
      await page.getByRole("region", { name: "Installer l'application" }).getByRole("button", { name: "Comment installer" }).click();
      const sheet = page.getByRole("dialog", { name: "Installer l'application" });
      await sheet.getByRole("button", { name: "Autres appareils" }).click();
      await sheet.getByRole("button", { name: "iPhone / iPad - Safari (iOS 26)" }).click();
      await page.waitForTimeout(500);
    },
  },
  {
    name: "signature-choix",
    url: "#/mes-lv",
    prepare: async (page) => {
      await page.getByRole("listitem").filter({ hasText: "KER-03042" }).getByRole("checkbox").click();
      await page.getByRole("region", { name: "Sélection" }).getByRole("button", { name: "Signer" }).click();
      await page.getByRole("dialog", { name: "Signer" }).getByRole("radio").first().check();
    },
  },
  {
    name: "signature-cadre",
    url: "#/mes-lv",
    prepare: async (page) => {
      await page.getByRole("listitem").filter({ hasText: "KER-03042" }).getByRole("checkbox").click();
      await page.getByRole("region", { name: "Sélection" }).getByRole("button", { name: "Signer" }).click();
      const sheet = page.getByRole("dialog", { name: "Signer" });
      await sheet.getByRole("radio").first().check();
      await sheet.getByRole("button", { name: "Signer sur ce téléphone" }).click();
      await page.getByRole("dialog", { name: "Signature du client" }).waitFor();
      await page.waitForTimeout(600); // fin de l'animation d'ouverture du tiroir
      const canvas = page.getByRole("img", { name: /Cadre de signature/ });
      const box = (await canvas.boundingBox())!;
      await page.mouse.move(box.x + 40, box.y + box.height / 2);
      await page.mouse.down();
      for (let i = 1; i <= 12; i++) await page.mouse.move(box.x + 40 + i * 18, box.y + box.height / 2 + (i % 2 ? 18 : -18), { steps: 3 });
      await page.mouse.up();
    },
  },
  { name: "aujourdhui-haut", url: "#/today" },
  { name: "aujourdhui-bas", url: "#/today", prepare: scrollToEnd },
  {
    name: "aujourdhui-prestations",
    url: "#/today",
    prepare: async (page) => {
      await page.getByRole("button", { name: "Ajouter une prestation" }).click();
      await page.getByRole("region", { name: "Prestations" }).evaluate((el) => el.scrollIntoView({ block: "center" }));
    },
  },
  {
    name: "aujourdhui-tour",
    url: "#/mes-lv",
    prepare: async (page) => {
      await page.getByRole("button", { name: "Nouvelle lettre de voiture" }).click();
      const tour = page.getByRole("article", { name: "Tour n°1" });
      await tour.getByRole("button", { name: /Lieu de chargement/ }).click();
      await page.getByRole("dialog").getByRole("listitem").first().getByRole("button").first().click();
      await tour.getByRole("button", { name: /Lieu de déchargement/ }).click();
      await page.getByLabel("Rechercher un lieu").fill("12 rue du Port, 93460 Gournay-sur-Marne");
      await page.getByRole("button", { name: /Utiliser cette adresse/ }).click();
      await tour.getByRole("button", { name: /^Retour chargé : / }).click();
      await tour.scrollIntoViewIfNeeded();
      await tour.evaluate((el) => el.scrollIntoView({ block: "start" }));
    },
  },
  {
    name: "mes-lettres-selection",
    url: "#/mes-lv",
    prepare: async (page) => {
      await page.getByRole("checkbox", { name: /^Sélectionner/ }).first().click();
    },
  },
  {
    name: "mes-lettres-annulation",
    url: "#/mes-lv",
    prepare: async (page) => {
      await page.getByRole("listitem").filter({ hasText: /KER-/ }).first().getByRole("checkbox").click();
      await page.getByRole("button", { name: "Supprimer la sélection" }).click();
      await page.getByRole("dialog").waitFor();
    },
  },
  { name: "reglages-bas", url: "#/reglages", prepare: scrollToEnd },
  // Compléments 2b : photos (prendre / importer, aide position refusée).
  {
    name: "photos-choix",
    url: "#/mes-lv",
    prepare: async (page: Page) => {
      await page.getByRole("listitem").filter({ hasText: "KER-03042" }).getByRole("button", { name: /^KER-03042/ }).click();
      await page.getByRole("button", { name: /^Photos de la ligne 1/ }).first().click();
      await page.getByRole("dialog", { name: "Photo" }).waitFor();
    },
  },
  {
    name: "photos-aide-position",
    url: "#/mes-lv",
    prepare: async (page: Page) => {
      await page.getByRole("listitem").filter({ hasText: "KER-03042" }).getByRole("button", { name: /^KER-03042/ }).click();
      await page.getByRole("button", { name: /^Photos de la ligne 1/ }).first().click();
      const chooser = page.waitForEvent("filechooser");
      await page.getByRole("dialog", { name: "Photo" }).getByRole("button", { name: "Prendre une photo : Avant" }).click();
      await (await chooser).setFiles(new URL("./fixtures/photo.png", import.meta.url).pathname);
      await page.getByRole("dialog", { name: "Position non autorisée" }).waitFor();
    },
  },
  // Étape 2b : pages annexes et écrans bureau.
  { name: "annexe-conditions", url: "#/conditions" },
  { name: "annexe-confidentialite", url: "#/confidentialite" },
  { name: "bureau-dashboard", url: "#/dashboard", prepare: async (page: Page) => void (await page.getByText("Camions actifs").waitFor()) },
  { name: "bureau-lv", url: "#/lv", prepare: async (page: Page) => void (await page.getByText("KER-03042").first().waitFor()) },
  { name: "bureau-planning", url: "#/planning" },
  {
    name: "bureau-reglages",
    url: "#/reglages",
    prepare: async (page: Page) => page.getByRole("region", { name: "Réglages bureau" }).scrollIntoViewIfNeeded(),
  },
  { name: "bureau-lv-tri", url: "#/lv", prepare: async (page: Page, isMobile: boolean) => { if (!isMobile) await page.getByRole("columnheader", { name: /^Date/ }).getByRole("button").click(); await page.getByText("KER-03042").first().waitFor(); } },
  { name: "bureau-sites-termines", url: "#/sites", prepare: async (page: Page) => { await page.getByRole("tab", { name: "Terminés" }).click(); await page.getByRole("button", { name: /^Ouvrir / }).first().waitFor(); } },
  // Liste puis fiche ouverte.
  ...(["clients", "sites", "projets", "camions", "chauffeurs", "articles", "prestations", "utilisateurs"] as const).flatMap((route) => [
    { name: `bureau-${route}`, url: `#/${route}`, prepare: async (page: Page) => void (await page.getByRole("button", { name: /^Ouvrir / }).first().waitFor()) },
    {
      name: `bureau-${route}-fiche`,
      url: `&role=admin#/${route}`,
      prepare: async (page: Page) => {
        await page.getByRole("button", { name: /^Ouvrir / }).first().click();
        await page.getByRole("dialog").waitFor();
      },
    },
  ]),
];

export function registerShots(shots: Shot[]) {
  test.describe("captures", () => {
    test.skip(!DIR, "CAPTURES_DIR non défini");
    for (const shot of shots) {
      if (ONLY && !shot.name.startsWith(ONLY)) continue;
      for (const theme of ["clair", "sombre"] as const) {
        test(`${shot.name} ${theme}`, async ({ page, isMobile }) => {
          const [hashOrParams, hash] = shot.url.startsWith("#") ? ["", shot.url] : [shot.url, ""];
          await page.goto(`?demo=1&theme=${theme}${hashOrParams}${hash}`);
          await page.locator("h1, h2").first().waitFor();
          if (shot.prepare) await shot.prepare(page, isMobile);
          await page.waitForTimeout(450); // fin des animations d'entrée
          await page.screenshot({
            path: `${DIR}/${shot.name}-${isMobile ? "mobile" : "bureau"}-${theme}.png`,
            fullPage: shot.fullPage ?? false,
          });
        });
      }
    }
  });
}

registerShots(SHOTS);
