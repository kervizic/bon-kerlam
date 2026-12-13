import { fileURLToPath, URL } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { readFileSync, existsSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import { STORAGE } from "./src/lib/storage-keys.ts";
import { themeBootScript } from "./src/lib/theme-boot.ts";
import { bootGuardScript } from "./src/lib/boot-guard.ts";
import { apiSimulee } from "./tests/e2e/helpers/api-simulee.ts";

// Bascule du 09/12/2026 : l'appli React remplace la bêta à la racine de bon.kerlam.fr
// (/react/… est redirigé par nginx vers /…).
export const BASE = "/";

/** Version publiée (meta app-version + /version.json) : la bêta encore ouverte chez un
 *  chauffeur compare /version.json à sa propre version et se recharge au moment calme. */
export const APP_VERSION = readFileSync(new URL("../VERSION", import.meta.url), "utf8").trim();

/**
 * /LICENSES-THIRD-PARTY.txt (lien « Licences » de Réglages) : généré à chaque construction à
 * partir des dépendances RÉELLEMENT embarquées (package.json « dependencies ») et de la police
 * du logo ; aucun fichier maintenu à la main, aucune dépendance ajoutée.
 */
function licencesTierces(): Plugin {
  return {
    name: "kerlam-licences-tierces",
    generateBundle() {
      const racine = new URL("./", import.meta.url);
      const pkg = JSON.parse(readFileSync(new URL("package.json", racine), "utf8")) as { dependencies?: Record<string, string> };
      const parties = [
        "LICENCES TIERCES - bon.kerlam.fr",
        "================================",
        "",
        "Cette application réutilise les composants tiers suivants. Leurs auteurs et",
        "licences respectives sont reproduits ci-dessous.",
        "",
        "Police Sarpanch (logo « KERLAM ») - Indian Type Foundry - SIL Open Font License 1.1",
        "----------------------------------------------------------------------------------",
        readFileSync(new URL("src/assets/fonts/OFL.txt", racine), "utf8").trim(),
        "",
      ];
      for (const nom of Object.keys(pkg.dependencies ?? {}).sort()) {
        const dossier = new URL(`node_modules/${nom}/`, racine);
        let meta: { version?: string; license?: string | { type?: string }; homepage?: string };
        try {
          meta = JSON.parse(readFileSync(new URL("package.json", dossier), "utf8"));
        } catch {
          continue;
        }
        const licence = typeof meta.license === "string" ? meta.license : meta.license?.type ?? "voir le projet";
        const fichier = ["LICENSE", "LICENSE.md", "LICENSE.txt", "license", "LICENCE"].map((f) => new URL(f, dossier)).find((u) => existsSync(u));
        const titre = `${nom} ${meta.version ?? ""} - ${licence}`.trim();
        parties.push(titre, "-".repeat(Math.min(titre.length, 90)));
        if (meta.homepage) parties.push(`Projet : ${meta.homepage}`);
        parties.push(fichier ? readFileSync(fichier, "utf8").trim() : `Licence : ${licence}`, "");
      }
      this.emitFile({ type: "asset", fileName: "LICENSES-THIRD-PARTY.txt", source: parties.join("\n") + "\n" });
    },
  };
}

/** /version.json et <meta name="app-version"> (signal de mise à jour, cf. front/assets/app-version.js). */
function appVersion(): Plugin {
  return {
    name: "kerlam-app-version",
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "version.json", source: JSON.stringify({ version: APP_VERSION, build: BUILD_ID }) });
    },
    transformIndexHtml: (_html, ctx) => (ctx.path.endsWith("partage.html") ? [] : [{ tag: "meta", attrs: { name: "app-version", content: APP_VERSION }, injectTo: "head" }]),
  };
}

/**
 * Applique le thème forcé (Clair / Sombre) avant le premier rendu : pas de flash.
 * Fichier externe bloquant en tête de <head> (aucun script en ligne : CSP).
 */
function themeBoot(): Plugin {
  const source = () => themeBootScript(STORAGE.local.theme);
  return {
    name: "kerlam-theme-boot",
    configureServer: (server) =>
      void server.middlewares.use(`${BASE}theme-boot.js`, (_req, res) => {
        res.setHeader("Content-Type", "text/javascript");
        res.end(source());
      }),
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "theme-boot.js", source: source() });
    },
    // Page publique de partage : rien de l'appli (ni thème mémorisé, ni garde de démarrage).
    transformIndexHtml: (_html, ctx) => (ctx.path.endsWith("partage.html") ? [] : [{ tag: "script", attrs: { src: `${BASE}theme-boot.js` }, injectTo: "head-prepend" }]),
  };
}

/** Identifiant de ce build (garde anti-boucle de mise à jour). */
const BUILD_ID = new Date().toISOString();

/**
 * Garde-fou anti page blanche, servi en FICHIER externe (boot-guard.js) et chargé
 * avant le module principal : il marche même si le bundle ne se charge pas.
 */
function bootGuard(): Plugin {
  const source = () => bootGuardScript({ recoverKey: STORAGE.session.blankRecovered, scope: BASE, cachePrefix: STORAGE.cachePrefix });
  return {
    name: "kerlam-boot-guard",
    configureServer: (server) =>
      void server.middlewares.use(`${BASE}boot-guard.js`, (_req, res) => {
        res.setHeader("Content-Type", "text/javascript");
        res.end(source());
      }),
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "boot-guard.js", source: source() });
    },
    transformIndexHtml: (_html, ctx) => (ctx.path.endsWith("partage.html") ? [] : [{ tag: "script", attrs: { src: `${BASE}boot-guard.js` }, injectTo: "head" }]),
  };
}

/**
 * /assets/config.js est servi par nginx à la RACINE (hors /react/, hors bundle,
 * jamais dupliqué ici). En local (dev / preview), on sert web/config.local.js
 * s'il existe (ignoré par git), sinon un script vide : sans config, seul le
 * mode démo fonctionne, comme dans front/.
 */
function runtimeConfigLocal(): Plugin {
  const serve = (_req: unknown, res: { setHeader: (k: string, v: string) => void; end: (b: string) => void }) => {
    const local = new URL("./config.local.js", import.meta.url);
    res.setHeader("Content-Type", "text/javascript; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    // Tests e2e hors démo (API simulée par Playwright) : configuration passée par l'environnement.
    if (process.env.BON_E2E_CONFIG) return res.end(process.env.BON_E2E_CONFIG);
    res.end(existsSync(local) ? readFileSync(local, "utf8") : "/* config.js absent en local */\n");
  };
  return {
    name: "kerlam-runtime-config-local",
    configureServer: (server) => void server.middlewares.use("/assets/config.js", serve),
    configurePreviewServer: (server) => {
      server.middlewares.use("/assets/config.js", serve);
      // Tests e2e hors démo : API simulée (tests/e2e/helpers/api-simulee.ts), jamais en production.
      if (process.env.BON_E2E_CONFIG) server.middlewares.use("/e2e-api", (req, res) => void apiSimulee(req, res));
    },
  };
}

export default defineConfig(({ mode }) => ({
  base: BASE,
  // Démo interne : seulement `vite build --mode demo` (tests, captures). Jamais en production.
  define: { "import.meta.env.VITE_BUILD_ID": JSON.stringify(BUILD_ID), "import.meta.env.VITE_DEMO": JSON.stringify(mode === "demo" ? "1" : "") },
  plugins: [
    react(),
    tailwindcss(),
    themeBoot(),
    bootGuard(),
    runtimeConfigLocal(),
    appVersion(),
    licencesTierces(),
    VitePWA({
      // Mise à jour proposée (pas forcée) : la bannière et le « rechargement au
      // moment calme » de front/assets/app-version.js arrivent à l'étape 2.
      registerType: "prompt",
      injectRegister: false,
      // Portée / : même adresse (/sw.js) et même portée que le SW de la bêta, qu'il remplace.
      scope: BASE,
      base: BASE,
      filename: "sw.js",
      includeAssets: ["favicon.svg", "apple-touch-icon.png", "favicon-16.png", "favicon-32.png"],
      // Même identité que l'appli installée de la bêta (id, start_url, noms) : l'appli posée
      // sur l'écran d'accueil reste la même (pas de doublon).
      manifest: {
        id: BASE,
        name: "Lettre de Voiture KERLAM",
        short_name: "LV KERLAM",
        description: "Lettres de voiture dématérialisées KERLAM : saisie chauffeur, contrôle bureau, signature.",
        lang: "fr-FR",
        dir: "ltr",
        start_url: BASE,
        scope: BASE,
        display: "standalone",
        orientation: "portrait",
        background_color: "#F4F4F2",
        theme_color: "#FFFFFF", // = bandeau du haut (--surface-3 clair)
        icons: [
          { src: "icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          { src: "icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        // Préfixe de cache centralisé (bonr-kerlam pendant la phase de test).
        cacheId: STORAGE.cachePrefix,
        globPatterns: ["**/*.{js,mjs,css,html,woff2,png,svg,webmanifest}"],
        // Détecteur « ML » de Scanic (essai du scanner, 10/12/2026) : jamais utilisé (il irait
        // chercher son modèle sur un CDN, interdit par la CSP) ; hors du précache.
        globIgnores: ["**/scanic-mlDetector-*.js", "**/scanic-ort.wasm.min-*.js"],
        navigateFallback: `${BASE}index.html`,
        // Jamais remplacées par l'appli : page publique du partage, pages publiques statiques
        // (conditions, confidentialité, guide d'installation), worker, ancienne adresse /react/
        // (redirigée par nginx).
        navigateFallbackDenylist: [/\/partage\.html/, /^\/(conditions|confidentialite|installer|pages|worker|react)(\/|$)/, /^\/version\.json/, /\.txt$/],
        cleanupOutdatedCaches: true,
        // Configuration (13/12/2026, réseau faible) : servie depuis le cache du téléphone puis
        // rafraîchie en arrière-plan (prise en compte à l'ouverture suivante) ; disponible hors
        // réseau. Jamais de mise en cache de version.json ni des API (cross-origin).
        runtimeCaching: [
          {
            urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname === "/assets/config.js",
            handler: "StaleWhileRevalidate",
            options: { cacheName: `${STORAGE.cachePrefix}-config`, cacheableResponse: { statuses: [200] } },
          },
        ],
      },
    }),
  ],
  resolve: {
    alias: [
      // Production : le jeu de fausses données est remplacé par un module vide.
      ...(mode === "demo" ? [] : [{ find: /^(?:\.|@\/lib\/api)\/demo-data$/, replacement: fileURLToPath(new URL("./src/lib/api/demo-data.prod.ts", import.meta.url)) }]),
      { find: "@", replacement: fileURLToPath(new URL("./src", import.meta.url)) },
    ],
  },
  // Deux pages : l'appli et la page publique de partage des documents (0047).
  build: {
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL("./index.html", import.meta.url)),
        partage: fileURLToPath(new URL("./partage.html", import.meta.url)),
      },
    },
  },
  server: { port: 5180, strictPort: true },
  preview: { port: 4180, strictPort: true },
}));
