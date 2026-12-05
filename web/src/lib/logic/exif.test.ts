// @vitest-environment node
import { describe, expect, it } from "vitest";
import { parseExifDate, readExif } from "./exif";
import { photoMeta, watermarkLines } from "./photo-watermark";

/** JPEG minimal avec APP1 Exif (TIFF petit-boutiste) : DateTimeOriginal et GPS optionnels. */
function jpegWithExif({ date, lat, lng, latRef = "N", lngRef = "E", bigEndian = false }: { date?: string; lat?: [number, number, number]; lng?: [number, number, number]; latRef?: string; lngRef?: string; bigEndian?: boolean }): Uint8Array {
  const le = !bigEndian;
  const buf = new ArrayBuffer(512);
  const v = new DataView(buf);
  const u8 = new Uint8Array(buf);
  const t = 0; // décalage TIFF dans ce tampon
  v.setUint16(t, le ? 0x4949 : 0x4d4d);
  v.setUint16(t + 2, 42, le);
  v.setUint32(t + 4, 8, le);
  // IFD0 à 8 : 2 entrées (ExifIFD, GPS)
  const ifd0 = 8;
  v.setUint16(ifd0, 2, le);
  const entry = (at: number, tag: number, type: number, count: number, value: number) => {
    v.setUint16(at, tag, le);
    v.setUint16(at + 2, type, le);
    v.setUint32(at + 4, count, le);
    v.setUint32(at + 8, value, le);
  };
  const exifIfd = 100;
  const gpsIfd = 200;
  entry(ifd0 + 2, 0x8769, 4, 1, exifIfd);
  entry(ifd0 + 14, 0x8825, 4, 1, gpsIfd);
  v.setUint32(ifd0 + 26, 0, le);
  // Exif IFD : DateTimeOriginal (ASCII 20) à 150
  v.setUint16(exifIfd, date ? 1 : 0, le);
  if (date) {
    entry(exifIfd + 2, 0x9003, 2, 20, 150);
    for (let i = 0; i < date.length; i++) u8[150 + i] = date.charCodeAt(i);
  }
  // GPS IFD : 4 entrées, rationnels à 300 et 330
  const n = lat && lng ? 4 : 0;
  v.setUint16(gpsIfd, n, le);
  if (lat && lng) {
    const ascii = (at: number, tag: number, ch: string) => {
      v.setUint16(at, tag, le);
      v.setUint16(at + 2, 2, le);
      v.setUint32(at + 4, 2, le);
      u8[at + 8] = ch.charCodeAt(0);
      u8[at + 9] = 0;
    };
    ascii(gpsIfd + 2, 1, latRef);
    entry(gpsIfd + 14, 2, 5, 3, 300);
    ascii(gpsIfd + 26, 3, lngRef);
    entry(gpsIfd + 38, 4, 5, 3, 330);
    const rat = (at: number, vals: [number, number, number]) =>
      vals.forEach((x, i) => {
        v.setUint32(at + i * 8, Math.round(x * 1000), le);
        v.setUint32(at + i * 8 + 4, 1000, le);
      });
    rat(300, lat);
    rat(330, lng);
  }
  const tiff = u8.subarray(0, 400);
  const app1Len = 2 + 6 + tiff.length;
  const out = new Uint8Array(4 + app1Len + 4);
  out.set([0xff, 0xd8, 0xff, 0xe1, app1Len >> 8, app1Len & 255]);
  out.set([0x45, 0x78, 0x69, 0x66, 0, 0], 6);
  out.set(tiff, 12);
  out.set([0xff, 0xd9], 12 + tiff.length);
  return out;
}

describe("lecteur EXIF maison", () => {
  it("DateTimeOriginal et GPS (N/E), petit-boutiste", () => {
    const r = readExif(jpegWithExif({ date: "2026:12:05 14:07:09", lat: [48, 49, 24.24], lng: [2, 23, 26.88] }));
    expect(r.takenAt?.getHours()).toBe(14);
    expect(r.takenAt?.getDate()).toBe(5);
    expect(r.gps?.lat).toBeCloseTo(48.8234, 4);
    expect(r.gps?.lng).toBeCloseTo(2.3908, 4);
  });
  it("gros-boutiste et hémisphères S / W", () => {
    const r = readExif(jpegWithExif({ lat: [33, 52, 0], lng: [151, 12, 0], latRef: "S", lngRef: "W", bigEndian: true }));
    expect(r.gps?.lat).toBeCloseTo(-33.8667, 3);
    expect(r.gps?.lng).toBeCloseTo(-151.2, 3);
    expect(r.takenAt).toBeUndefined();
  });
  it("tolérant : PNG, JPEG sans EXIF, octets tronqués ou vides", () => {
    expect(readExif(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]))).toEqual({});
    expect(readExif(new Uint8Array([0xff, 0xd8, 0xff, 0xdb, 0, 4, 0, 0, 0xff, 0xd9]))).toEqual({});
    expect(readExif(jpegWithExif({ date: "2026:12:05 14:07:09" }).subarray(0, 30))).toEqual({});
    expect(readExif(new Uint8Array(0))).toEqual({});
    expect(parseExifDate("0000:00:00 00:00:00")).toBeUndefined();
  });
});

describe("filigrane selon l'origine (règle Manu 05/12/2026)", () => {
  const now = new Date(2026, 11, 5, 14, 5);
  const exifDate = new Date(2026, 11, 4, 9, 30);
  const browserGps = { lat: 48.8234, lng: 2.3908, accuracy: 12 };
  const lines = (m: ReturnType<typeof photoMeta>) => watermarkLines({ type: "avant", numero: "KER-03042", ...m });

  it("prise, EXIF absent : heure et position du navigateur", () => {
    expect(lines(photoMeta("camera", {}, { now, gps: browserGps }))).toEqual(["Avant · KER-03042", "05/12/2026 14:05 · 48.82340, 2.39080 (±12 m)"]);
  });
  it("prise, EXIF présent : date et position de la photo (prioritaires)", () => {
    expect(lines(photoMeta("camera", { takenAt: exifDate, gps: { lat: 45, lng: 5 } }, { now, gps: browserGps }))).toEqual(["Avant · KER-03042", "04/12/2026 09:30 · 45.00000, 5.00000"]);
  });
  it("prise sans GPS (refus, délai, indisponible) : rien pour le GPS", () => {
    expect(lines(photoMeta("camera", {}, { now, gps: null }))).toEqual(["Avant · KER-03042", "05/12/2026 14:05"]);
  });
  it("import sans EXIF : aucune donnée du navigateur, ligne 2 absente", () => {
    expect(lines(photoMeta("import", {}, { now, gps: browserGps }))).toEqual(["Avant · KER-03042"]);
  });
  it("import avec EXIF : seulement ce que contient la photo", () => {
    expect(lines(photoMeta("import", { takenAt: exifDate }, { now, gps: browserGps }))).toEqual(["Avant · KER-03042", "04/12/2026 09:30"]);
  });
});
