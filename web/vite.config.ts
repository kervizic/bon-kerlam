import { fileURLToPath, URL } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { readFileSync, existsSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import { STORAGE } from "./src/lib/storage-keys.ts";
import { themeBootScript } from "./src/lib/theme-boot.ts";

// Servie en parallèle de la bêta sous https://bon.kerlam.fr/react/ pendant la phase
// de test : tous les fichiers générés vivent sous /react/.
export const BASE = "/react/";

/** Applique le thème forcé (Clair / Sombre) avant le premier rendu : pas de flash. */
function themeBoot(): Plugin {
  return {
    name: "kerlam-theme-boot",
    transformIndexHtml: () => [
      { tag: "script", children: themeBootScript(STORAGE.local.theme), injectTo: "head-prepend" },
    ],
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
    res.end(existsSync(local) ? readFileSync(local, "utf8") : "/* config.js absent en local */\n");
  };
  return {
    name: "kerlam-runtime-config-local",
    configureServer: (server) => void server.middlewares.use("/assets/config.js", serve),
    configurePreviewServer: (server) => void server.middlewares.use("/assets/config.js", serve),
  };
}

export default defineConfig({
  base: BASE,
  plugins: [
    react(),
    tailwindcss(),
    themeBoot(),
    runtimeConfigLocal(),
    VitePWA({
      // Mise à jour proposée (pas forcée) : la bannière et le « rechargement au
      // moment calme » de front/assets/app-version.js arrivent à l'étape 2.
      registerType: "prompt",
      injectRegister: false,
      // Portée /react/ : n'interfère pas avec le SW de la bêta (portée /).
      scope: BASE,
      base: BASE,
      filename: "sw.js",
      includeAssets: ["favicon.svg", "apple-touch-icon.png"],
      manifest: {
        id: BASE,
        name: "LV KERLAM (test)",
        short_name: "LV KERLAM (test)",
        description: "Version de test React des lettres de voiture KERLAM.",
        lang: "fr-FR",
        dir: "ltr",
        start_url: BASE,
        scope: BASE,
        display: "standalone",
        orientation: "portrait",
        background_color: "#F4F4F2",
        theme_color: "#FD8008",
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
        navigateFallback: `${BASE}index.html`,
        navigateFallbackAllowlist: [/^\/react\//],
        cleanupOutdatedCaches: true,
        // Jamais de mise en cache de config.js, version.json ni des API (cross-origin).
        runtimeCaching: [],
      },
    }),
  ],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  server: { port: 5180, strictPort: true },
  preview: { port: 4180, strictPort: true },
});
