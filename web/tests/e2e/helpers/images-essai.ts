/**
 * Images d'essai du scanner (fabriquées dans le navigateur, aucune vraie photo) : carte de travers
 * sur fond de tableau de bord, feuille A4 en perspective, faible contraste, image sans document.
 * Renvoie le JPEG et les coins réels du document (haut gauche, haut droit, bas droit, bas gauche).
 */
import type { Page } from "@playwright/test";

export type Sorte = "carte" | "a4" | "faible" | "rien";
export interface ImageEssai {
  buffer: Buffer;
  largeur: number;
  hauteur: number;
  coins: { x: number; y: number }[] | null;
}

export async function imageEssai(page: Page, sorte: Sorte): Promise<ImageEssai> {
  const r = await page.evaluate((sorte) => {
    const graine = { v: 7 };
    const alea = () => ((graine.v = (graine.v * 16807) % 2147483647) / 2147483647);
    const [w, h] = sorte === "carte" ? [1600, 1200] : sorte === "a4" ? [1200, 1600] : sorte === "faible" ? [1400, 1400] : [1000, 1000];
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const x = c.getContext("2d")!;
    let coins: { x: number; y: number }[] | null = null;
    const quad = (pts: { x: number; y: number }[], fond: string, lignes: string) => {
      x.fillStyle = fond;
      x.beginPath();
      pts.forEach((p, i) => (i ? x.lineTo(p.x, p.y) : x.moveTo(p.x, p.y)));
      x.closePath();
      x.fill();
      // Lignes de texte à l'intérieur (interpolation bilinéaire du quadrilatère).
      const at = (u: number, v: number) => {
        const a = pts[0]!, b = pts[1]!, cc = pts[2]!, d = pts[3]!;
        return { x: (1 - v) * ((1 - u) * a.x + u * b.x) + v * ((1 - u) * d.x + u * cc.x), y: (1 - v) * ((1 - u) * a.y + u * b.y) + v * ((1 - u) * d.y + u * cc.y) };
      };
      x.strokeStyle = lignes;
      x.lineWidth = 6;
      for (let v = 0.15; v < 0.9; v += 0.09) {
        const p = at(0.1, v), q = at(0.1 + 0.5 + alea() * 0.3, v);
        x.beginPath();
        x.moveTo(p.x, p.y);
        x.lineTo(q.x, q.y);
        x.stroke();
      }
    };
    if (sorte === "carte") {
      // Tableau de bord : fond sombre, grain, reflets.
      const g = x.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, "#26231f");
      g.addColorStop(1, "#3a352e");
      x.fillStyle = g;
      x.fillRect(0, 0, w, h);
      for (let i = 0; i < 4000; i++) {
        x.fillStyle = `rgba(255,255,255,${alea() * 0.05})`;
        x.fillRect(alea() * w, alea() * h, 2, 2);
      }
      const cx = 800, cy = 620, a = (-12 * Math.PI) / 180, cw = 860, ch = 542;
      coins = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => {
        const dx = (sx! * cw) / 2, dy = (sy! * ch) / 2;
        return { x: cx + dx * Math.cos(a) - dy * Math.sin(a), y: cy + dx * Math.sin(a) + dy * Math.cos(a) };
      });
      quad(coins, "#f1eee6", "#5b6b8a");
    } else if (sorte === "a4") {
      x.fillStyle = "#8a6a4a";
      x.fillRect(0, 0, w, h);
      for (let i = 0; i < 300; i++) {
        x.strokeStyle = `rgba(60,40,20,${alea() * 0.25})`;
        x.beginPath();
        const y0 = alea() * h;
        x.moveTo(0, y0);
        x.lineTo(w, y0 + alea() * 40 - 20);
        x.stroke();
      }
      coins = [{ x: 230, y: 190 }, { x: 990, y: 240 }, { x: 1060, y: 1420 }, { x: 160, y: 1380 }];
      quad(coins, "#fbfbf8", "#333333");
    } else if (sorte === "faible") {
      x.fillStyle = "#b9b9b9";
      x.fillRect(0, 0, w, h);
      coins = [{ x: 300, y: 260 }, { x: 1120, y: 300 }, { x: 1090, y: 1180 }, { x: 270, y: 1150 }];
      quad(coins, "#d2d2d2", "#a9a9a9");
    } else {
      const id = x.createImageData(w, h);
      for (let i = 0; i < id.data.length; i += 4) {
        const v = alea() * 255;
        id.data[i] = id.data[i + 1] = id.data[i + 2] = v;
        id.data[i + 3] = 255;
      }
      x.putImageData(id, 0, 0);
    }
    return { url: c.toDataURL("image/jpeg", 0.92), w, h, coins };
  }, sorte);
  return { buffer: Buffer.from(r.url.split(",")[1]!, "base64"), largeur: r.w, hauteur: r.h, coins: r.coins };
}
