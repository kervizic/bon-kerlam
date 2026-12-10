/**
 * Cartes plastifiées FABRIQUÉES (aucune donnée réelle) pour mesurer la détection du scanner :
 * format carte bancaire 85,6 × 54 mm (rapport 1,586), coins arrondis, reflet de plastification,
 * fond proche de la carte ou encombré, prise en biais, carte tenue à la main, faible lumière.
 * Rendu dans le navigateur (canvas) ; renvoie l'image et les 4 coins réels (sommets du
 * rectangle de la carte, haut gauche, haut droit, bas droit, bas gauche).
 */
import type { Page } from "@playwright/test";

export type Scene = "bureau-clair" | "fond-proche" | "tableau-de-bord" | "en-biais" | "tenue-main" | "faible-lumiere";
export const SCENES: Scene[] = ["bureau-clair", "fond-proche", "tableau-de-bord", "en-biais", "tenue-main", "faible-lumiere"];

export interface CarteEssai {
  url: string;
  largeur: number;
  hauteur: number;
  coins: { x: number; y: number }[];
}

/** Script exécuté dans la page : fabrique une scène, renvoie dataURL + coins. */
export async function carteEssai(page: Page, scene: Scene, graine: number): Promise<CarteEssai> {
  return page.evaluate(
    ({ scene, graine }) => {
      let g = graine * 9301 + 49297;
      const r = () => ((g = (g * 16807) % 2147483647) / 2147483647);
      const W = 1600, H = 1200;
      // --- carte à plat (texture) ---
      const CW = 1000, CH = Math.round(1000 / 1.586), RAY = 38;
      const carte = document.createElement("canvas");
      carte.width = CW;
      carte.height = CH;
      const c = carte.getContext("2d")!;
      const teinte = Math.floor(r() * 360);
      const proche = scene === "fond-proche";
      const grad = c.createLinearGradient(0, 0, CW, CH);
      grad.addColorStop(0, `hsl(${teinte} 35% ${proche ? 70 : 60}%)`);
      grad.addColorStop(1, `hsl(${(teinte + 40) % 360} 30% ${proche ? 78 : 72}%)`);
      c.fillStyle = grad;
      c.beginPath();
      c.roundRect(0, 0, CW, CH, RAY);
      c.fill();
      c.save();
      c.clip();
      for (let i = 0; i < 6; i++) {
        c.strokeStyle = `hsla(${teinte} 30% 90% / .5)`;
        c.lineWidth = 6;
        c.beginPath();
        c.arc(CW * 0.9, CH * 1.2, 300 + i * 60, 0, Math.PI * 2);
        c.stroke();
      }
      c.fillStyle = "#c9b27a";
      c.fillRect(110, 220, 140, 110); // puce
      c.fillStyle = "rgba(30,30,40,.8)";
      for (let i = 0; i < 4; i++) c.fillRect(110, 400 + i * 45, 300 + r() * 400, 22); // lignes de texte factices
      c.fillStyle = "rgba(255,255,255,.85)";
      c.fillRect(620, 60, 300, 90); // logo factice
      // Reflet de plastification : ellipse claire et bande brillante.
      const rf = c.createRadialGradient(CW * (0.3 + r() * 0.4), CH * (0.3 + r() * 0.3), 10, CW * 0.5, CH * 0.4, CW * 0.45);
      rf.addColorStop(0, "rgba(255,255,255,.75)");
      rf.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = rf;
      c.fillRect(0, 0, CW, CH);
      c.restore();
      // --- fond ---
      const fond = document.createElement("canvas");
      fond.width = W;
      fond.height = H;
      const f = fond.getContext("2d")!;
      if (scene === "fond-proche") {
        f.fillStyle = `hsl(${teinte} 25% 66%)`;
        f.fillRect(0, 0, W, H);
      } else if (scene === "tableau-de-bord" || scene === "faible-lumiere") {
        f.fillStyle = "#2b2824";
        f.fillRect(0, 0, W, H);
        for (let i = 0; i < 25; i++) {
          f.fillStyle = `rgba(${80 + r() * 80},${80 + r() * 80},${80 + r() * 80},.5)`;
          f.beginPath();
          f.ellipse(r() * W, r() * H, 20 + r() * 200, 10 + r() * 80, r() * 3, 0, Math.PI * 2);
          f.fill();
        }
      } else {
        f.fillStyle = "#d8d2c6"; // bureau clair encombré
        f.fillRect(0, 0, W, H);
        for (let i = 0; i < 30; i++) {
          f.fillStyle = `hsl(${r() * 360} 20% ${50 + r() * 40}%)`;
          f.fillRect(r() * W, r() * H, 40 + r() * 260, 20 + r() * 160);
        }
        f.strokeStyle = "rgba(60,60,60,.6)";
        for (let i = 0; i < 40; i++) {
          f.lineWidth = 1 + r() * 4;
          f.beginPath();
          f.moveTo(r() * W, r() * H);
          f.lineTo(r() * W, r() * H);
          f.stroke();
        }
      }
      // --- position de la carte : rectangle mis en perspective ---
      const echelle = 0.55 + r() * 0.15;
      const larg = W * echelle, haut = larg / 1.586;
      const cx = W / 2 + (r() - 0.5) * 200, cy = H / 2 + (r() - 0.5) * 140;
      const ang = ((r() - 0.5) * (scene === "en-biais" ? 50 : 24) * Math.PI) / 180;
      const biais = scene === "en-biais" ? 0.18 + r() * 0.1 : 0.04 * r();
      const base = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => {
        // trapèze (prise en biais) : le bord haut rétrécit
        const k = sy! < 0 ? 1 - biais : 1;
        const x = (sx! * larg * k) / 2, y = (sy! * haut) / 2;
        return { x: cx + x * Math.cos(ang) - y * Math.sin(ang), y: cy + x * Math.sin(ang) + y * Math.cos(ang) };
      });
      // homographie carré unité -> quadrilatère (pour plaquer la texture)
      const [p0, p1, p2, p3] = base as [{ x: number; y: number }, { x: number; y: number }, { x: number; y: number }, { x: number; y: number }];
      const dx1 = p1.x - p2.x, dx2 = p3.x - p2.x, dx3 = p0.x - p1.x + p2.x - p3.x;
      const dy1 = p1.y - p2.y, dy2 = p3.y - p2.y, dy3 = p0.y - p1.y + p2.y - p3.y;
      const det = dx1 * dy2 - dx2 * dy1;
      const g13 = (dx3 * dy2 - dx2 * dy3) / det, g23 = (dx1 * dy3 - dx3 * dy1) / det;
      const a = p1.x - p0.x + g13 * p1.x, b = p3.x - p0.x + g23 * p3.x, cc = p0.x;
      const d = p1.y - p0.y + g13 * p1.y, e = p3.y - p0.y + g23 * p3.y, ff = p0.y;
      // inverse (image -> unité)
      const M = [a, b, cc, d, e, ff, g13, g23, 1];
      const A = M[4]! * M[8]! - M[5]! * M[7]!, B = M[2]! * M[7]! - M[1]! * M[8]!, C = M[1]! * M[5]! - M[2]! * M[4]!;
      const D = M[5]! * M[6]! - M[3]! * M[8]!, E = M[0]! * M[8]! - M[2]! * M[6]!, F = M[2]! * M[3]! - M[0]! * M[5]!;
      const G = M[3]! * M[7]! - M[4]! * M[6]!, Hh = M[1]! * M[6]! - M[0]! * M[7]!, I = M[0]! * M[4]! - M[1]! * M[3]!;
      const fd = f.getImageData(0, 0, W, H);
      const cd = c.getImageData(0, 0, CW, CH).data;
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
          const w = G * x + Hh * y + I;
          const u = (A * x + B * y + C) / w, v = (D * x + E * y + F) / w;
          if (u < 0 || u >= 1 || v < 0 || v >= 1) continue;
          const sx = Math.floor(u * CW), sy = Math.floor(v * CH), si = (sy * CW + sx) * 4;
          const al = cd[si + 3]! / 255;
          if (!al) continue;
          const di = (y * W + x) * 4;
          for (let k = 0; k < 3; k++) fd.data[di + k] = fd.data[di + k]! * (1 - al) + cd[si + k]! * al;
        }
      f.putImageData(fd, 0, 0);
      // ombre portée légère sous la carte : déjà implicite ; main qui tient la carte
      if (scene === "tenue-main") {
        f.fillStyle = "#c98f6f";
        const m = base[3]!, n = base[2]!;
        f.beginPath();
        f.ellipse((m.x * 0.7 + n.x * 0.3), (m.y * 0.7 + n.y * 0.3) + 40, 160, 110, ang, 0, Math.PI * 2);
        f.fill();
        f.beginPath();
        f.ellipse((m.x * 0.6 + n.x * 0.4) + 40, (m.y * 0.6 + n.y * 0.4) - 10, 45, 120, ang + 0.4, 0, Math.PI * 2);
        f.fill(); // pouce sur la carte
      }
      // faible lumière : assombrir + bruit + léger flou
      let sortie: HTMLCanvasElement = fond;
      if (scene === "faible-lumiere") {
        const s = document.createElement("canvas");
        s.width = W;
        s.height = H;
        const sc = s.getContext("2d")!;
        sc.filter = "blur(2px) brightness(0.45)";
        sc.drawImage(fond, 0, 0);
        const id = sc.getImageData(0, 0, W, H);
        for (let i = 0; i < id.data.length; i += 4) {
          const n = (r() - 0.5) * 30;
          id.data[i] += n;
          id.data[i + 1] += n;
          id.data[i + 2] += n;
        }
        sc.putImageData(id, 0, 0);
        sortie = s;
      }
      return { url: sortie.toDataURL("image/jpeg", 0.9), largeur: W, hauteur: H, coins: base };
    },
    { scene, graine },
  );
}
