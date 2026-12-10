/**
 * Mesure de la détection sur des cartes plastifiées fabriquées (Manu 10/12/2026 : « Le calibrage
 * auto a du mal mais ca fonctionne », « carte plastifié »). Sous la CSP du site (repli JavaScript
 * de Scanic). Rapport : MESURE_RAPPORT=1 npx playwright test mesure-cartes --project=bureau
 */
import { expect, test } from "@playwright/test";
import { SCENES } from "./helpers/cartes-essai";
import { avecCspSite, mesurer, type Mesure } from "./helpers/mesure-detection";

const GRAINES = [1, 2, 3, 4, 5, 6, 7, 8];

test("mesure de la détection des cartes plastifiées", async ({ page, browserName }) => {
  // Référence : Chromium (CSP appliquée au WebAssembly, comme le site). WebKit : MESURE_TOUS=1.
  test.skip(browserName !== "chromium" && !process.env.MESURE_TOUS, "mesure de référence sous Chromium");
  test.setTimeout(600_000);
  await avecCspSite(page);
  await page.goto("?demo=1#/mes-documents");
  await page.waitForFunction(() => typeof (window as unknown as { __moteurEssai?: unknown }).__moteurEssai === "function");
  const toutes: Mesure[] = [];
  for (const scene of SCENES) for (const g of GRAINES) toutes.push(await mesurer(page, scene, g));
  const lignes = SCENES.map((scene) => {
    const m = toutes.filter((x) => x.scene === scene);
    const justes = m.filter((x) => x.trouve && x.ecartPct <= 3);
    const ecarts = m.filter((x) => x.trouve).map((x) => x.ecartPct).sort((a, b) => a - b);
    return {
      scene,
      justes: `${justes.length}/${m.length}`,
      trouves: `${m.filter((x) => x.trouve).length}/${m.length}`,
      ecartMedian: ecarts.length ? ecarts[Math.floor(ecarts.length / 2)]!.toFixed(1) : "-",
      msMoyen: Math.round(m.reduce((s, x) => s + x.ms, 0) / m.length),
    };
  });
  test.info().annotations.push({ type: "mesure", description: JSON.stringify(lignes) });
  // Seuils (10/12/2026 : 44 / 48 justes mesurés ; avant ce travail : 8 / 48).
  const justes = toutes.filter((x) => x.trouve && x.ecartPct <= 3);
  expect(justes.length, "cartes détectées à 3 % près").toBeGreaterThanOrEqual(40);
  for (const scene of SCENES) expect(justes.filter((x) => x.scene === scene).length, `scène ${scene}`).toBeGreaterThanOrEqual(5);
  const ecarts = justes.map((x) => x.ecartPct).sort((a, b) => a - b);
  expect(ecarts[Math.floor(ecarts.length / 2)]!, "écart médian (% de la diagonale)").toBeLessThanOrEqual(1.5);
  const msMoyen = toutes.reduce((s, x) => s + x.ms, 0) / toutes.length;
  expect(msMoyen, "temps moyen (ms)").toBeLessThanOrEqual(4500);
});
