import { fileURLToPath, URL } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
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

export default defineConfig({
  base: BASE,
  plugins: [react(), tailwindcss(), themeBoot()],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  server: { port: 5180, strictPort: true },
  preview: { port: 4180, strictPort: true },
});
