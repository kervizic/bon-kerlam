/**
 * Générateur de QR code local (Manu 09/12/2026 : aucun service externe, aucune
 * dépendance ajoutée). Mode octet (UTF-8), correction d'erreur M (≈ 15 %),
 * versions 1 à 40 choisies au plus petit, masque choisi par les pénalités de la
 * norme ISO/IEC 18004. Algorithme de référence : « QR Code generator » de Project
 * Nayuki (domaine public dans son principe), réécrit et réduit au nécessaire.
 */

// Correction M : codes de correction par bloc et nombre de blocs, par version (index 0 inutilisé).
const ECC_PAR_BLOC = [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28];
const NB_BLOCS = [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49];
const BITS_FORMAT_M = 0; // L=1, M=0, Q=3, H=2

export interface QrCode {
  version: number;
  taille: number;
  masque: number;
  /** modules[y][x] : vrai = module foncé. */
  modules: boolean[][];
}

function modulesBruts(v: number): number {
  let r = (16 * v + 128) * v + 64;
  if (v >= 2) {
    const n = Math.floor(v / 7) + 2;
    r -= (25 * n - 10) * n - 55;
    if (v >= 7) r -= 36;
  }
  return r;
}

const motsDonnees = (v: number) => Math.floor(modulesBruts(v) / 8) - ECC_PAR_BLOC[v]! * NB_BLOCS[v]!;

function mulGf(x: number, y: number): number {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z & 0xff;
}

function diviseurRs(degre: number): number[] {
  const r = new Array<number>(degre).fill(0);
  r[degre - 1] = 1;
  let racine = 1;
  for (let i = 0; i < degre; i++) {
    for (let j = 0; j < r.length; j++) {
      r[j] = mulGf(r[j]!, racine);
      if (j + 1 < r.length) r[j]! ^= r[j + 1]!;
    }
    racine = mulGf(racine, 0x02);
  }
  return r;
}

function resteRs(donnees: number[], diviseur: number[]): number[] {
  const r = new Array<number>(diviseur.length).fill(0);
  for (const b of donnees) {
    const f = b ^ r.shift()!;
    r.push(0);
    diviseur.forEach((c, i) => (r[i]! ^= mulGf(c, f)));
  }
  return r;
}

function positionsAlignement(v: number): number[] {
  if (v === 1) return [];
  const n = Math.floor(v / 7) + 2;
  const pas = v === 32 ? 26 : Math.ceil((v * 4 + 4) / (n * 2 - 2)) * 2;
  const r = [6];
  for (let pos = v * 4 + 17 - 7; r.length < n; pos -= pas) r.splice(1, 0, pos);
  return r;
}

const bit = (x: number, i: number) => ((x >>> i) & 1) !== 0;

export function genererQr(texte: string): QrCode {
  const octets = Array.from(new TextEncoder().encode(texte));
  let version = 1;
  for (; version <= 40; version++) {
    const bits = 4 + (version < 10 ? 8 : 16) + 8 * octets.length;
    if (bits <= motsDonnees(version) * 8) break;
  }
  if (version > 40) throw new Error("Texte trop long pour un QR code.");

  // Flux de bits : mode octet, longueur, données, terminaison, bourrage.
  const flux: number[] = [];
  const ajouter = (val: number, n: number) => {
    for (let i = n - 1; i >= 0; i--) flux.push((val >>> i) & 1);
  };
  ajouter(0b0100, 4);
  ajouter(octets.length, version < 10 ? 8 : 16);
  for (const o of octets) ajouter(o, 8);
  const capacite = motsDonnees(version) * 8;
  ajouter(0, Math.min(4, capacite - flux.length));
  ajouter(0, (8 - (flux.length % 8)) % 8);
  for (let pad = 0xec; flux.length < capacite; pad ^= 0xec ^ 0x11) ajouter(pad, 8);
  const donnees: number[] = [];
  for (let i = 0; i < flux.length; i += 8) donnees.push(parseInt(flux.slice(i, i + 8).join(""), 2));

  // Blocs, correction Reed-Solomon, entrelacement.
  const nbBlocs = NB_BLOCS[version]!;
  const lgEcc = ECC_PAR_BLOC[version]!;
  const motsBruts = Math.floor(modulesBruts(version) / 8);
  const nbCourts = nbBlocs - (motsBruts % nbBlocs);
  const lgCourt = Math.floor(motsBruts / nbBlocs);
  const diviseur = diviseurRs(lgEcc);
  const blocs: number[][] = [];
  for (let i = 0, k = 0; i < nbBlocs; i++) {
    const d = donnees.slice(k, k + lgCourt - lgEcc + (i < nbCourts ? 0 : 1));
    k += d.length;
    const ecc = resteRs(d, diviseur);
    if (i < nbCourts) d.push(0);
    blocs.push(d.concat(ecc));
  }
  const mots: number[] = [];
  for (let i = 0; i < blocs[0]!.length; i++)
    blocs.forEach((b, j) => {
      if (i !== lgCourt - lgEcc || j >= nbCourts) mots.push(b[i]!);
    });

  // Matrice : motifs de fonction, puis données, puis meilleur masque.
  const taille = version * 4 + 17;
  const base = Array.from({ length: taille }, () => new Array<boolean>(taille).fill(false));
  const fonction = Array.from({ length: taille }, () => new Array<boolean>(taille).fill(false));
  const poser = (m: boolean[][], x: number, y: number, fonce: boolean) => {
    m[y]![x] = fonce;
    fonction[y]![x] = true;
  };
  for (let i = 0; i < taille; i++) {
    poser(base, 6, i, i % 2 === 0);
    poser(base, i, 6, i % 2 === 0);
  }
  for (const [cx, cy] of [[3, 3], [taille - 4, 3], [3, taille - 4]] as const)
    for (let dy = -4; dy <= 4; dy++)
      for (let dx = -4; dx <= 4; dx++) {
        const d = Math.max(Math.abs(dx), Math.abs(dy));
        const x = cx + dx;
        const y = cy + dy;
        if (x >= 0 && x < taille && y >= 0 && y < taille) poser(base, x, y, d !== 2 && d !== 4);
      }
  const al = positionsAlignement(version);
  al.forEach((ax, i) =>
    al.forEach((ay, j) => {
      if ((i === 0 && j === 0) || (i === 0 && j === al.length - 1) || (i === al.length - 1 && j === 0)) return;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) poser(base, ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }),
  );
  const poserFormat = (m: boolean[][], masque: number) => {
    const d = (BITS_FORMAT_M << 3) | masque;
    let r = d;
    for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
    const b = ((d << 10) | r) ^ 0x5412;
    for (let i = 0; i <= 5; i++) poser(m, 8, i, bit(b, i));
    poser(m, 8, 7, bit(b, 6));
    poser(m, 8, 8, bit(b, 7));
    poser(m, 7, 8, bit(b, 8));
    for (let i = 9; i < 15; i++) poser(m, 14 - i, 8, bit(b, i));
    for (let i = 0; i < 8; i++) poser(m, taille - 1 - i, 8, bit(b, i));
    for (let i = 8; i < 15; i++) poser(m, 8, taille - 15 + i, bit(b, i));
    poser(m, 8, taille - 8, true);
  };
  poserFormat(base, 0); // réserve les zones de format
  if (version >= 7) {
    let r = version;
    for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25);
    const b = (version << 12) | r;
    for (let i = 0; i < 18; i++) {
      const a = taille - 11 + (i % 3);
      const c = Math.floor(i / 3);
      poser(base, a, c, bit(b, i));
      poser(base, c, a, bit(b, i));
    }
  }
  let i = 0;
  for (let droite = taille - 1; droite >= 1; droite -= 2) {
    if (droite === 6) droite = 5;
    for (let vert = 0; vert < taille; vert++)
      for (let j = 0; j < 2; j++) {
        const x = droite - j;
        const montant = ((droite + 1) & 2) === 0;
        const y = montant ? taille - 1 - vert : vert;
        if (!fonction[y]![x] && i < mots.length * 8) {
          base[y]![x] = bit(mots[i >>> 3]!, 7 - (i & 7));
          i++;
        }
      }
  }

  const MASQUES: ((x: number, y: number) => boolean)[] = [
    (x, y) => (x + y) % 2 === 0,
    (_x, y) => y % 2 === 0,
    (x) => x % 3 === 0,
    (x, y) => (x + y) % 3 === 0,
    (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
    (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
    (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
    (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
  ];
  let meilleur: { masque: number; m: boolean[][]; score: number } | null = null;
  for (let masque = 0; masque < 8; masque++) {
    const m = base.map((ligne, y) => ligne.map((v, x) => (!fonction[y]![x] && MASQUES[masque]!(x, y) ? !v : v)));
    poserFormat(m, masque);
    const score = penalite(m);
    if (!meilleur || score < meilleur.score) meilleur = { masque, m, score };
  }
  return { version, taille, masque: meilleur!.masque, modules: meilleur!.m };
}

/** Pénalités ISO 18004 (règles 1 à 4) : le masque le plus lisible l'emporte. */
export function penalite(m: boolean[][]): number {
  const n = m.length;
  let score = 0;
  const lignes = (lire: (a: number, b: number) => boolean) => {
    for (let a = 0; a < n; a++) {
      let run = 1;
      const seq: number[] = [];
      for (let b = 0; b < n; b++) {
        seq.push(lire(a, b) ? 1 : 0);
        if (b > 0 && lire(a, b) === lire(a, b - 1)) {
          run++;
          if (run === 5) score += 3;
          else if (run > 5) score += 1;
        } else run = 1;
      }
      const s = `0000${seq.join("")}0000`;
      for (const motif of ["10111010000", "00001011101"]) for (let k = s.indexOf(motif); k !== -1; k = s.indexOf(motif, k + 1)) score += 40;
    }
  };
  lignes((a, b) => m[a]![b]!);
  lignes((a, b) => m[b]![a]!);
  for (let y = 0; y < n - 1; y++) for (let x = 0; x < n - 1; x++) if (m[y]![x] === m[y]![x + 1] && m[y]![x] === m[y + 1]![x] && m[y]![x] === m[y + 1]![x + 1]) score += 3;
  const fonces = m.reduce((s, l) => s + l.filter(Boolean).length, 0);
  const total = n * n;
  score += (Math.ceil(Math.abs(fonces * 20 - total * 10) / total) - 1) * 10;
  return score;
}

/** Chemin SVG (unités = modules, zone calme de 4 modules incluse dans la vue). */
export function cheminSvg(qr: QrCode): string {
  let d = "";
  qr.modules.forEach((ligne, y) => ligne.forEach((f, x) => f && (d += `M${x + 4} ${y + 4}h1v1h-1z`)));
  return d;
}
