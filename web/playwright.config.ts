import { defineConfig, devices } from "@playwright/test";

/**
 * Smoke e2e en mode démo, sur le build de production servi sous /react/
 * (vite preview). Navigateurs : ceux de Playwright 1.59.1 (chromium 1217).
 */
// Port configurable (plusieurs copies du dépôt peuvent tourner en même temps).
const PORT = Number(process.env.PW_PORT ?? 4180);

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}/`,
    // Locale et fuseau d'un iPhone français : heures en 24 h dans les champs natifs.
    locale: "fr-FR",
    timezoneId: "Europe/Paris",
    launchOptions: { args: ["--lang=fr-FR"] },
    trace: "retain-on-failure",
  },
  projects: [
    { name: "bureau", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    {
      name: "mobile",
      use: { ...devices["Pixel 7"], viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 },
    },
    {
      // Moteur Safari (WebKit de Playwright) avec un profil iPhone 15 : mise en
      // page mobile propre à Safari (champs natifs date / heure / select). Ce
      // n'est PAS Safari iOS : ni clavier, ni barre de pré-remplissage, ni
      // sélecteurs natifs d'iOS (cf. DECISIONS.md). Sous-ensemble de tests.
      name: "iphone",
      use: { ...devices["iPhone 15"], launchOptions: {} },
      testMatch: [
        "hauteurs.spec.ts",
        "documents-bon-courant.spec.ts",
        "scanner-essai.spec.ts",
        "scanner-essai-entrees.spec.ts",
        "scanner-format.spec.ts",
        "scanner-originaux.spec.ts",
        "regle-bons.spec.ts",
        "demarrage-reseau.spec.ts",
        "hors-reseau-iphone.spec.ts",
        "bon-sur-telephone.spec.ts",
        "mesure-cartes.spec.ts",
        "recherche-clavier.spec.ts",
        "horaires.spec.ts",
        "tours.spec.ts",
        "captures-webkit.spec.ts",
        "captures-lisibilite.spec.ts",
        "captures-projets.spec.ts",
        "projets-contact.spec.ts",
        "lieu-modifier.spec.ts",
        "captures-numerotation.spec.ts",
        "captures-prestations.spec.ts",
        "clavier.spec.ts",
        "captures-fiche.spec.ts",
        "fiche.spec.ts",
        "rien-de-flottant.spec.ts",
        "envoi-signature.spec.ts",
        "captures-impeccable.spec.ts",
        "inventaire-polices.spec.ts",
        "captures-polices.spec.ts",
        "visionneuse.spec.ts",
        "captures-visionneuse.spec.ts",
        "glisser-tactile.spec.ts",
        "partage.spec.ts",
        "captures-partage.spec.ts",
        "captures-retouches-0912.spec.ts",
        "poignee.spec.ts",
        "lot-0912.spec.ts",
        "captures-lot-midi.spec.ts",
        "captures-liste-a.spec.ts",
        "captures-uniformisation-visible.spec.ts",
        "captures-bascule.spec.ts",
        "barre-cliquable.spec.ts",
        "ouverture.spec.ts",
        "chargement.spec.ts",
        "captures-contours.spec.ts",
        "clavier-panneau.spec.ts",
        "faceid-maj.spec.ts",
        "listes-choix.spec.ts",
        "retour-charge.spec.ts",
        "panneaux-formulaire.spec.ts",
        "reprises.spec.ts",
        "captures-uniformisation.spec.ts",
        "focus-toucher.spec.ts",
        "photo-position.spec.ts",
        "panneaux-menu.spec.ts",
        "tour-lieux-suivant.spec.ts",
        "documents-partages.spec.ts",
        "captures-signer-filtre.spec.ts",
        "menu-bureau.spec.ts",
        "captures-retouches.spec.ts",
        "captures-documents.spec.ts",
        "captures-barre-titres.spec.ts",
        "captures-poubelle.spec.ts",
        "captures-glisser-documents.spec.ts",
      ],
    },
  ],
  webServer: {
    // Build de TEST (démo interne), distinct du build de production servi sous /react/.
    // Hors démo (sans ?demo=1), la configuration pointe vers une API simulée par les tests
    // (/e2e-api, interceptée par Playwright) : démarrage réel (session, profil, bon).
    command: `npx vite build --mode demo --outDir dist-demo --emptyOutDir >/dev/null && BON_E2E_CONFIG='window.BON_CFG={API_URL:"http://localhost:${PORT}/e2e-api",ANON_KEY:"anon-e2e",GOOGLE_ENABLED:false};' npx vite preview --mode demo --outDir dist-demo --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
