// @vitest-environment node
/* photo-watermark.test.ts — partie pure du filigrane des photos de ligne (beta.35). */
import { describe, expect, it } from "vitest";
import { formatStamp, formatGps, watermarkLines, fitSize, typeLabel, MAX_SIDE } from "./photo-watermark";

describe("photo-watermark", () => {
  it("formatStamp : JJ/MM/AAAA HH:MM en heure locale", () => {
    expect(formatStamp(new Date(2026, 10, 27, 9, 5))).toBe("27/11/2026 09:05");
    expect(formatStamp(new Date(2026, 0, 3, 23, 59))).toBe("03/01/2026 23:59");
  });

  it("formatGps : coordonnées + précision, ou « GPS indisponible »", () => {
    expect(formatGps({ lat: 48.856613, lng: 2.352222, accuracy: 12.4 })).toBe("48.85661, 2.35222 (±12 m)");
    expect(formatGps({ lat: 48.8, lng: 2.3 })).toBe("48.80000, 2.30000");
    expect(formatGps(null)).toBe("GPS indisponible");
    expect(formatGps({ lat: NaN, lng: 2 })).toBe("GPS indisponible");
  });

  it("watermarkLines : type + numéro, puis date · GPS", () => {
    const d = new Date(2026, 10, 27, 14, 5);
    expect(watermarkLines({ type: "avant", numero: "KER-03003", takenAt: d, gps: { lat: 1, lng: 2, accuracy: 5 } })).toStrictEqual(["Avant · KER-03003", "27/11/2026 14:05 · 1.00000, 2.00000 (±5 m)"]);
    // Brouillon sans numéro, GPS refusé.
    expect(watermarkLines({ type: "apres", numero: null, takenAt: d, gps: null })).toStrictEqual(["Après", "27/11/2026 14:05 · GPS indisponible"]);
    expect(typeLabel("apres")).toBe("Après");
    expect(typeLabel("avant")).toBe("Avant");
  });

  it("fitSize : ~1600 px côté long, ratio conservé, jamais d'agrandissement", () => {
    expect(MAX_SIDE).toBe(1600);
    expect(fitSize(4032, 3024)).toStrictEqual({ width: 1600, height: 1200 });
    expect(fitSize(3024, 4032)).toStrictEqual({ width: 1200, height: 1600 });
    expect(fitSize(800, 600)).toStrictEqual({ width: 800, height: 600 });
    expect(fitSize(4000, 3000, 320)).toStrictEqual({ width: 320, height: 240 });
    expect(fitSize(0, 10)).toStrictEqual({ width: 0, height: 0 });
  });

  it("stripJpegApp1 : retire EXIF/XMP (APP1), garde le reste", async () => {
    const { stripJpegApp1 } = await import("./photo-watermark");
    const seg = (m: number, payload: number[]) => [0xff, m, 0, payload.length + 2, ...payload];
    const exif = [...Buffer.from("Exif\0\0GPS-SECRET")];
    const jpeg = Uint8Array.from([
      0xff, 0xd8, ...seg(0xe0, [1, 2, 3]), ...seg(0xe1, exif), ...seg(0xdb, [9, 9]),
      0xff, 0xda, 0, 4, 7, 7, 0x11, 0x22, 0xff, 0xd9,
    ]);
    const out = stripJpegApp1(jpeg);
    expect(Buffer.from(out).includes(Buffer.from("GPS-SECRET"))).toBe(false);
    expect(Array.from(out)).toStrictEqual([
      0xff, 0xd8, ...seg(0xe0, [1, 2, 3]), ...seg(0xdb, [9, 9]),
      0xff, 0xda, 0, 4, 7, 7, 0x11, 0x22, 0xff, 0xd9,
    ]);
    // Non-JPEG : inchangé.
    expect(Array.from(stripJpegApp1(Uint8Array.from([1, 2, 3])))).toStrictEqual([1, 2, 3]);
  });
});
