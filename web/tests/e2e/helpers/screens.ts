import type { Page } from "@playwright/test";

/** Écrans principaux (captures « après » et contrôle axe de fin de passe). */
export interface Screen {
  name: string;
  /** « #/route » ou paramètres « &screen=… ». */
  url: string;
  ready: (page: Page) => Promise<unknown>;
}

const openKer = async (page: Page) => {
  await page.getByRole("listitem").filter({ hasText: "KER-03042" }).getByRole("button", { name: /^KER-03042/ }).click();
  await page.getByRole("article", { name: "Tour n°1" }).waitFor();
};

export const SCREENS: Screen[] = [
  { name: "connexion", url: "&screen=connexion", ready: (p) => p.getByRole("button", { name: /code par mail/i }).first().waitFor() },
  { name: "aujourdhui", url: "#/mes-lv", ready: openKer },
  { name: "mes-lettres", url: "#/mes-lv", ready: (p) => p.getByText("KER-03042").first().waitFor() },
  {
    name: "signature",
    url: "#/mes-lv",
    ready: async (p) => {
      await p.getByRole("listitem").filter({ hasText: "KER-03042" }).getByRole("checkbox").click();
      await p.getByRole("region", { name: "Sélection" }).getByRole("button", { name: "Signer" }).click();
      await p.getByRole("button", { name: /^Signer sur place/ }).first().click();
      await p.getByRole("dialog", { name: "Signature du client" }).getByText("KER-03042").first().waitFor();
    },
  },
  { name: "mes-documents", url: "#/mes-documents", ready: (p) => p.getByRole("heading", { level: 1 }).waitFor() },
  { name: "reglages", url: "#/reglages", ready: (p) => p.getByRole("heading", { level: 1, name: "Réglages" }).waitFor() },
  { name: "tableau-de-bord", url: "#/dashboard", ready: (p) => p.getByText("Camions actifs").waitFor() },
  { name: "lettres-bureau", url: "#/lv", ready: (p) => p.getByText("KER-03042").first().waitFor() },
  {
    name: "lettres-bureau-recherche",
    url: "#/lv",
    ready: async (p) => {
      await p.getByText("KER-03042").first().waitFor();
      // Recherche des lettres toujours visible (barre d'outils, Manu 09/12/2026).
      await p.getByRole("searchbox", { name: "Rechercher une lettre" }).waitFor();
    },
  },
  { name: "bascule-chauffeur", url: "#/mes-lv", ready: (p) => p.getByRole("tablist", { name: "Changer de vue" }).first().waitFor() },
  { name: "bascule-bureau", url: "#/dashboard", ready: (p) => p.getByText("Camions actifs").waitFor() },
  { name: "planning", url: "#/planning", ready: (p) => p.getByRole("heading", { level: 1, name: "Planning" }).waitFor() },
  ...(["projets", "clients", "sites", "camions", "chauffeurs", "articles", "prestations", "utilisateurs"] as const).map((r) => ({
    name: r,
    url: `#/${r}`,
    ready: (p: Page) => p.getByRole("button", { name: /^Ouvrir / }).first().waitFor(),
  })),
  { name: "conditions", url: "#/conditions", ready: (p) => p.getByRole("heading", { level: 1 }).waitFor() },
];

export function screenUrl(s: Screen, theme: "clair" | "sombre"): string {
  return s.url.startsWith("#") ? `?demo=1&theme=${theme}${s.url}` : `?demo=1&theme=${theme}${s.url}`;
}

/** Liste : affiche exactement ces états (interrupteurs « À signer / Signées / Annulées »). */
export async function etatsLettres(page: import("@playwright/test").Page, voulus: Array<"À signer" | "Signées" | "Annulées">, opts: { tap?: boolean } = {}) {
  // Filtre à choix multiples (Manu 10/12/2026) : champ « États affichés » -> panneau de cases.
  await page.getByRole("button", { name: /^États affichés : / }).click();
  const panneau = page.getByRole("dialog", { name: "États affichés" });
  const cocher = async (n: string) => {
    const c = panneau.getByRole("checkbox", { name: n, exact: true });
    if (opts.tap) await c.tap();
    else await c.click();
  };
  const etat = async (n: string) => (await panneau.getByRole("checkbox", { name: n, exact: true }).getAttribute("aria-checked")) === "true";
  const tous = ["À signer", "Signées", "Annulées"] as const;
  for (const n of voulus) if (!(await etat(n))) await cocher(n);
  for (const n of tous) if (!voulus.includes(n) && (await etat(n))) await cocher(n);
  await page.keyboard.press("Escape");
  await panneau.waitFor({ state: "hidden" });
}

/**
 * Ouvre une lettre NEUVE (tests). Le bouton « Nouvelle lettre de voiture » de la Liste est
 * retiré (Manu 09/12/2026) : on emprunte le même chemin interne que « Terminer le bon »
 * (navigation vers #/today avec l'état { nouvelle: true }).
 */
export async function nouvelleLettre(page: import("@playwright/test").Page) {
  await page.evaluate(() => {
    const idx = ((history.state as { idx?: number } | null)?.idx ?? 0) + 1;
    history.pushState({ usr: { nouvelle: true }, key: Math.random().toString(36).slice(2, 10), idx }, "", "#/today");
    window.dispatchEvent(new PopStateEvent("popstate", { state: history.state }));
  });
}
