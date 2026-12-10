/**
 * Format imposé par le type de document (Manu 10/12/2026 : « j'ai l'impression que ca a applati mes
 * docs ! », « permis et carte ne garde que le format carte », « cqc carte aipr a4 et autre A4 »,
 * CACES « soit a4 … soit la bande de 21 de large par 10 de haut ») : une photo prise EN BIAIS sort
 * exactement aux proportions du format, y compris après « Pivoter ». Images fabriquées, aucune vraie.
 */
import { expect, test, type Page } from "@playwright/test";

/** Rectangle l×h (mm) photographié incliné de `bascule` degrés, sur un fond sombre, 1500×2000. */
async function photoEnBiais(page: Page, l: number, h: number, bascule: number) {
  const url = await page.evaluate(
    ([l, h, b]) => {
      const W = 1500, H = 2000, f = 1600, t = (b * Math.PI) / 180;
      const k = (W * 0.62) / Math.max(l, h);
      const pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => {
        const X = (sx! * l * k) / 2, Y0 = (sy! * h * k) / 2;
        const Z = 1.25 * f + Y0 * Math.sin(t);
        return { x: W / 2 + (f * X) / Z, y: H / 2 + (f * Y0 * Math.cos(t)) / Z };
      });
      const c = document.createElement("canvas");
      c.width = W;
      c.height = H;
      const x = c.getContext("2d")!;
      x.fillStyle = "#2a2622";
      x.fillRect(0, 0, W, H);
      x.fillStyle = "#f4f1ea";
      x.beginPath();
      pts.forEach((p, i) => (i ? x.lineTo(p.x, p.y) : x.moveTo(p.x, p.y)));
      x.closePath();
      x.fill();
      x.strokeStyle = "#b9c0cc";
      x.lineWidth = 3;
      const at = (u: number, v: number) => {
        const [a, bb, cc, d] = pts as [typeof pts[0], typeof pts[0], typeof pts[0], typeof pts[0]];
        return { x: (1 - v) * ((1 - u) * a.x + u * bb.x) + v * ((1 - u) * d.x + u * cc.x), y: (1 - v) * ((1 - u) * a.y + u * bb.y) + v * ((1 - u) * d.y + u * cc.y) };
      };
      for (let v = 0.2; v < 0.85; v += 0.12) {
        const p = at(0.12, v), q = at(0.7, v);
        x.beginPath();
        x.moveTo(p.x, p.y);
        x.lineTo(q.x, q.y);
        x.stroke();
      }
      return c.toDataURL("image/jpeg", 0.92);
    },
    [l, h, bascule] as const,
  );
  return { name: "photo.jpg", mimeType: "image/jpeg", buffer: Buffer.from(url.split(",")[1]!, "base64") };
}

/** Nouveau document du type donné, recto photographié en biais, cadré ; rend le rapport largeur/hauteur. */
async function sortie(page: Page, type: RegExp, l: number, h: number, bascule: number, pivots = 0) {
  await page.goto("?demo=1#/mes-documents");
  await page.getByRole("button", { name: "Ajouter un document" }).click();
  await page.getByRole("button", { name: type }).click();
  const photo = await photoEnBiais(page, l, h, bascule);
  await page.getByRole("button", { name: "Ajouter le recto" }).click();
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("dialog", { name: "Photographier le document" }).getByRole("button", { name: "Photothèque", exact: true }).click();
  await (await chooser).setFiles(photo);
  const cadrage = page.getByRole("dialog", { name: "Cadrer le document", exact: true });
  await expect(cadrage.getByTestId("cadrage-scene")).not.toHaveAttribute("data-detection", "en-cours", { timeout: 15_000 });
  for (let i = 0; i < pivots; i++) await cadrage.getByRole("button", { name: "Pivoter", exact: true }).click();
  await cadrage.getByRole("button", { name: "Valider", exact: true }).click();
  await expect(cadrage).toBeHidden();
  // Vignette du recto (mêmes proportions que l'image enregistrée).
  const vignette = page.getByRole("button", { name: "Voir le recto" }).locator("img");
  let r = 0;
  await expect
    .poll(async () => {
      r = await vignette.evaluate((e: HTMLImageElement) => (e.naturalWidth ? e.naturalWidth / e.naturalHeight : 0)).catch(() => 0);
      return r;
    }, { timeout: 15_000 })
    .toBeGreaterThan(0);
  return r;
}

const CARTE = 85.6 / 54, A4 = 297 / 210, BANDE = 210 / 99;
/** Écart relatif (la vignette de 360 px arrondit à moins de 0,5 %). */
const ecart = (r: number, attendu: number) => Math.abs(r / attendu - 1);

test.describe("format imposé par le type (photo en biais)", () => {
  test("permis : format carte, même incliné de 40°", async ({ page }) => {
    expect(ecart(await sortie(page, /^Permis de conduire/, 85.6, 54, 40), CARTE)).toBeLessThan(0.01);
  });
  test("carte CQC : format carte ; après « Pivoter », la carte sort debout", async ({ page }) => {
    expect(ecart(await sortie(page, /^Carte CQC/, 85.6, 54, 30), CARTE)).toBeLessThan(0.01);
    expect(ecart(await sortie(page, /^Carte CQC/, 85.6, 54, 30, 1), 1 / CARTE)).toBeLessThan(0.01);
  });
  test("AIPR : A4 portrait, incliné de 35°", async ({ page }) => {
    expect(ecart(await sortie(page, /^AIPR/, 210, 297, 35), 1 / A4)).toBeLessThan(0.01);
  });
  test("CACES : A4 paysage et bande d'un tiers d'A4 départagés", async ({ page }) => {
    expect(ecart(await sortie(page, /^CACES/, 297, 210, 30), A4)).toBeLessThan(0.01);
    expect(ecart(await sortie(page, /^CACES/, 210, 99, 30), BANDE)).toBeLessThan(0.01);
  });
});
