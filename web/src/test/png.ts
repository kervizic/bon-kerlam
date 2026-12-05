/* Décodeur PNG minimal (tests uniquement, sans dépendance) : 8 bits, RGB / RGBA / gris. */
import { readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
export function decodePng(path: string): { width: number; height: number; data: Uint8ClampedArray } {
  const b = readFileSync(path); let o = 8; let w = 0, h = 0, ct = 0; const idat: Buffer[] = [];
  while (o < b.length) { const len = b.readUInt32BE(o); const t = b.toString("ascii", o + 4, o + 8); const d = b.subarray(o + 8, o + 8 + len);
    if (t === "IHDR") { w = d.readUInt32BE(0); h = d.readUInt32BE(4); ct = d[9]; } if (t === "IDAT") idat.push(d); o += 12 + len; }
  const bpp = ct === 6 ? 4 : ct === 2 ? 3 : ct === 0 ? 1 : 4; const raw = inflateSync(Buffer.concat(idat)); const stride = w * bpp;
  const out = new Uint8ClampedArray(w * h * 4); const prev = new Uint8Array(stride); const cur = new Uint8Array(stride);
  for (let y = 0; y < h; y++) { const f = raw[y * (stride + 1)]; const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) { const a = x >= bpp ? cur[x - bpp] : 0, up = prev[x], c = x >= bpp ? prev[x - bpp] : 0; let v = line[x];
      if (f === 1) v += a; else if (f === 2) v += up; else if (f === 3) v += (a + up) >> 1; else if (f === 4) { const p = a + up - c, pa = Math.abs(p - a), pb = Math.abs(p - up), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? up : c; }
      cur[x] = v & 255; }
    for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; if (bpp === 1) { out[i] = out[i + 1] = out[i + 2] = cur[x]; out[i + 3] = 255; } else { out[i] = cur[x * bpp]; out[i + 1] = cur[x * bpp + 1]; out[i + 2] = cur[x * bpp + 2]; out[i + 3] = bpp === 4 ? cur[x * bpp + 3] : 255; } }
    prev.set(cur); }
  return { width: w, height: h, data: out };
}
