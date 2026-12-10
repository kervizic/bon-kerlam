/** Mesure de la détection du scanner (essai) sur des cartes fabriquées, dans la page. */
import type { Page } from "@playwright/test";
import { carteEssai, type Scene } from "./cartes-essai";

export const CSP_SITE =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data: https://api.kerlam.fr; font-src 'self'; connect-src 'self' https://api.kerlam.fr wss://api.kerlam.fr https://api-adresse.data.gouv.fr; worker-src 'self' blob:; manifest-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'";

export async function avecCspSite(page: Page) {
  await page.route("**/*", async (route) => {
    if (route.request().resourceType() !== "document") return route.continue();
    for (let essai = 0; ; essai++) {
      try {
        const r = await route.fetch();
        return await route.fulfill({ response: r, headers: { ...r.headers(), "content-security-policy": CSP_SITE } });
      } catch (e) {
        if (essai >= 2) throw e;
      }
    }
  });
}

export interface Mesure {
  scene: Scene;
  graine: number;
  trouve: boolean;
  /** Plus grand écart d'un coin, en % de la diagonale de la carte. */
  ecartPct: number;
  ms: number;
}

export async function mesurer(page: Page, scene: Scene, graine: number): Promise<Mesure> {
  const carte = await carteEssai(page, scene, graine);
  const r = await page.evaluate(async ({ url, coins }) => {
    const img = new Image();
    img.src = url;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const x = c.getContext("2d", { willReadFrequently: true })!;
    x.drawImage(img, 0, 0);
    const data = x.getImageData(0, 0, c.width, c.height);
    const m = (await (window as unknown as { __moteurEssai: () => Promise<{ detecter: (i: ImageData) => Promise<{ coins: { x: number; y: number }[]; trouve: boolean }> }> }).__moteurEssai());
    const t0 = performance.now();
    const d = await m.detecter(data);
    const ms = performance.now() - t0;
    const diag = Math.hypot(coins[0]!.x - coins[2]!.x, coins[0]!.y - coins[2]!.y);
    const ecart = Math.max(...d.coins.map((p, i) => Math.hypot(p.x - coins[i]!.x, p.y - coins[i]!.y)));
    return { trouve: d.trouve, ecartPct: (100 * ecart) / diag, ms };
  }, carte);
  return { scene, graine, ...r };
}
