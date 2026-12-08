import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { AppProviders } from "./app/providers";
import { AppUpdateSourceContext } from "./components/app/app-update-prompt";
import { usePwaUpdateSource } from "./app/pwa-update";
import { startRegistryLabelsFr } from "./lib/registry-labels-fr";
import { initTheme } from "./lib/theme";
import { startInputModality } from "./lib/input-modality";
import "./index.css";

initTheme();
startInputModality();
startRegistryLabelsFr();

const root = document.getElementById("root");
if (!root) throw new Error("Élément #root introuvable");

createRoot(root).render(
  <StrictMode>
    {/* Service worker : production uniquement (pas en dev ni dans les tests). */}
    {import.meta.env.PROD && "serviceWorker" in navigator ? (
      <AppUpdateSourceContext.Provider value={usePwaUpdateSource}>
        <AppProviders>
          <App />
        </AppProviders>
      </AppUpdateSourceContext.Provider>
    ) : (
      <AppProviders>
        <App />
      </AppProviders>
    )}
  </StrictMode>,
);
