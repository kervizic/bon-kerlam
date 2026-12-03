import { afterEach } from "vitest";
import { installDomPolyfills } from "./dom-polyfills";

if (typeof document !== "undefined") installDomPolyfills();

// Nettoyage commun aux tests jsdom (les tests en environnement node n'ont pas de DOM).
afterEach(async () => {
  if (typeof document === "undefined") return;
  const { cleanup } = await import("@testing-library/react");
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
  document.documentElement.removeAttribute("data-theme");
});
