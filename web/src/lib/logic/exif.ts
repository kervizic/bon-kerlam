/* exif.ts — petit lecteur EXIF maison (sans dépendance), PUR et testé.
 * Lit dans un JPEG (segment APP1 « Exif ») la date de prise (DateTimeOriginal,
 * sinon DateTime) et la position GPS (GPSLatitude/Longitude + refs N/S/E/W).
 * Tolérant : fichier sans EXIF, PNG, HEIC déjà converti par le navigateur,
 * données tronquées -> {} (jamais d'exception). */

export interface ExifInfo {
  takenAt?: Date;
  gps?: { lat: number; lng: number };
}

const TAG_EXIF_IFD = 0x8769;
const TAG_GPS_IFD = 0x8825;
const TAG_DATETIME = 0x0132;
const TAG_DATETIME_ORIGINAL = 0x9003;

/** « AAAA:MM:JJ HH:MM:SS » (heure locale de l'appareil photo) -> Date, sinon undefined. */
export function parseExifDate(s: string | undefined): Date | undefined {
  const m = s && /^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})/.exec(s.trim());
  if (!m) return undefined;
  const [y, mo, d, h, mi, se] = m.slice(1).map(Number) as [number, number, number, number, number, number];
  if (!y || !mo || !d) return undefined;
  const date = new Date(y, mo - 1, d, h, mi, se);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

export function readExif(input: ArrayBuffer | Uint8Array): ExifInfo {
  try {
    const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
    if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return {}; // pas un JPEG
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let off = 2;
    while (off + 4 <= bytes.length) {
      if (bytes[off] !== 0xff) return {};
      const marker = bytes[off + 1]!;
      if (marker === 0xda || marker === 0xd9) return {}; // début des données image : pas d'EXIF
      const len = view.getUint16(off + 2);
      if (marker === 0xe1 && len >= 8 && String.fromCharCode(...bytes.subarray(off + 4, off + 8)) === "Exif") {
        return readTiff(view, off + 10, Math.min(bytes.length, off + 2 + len));
      }
      off += 2 + len;
    }
    return {};
  } catch {
    return {};
  }
}

function readTiff(view: DataView, tiff: number, end: number): ExifInfo {
  const order = view.getUint16(tiff);
  const le = order === 0x4949;
  if (!le && order !== 0x4d4d) return {};
  const u16 = (o: number) => view.getUint16(o, le);
  const u32 = (o: number) => view.getUint32(o, le);
  const inRange = (o: number, n = 1) => o >= tiff && o + n <= end;

  interface Entry {
    type: number;
    count: number;
    valueOff: number;
  }
  const readIfd = (ifd: number): Map<number, Entry> => {
    const map = new Map<number, Entry>();
    if (!inRange(ifd, 2)) return map;
    const n = u16(ifd);
    for (let i = 0; i < n; i++) {
      const e = ifd + 2 + i * 12;
      if (!inRange(e, 12)) break;
      const type = u16(e + 2);
      const count = u32(e + 4);
      const size = ({ 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 } as Record<number, number>)[type] ?? 1;
      const valueOff = size * count > 4 ? tiff + u32(e + 8) : e + 8;
      map.set(u16(e), { type, count, valueOff });
    }
    return map;
  };
  const ascii = (e: Entry | undefined) => {
    if (!e || e.type !== 2 || !inRange(e.valueOff, e.count)) return undefined;
    let s = "";
    for (let i = 0; i < e.count; i++) {
      const c = view.getUint8(e.valueOff + i);
      if (!c) break;
      s += String.fromCharCode(c);
    }
    return s;
  };
  const rationals = (e: Entry | undefined): number[] | undefined => {
    if (!e || e.type !== 5 || !inRange(e.valueOff, e.count * 8)) return undefined;
    const out: number[] = [];
    for (let i = 0; i < e.count; i++) {
      const den = u32(e.valueOff + i * 8 + 4);
      out.push(den ? u32(e.valueOff + i * 8) / den : NaN);
    }
    return out;
  };

  const info: ExifInfo = {};
  const ifd0 = readIfd(tiff + u32(tiff + 4));
  const exifPtr = ifd0.get(TAG_EXIF_IFD);
  const exif = exifPtr ? readIfd(tiff + u32(exifPtr.valueOff)) : new Map<number, Entry>();
  const date = parseExifDate(ascii(exif.get(TAG_DATETIME_ORIGINAL))) ?? parseExifDate(ascii(ifd0.get(TAG_DATETIME)));
  if (date) info.takenAt = date;

  const gpsPtr = ifd0.get(TAG_GPS_IFD);
  if (gpsPtr) {
    const gps = readIfd(tiff + u32(gpsPtr.valueOff));
    const dms = (v: number[] | undefined) => (v && v.length >= 3 && v.every(Number.isFinite) ? v[0]! + v[1]! / 60 + v[2]! / 3600 : NaN);
    const latRef = ascii(gps.get(1));
    const lngRef = ascii(gps.get(3));
    let lat = dms(rationals(gps.get(2)));
    let lng = dms(rationals(gps.get(4)));
    if (latRef === "S") lat = -lat;
    if (lngRef === "W") lng = -lng;
    if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0)) info.gps = { lat, lng };
  }
  return info;
}
