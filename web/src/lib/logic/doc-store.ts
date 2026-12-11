/* doc-store.ts - logique PURE de « Mes documents » (beta.36).
 * Port TypeScript de front/assets/doc-store.js (logique identique).
 *
 *  - types de documents, libellés, statut d'expiration (affichage seul : aucune
 *    notification, aucun rappel) ;
 *  - chemins storage u/<owner_id>/<doc_id>/<file_id>.jpg|pdf (+ .thumb.jpg) ;
 *  - cache local (documents du propriétaire uniquement, pour les montrer lors
 *    d'un contrôle sans réseau) : synchronisation avec la liste serveur, fusion
 *    avec les opérations en file (ajouts / modifications / suppressions hors
 *    ligne), purge complète à la déconnexion.
 * Magasins injectés ({ put, get, delete, getAll, clear }) : testable sous Node.
 *
 * Aucun nom de base IndexedDB n'est codé en dur ici (les magasins sont injectés) :
 * côté appelant, utiliser STORAGE.indexedDb.docsCache / docsQueue (+ *Demo).
 */
import type { KeyedStore } from "./photo-queue";

export const BUCKET = "documents-chauffeurs";
export const SOON_DAYS = 60;

export interface DocType {
  value: string;
  label: string;
}

/**
 * LA liste des types de documents et de leurs noms (Manu 09/12/2026 : « laisse les noms
 * longs ») : seule source utilisée partout (listes chauffeur et bureau, écran d'un
 * document, partage, page publique). « Autre » affiche son nom libre s'il en a un.
 */
export const DOC_TYPES: readonly DocType[] = [
  { value: "permis", label: "Permis de conduire" },
  { value: "carte_conducteur", label: "Carte conducteur" },
  { value: "fco_fimo", label: "Carte CQC (FCO/FIMO)" },
  { value: "caces", label: "CACES" },
  { value: "aipr", label: "AIPR" },
  { value: "autre", label: "Autre" },
];

// beta.38.2 : aide courte affichée sous les types (distinguer carte conducteur / CQC).
export const TYPE_HINTS: Readonly<Record<string, string>> = {
  permis: "Permis de conduire, recto et verso.",
  carte_conducteur: "Carte à puce du chronotachygraphe (temps de conduite).",
  fco_fimo: "Carte de qualification conducteur (CQC), délivrée après la FIMO / FCO.",
  caces: "Certificat de conduite d'engin (grue, chariot…).",
  aipr: "Autorisation d'intervention à proximité des réseaux : valable 5 ans, indiquez la date de fin de validité.",
  autre: "Autre document (visite médicale…).",
};

// Aide de l'échéance, propre au type (écran d'un document).
export const EXPIRY_HINTS: Readonly<Record<string, string>> = {
  permis: "Catégories C et CE : date de fin de validité au verso (renouvelée avec la visite médicale).",
  carte_conducteur: "La carte conducteur est valable 5 ans : date de fin inscrite au recto.",
  fco_fimo: "La carte CQC est valable 5 ans : date de fin inscrite au recto.",
  caces: "Valable 5 ou 10 ans selon la catégorie : date de fin inscrite sur le certificat.",
  aipr: "L'AIPR est valable 5 ans à partir de la date de l'examen.",
  autre: "Seulement si le document a une date de fin de validité.",
};

/** Titre d'un document : le nom du type (DOC_TYPES) ; « Autre » : son nom libre, sinon « Autre ». */
export function docShortTitle(doc: DocRow | null | undefined): string {
  return docTitle(doc);
}

const TYPE_RANK: Record<string, number> = Object.fromEntries(DOC_TYPES.map((t, i) => [t.value, i]));

/** Document (ligne api.documents_chauffeur et champs locaux éventuels). */
export interface DocRow {
  id?: string;
  type?: string | null;
  libelle?: string | null;
  expiration?: string | null;
  recto_path?: string | null;
  verso_path?: string | null;
  created_at?: string | null;
  [key: string]: unknown;
}

/** Ligne SQL (api.documents_chauffeur). */
export interface DocSqlRow {
  id: string | undefined;
  type: string | null | undefined;
  /** Seulement pour « Autre » (nom facultatif) ; absent sinon : la valeur en base est gardée. */
  libelle?: string | null;
  expiration: string | null;
  recto_path: string | null | undefined;
  verso_path: string | null;
}

/** Entrée du cache local hors ligne. */
export interface DocCacheEntry<F = Blob> {
  id: string;
  owner: string;
  row: DocRow;
  files: Record<string, F>;
}

/** Opération en file (ajout / modification / suppression hors ligne). */
export interface DocOp<F = Blob> {
  id?: string;
  kind: string;
  docId: string;
  owner?: string | null;
  queuedAt?: string;
  row?: DocRow;
  files?: Record<string, F>;
}

/** Document à afficher. */
export type MergedDoc<F = Blob> = DocRow & { files: Record<string, F>; pending: boolean };

export type ExpiryStatus = "expired" | "soon" | "ok";

export function typeLabel(type: string | null | undefined): string {
  const t = DOC_TYPES.find((x) => x.value === type);
  return t ? t.label : "Document";
}

/** Titre complet (visionneuse, bureau) : le type seul ; « Autre » : son nom facultatif, sinon « Autre ». */
export function docTitle(doc: DocRow | null | undefined): string {
  if (doc && doc.type === "autre") return (doc.libelle ? String(doc.libelle).trim() : "") || "Autre";
  return typeLabel(doc && doc.type);
}

/** Jours entiers jusqu'à l'échéance (date locale). */
export function daysUntil(iso: string | null | undefined, today: Date = new Date()): number | null {
  if (!iso) return null;
  const [y, m, d] = String(iso).slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return null;
  const t0 = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((Date.UTC(y, m - 1, d) - t0) / 86400000);
}

/** "expired" (dépassée), "soon" (< 60 j), "ok", ou null (pas de date). */
export function expiryStatus(
  iso: string | null | undefined,
  today: Date = new Date(),
  soonDays: number = SOON_DAYS,
): ExpiryStatus | null {
  const j = daysUntil(iso, today);
  if (j == null) return null;
  if (j < 0) return "expired";
  if (j < soonDays) return "soon";
  return "ok";
}

export function formatDateFr(iso: string | null | undefined): string {
  if (!iso) return "";
  const [y, m, d] = String(iso).slice(0, 10).split("-");
  return y && m && d ? `${d}/${m}/${y}` : "";
}

/* ----------------------------------------------------------- chemins storage -- */
export function filePath(
  ownerId: string | number,
  docId: string,
  fileId: string,
  ext: string,
  { chauffeurId = null }: { chauffeurId?: string | number | null } = {},
): string {
  // beta.38.2 : document d'une fiche chauffeur sans compte -> c/<fiche>/…
  const prefix = chauffeurId != null ? `c/${chauffeurId}` : `u/${ownerId}`;
  return `${prefix}/${docId}/${fileId}.${ext === "pdf" ? "pdf" : "jpg"}`;
}
/** Vignette d'un fichier : « x.jpg » -> « x.thumb.jpg » ; PDF (Manu 09/12/2026) : « x.pdf » -> « x.thumb.jpg ». */
export function thumbOf(path: string | null | undefined): string | null {
  if (!path || /\.thumb\.jpg$/.test(path)) return null;
  return /\.(jpg|pdf)$/.test(path) ? path.replace(/\.(jpg|pdf)$/, ".thumb.jpg") : null;
}
export function isPdfPath(path: string | null | undefined): boolean {
  return /\.pdf$/.test(String(path || ""));
}

/** Ligne SQL (api.documents_chauffeur) à partir d'un document local. */
/**
 * Ligne envoyée (Manu 09/12/2026, « un truc simple ») : type, échéance, fichiers ; le nom
 * libre seulement pour « Autre ». Le NUMÉRO n'est plus envoyé, ni le libellé des autres
 * types : les colonnes restent en base (la bêta tourne dessus) et leurs valeurs ne sont
 * pas effacées (champ absent d'une mise à jour = valeur gardée).
 */
export function rowOf(doc: DocRow): DocSqlRow {
  return {
    id: doc.id,
    type: doc.type,
    ...(doc.type === "autre" ? { libelle: doc.libelle || null } : {}),
    expiration: doc.expiration || null,
    recto_path: doc.recto_path,
    verso_path: doc.verso_path || null,
  };
}

export function sortDocs<T extends DocRow>(docs: readonly T[] | null | undefined): T[] {
  return (docs || []).slice().sort((a, b) =>
    (TYPE_RANK[String(a.type)] ?? 9) - (TYPE_RANK[String(b.type)] ?? 9)
    || docTitle(a).localeCompare(docTitle(b), "fr")
    || String(a.created_at || "").localeCompare(String(b.created_at || "")));
}

/* -------------------------------------------------------------- cache local -- */
/** Fichiers à conserver hors ligne pour un document : image + miniature, ou PDF. */
export function wantedFiles(row: DocRow): string[] {
  const out: string[] = [];
  for (const side of ["recto", "verso"] as const) {
    const p = row[`${side}_path`];
    if (!p) continue;
    out.push(p);
    const t = thumbOf(p);
    if (t) out.push(t);
  }
  return out;
}

export interface SyncCacheOptions<F> {
  cache: KeyedStore<DocCacheEntry<F>>;
  rows: readonly (DocRow & { id: string })[];
  owner: string;
  fetchFiles: (paths: string[]) => Promise<Record<string, F> | null | undefined>;
}

/**
 * Aligne le cache local sur la liste serveur `rows` (documents du propriétaire
 * connecté `owner`). Télécharge seulement les fichiers manquants (fetchFiles
 * renvoie { chemin: Blob }), retire les documents disparus ou d'un autre
 * propriétaire. Renvoie le nombre de documents en cache.
 */
export async function syncCache<F = Blob>({ cache, rows, owner, fetchFiles }: SyncCacheOptions<F>): Promise<number> {
  const existing = await cache.getAll();
  const ids = new Set(rows.map((r) => r.id));
  for (const e of existing) {
    if (e.owner !== owner || !ids.has(e.id)) await cache.delete(e.id);
  }
  let n = 0;
  for (const row of rows) {
    const prev = existing.find((e) => e.id === row.id && e.owner === owner);
    const files: Record<string, F> = {};
    const missing: string[] = [];
    for (const p of wantedFiles(row)) {
      if (prev && prev.files && prev.files[p]) files[p] = prev.files[p];
      else missing.push(p);
    }
    if (missing.length) {
      try {
        Object.assign(files, (await fetchFiles(missing)) || {});
      } catch {
        /* réseau coupé en cours : on garde ce qu'on a */
      }
    }
    await cache.put({ id: row.id, owner, row, files });
    n++;
  }
  return n;
}

/**
 * Liste à afficher : documents en cache (ou serveur) + opérations en file
 * (ajouts/modifications appliqués, suppressions retirées), triés.
 * Chaque élément : { ...row, files: {chemin: Blob}, pending: bool }.
 */
export function mergeDocs<F = Blob>(
  cached: readonly DocCacheEntry<F>[] | null | undefined,
  ops: readonly DocOp<F>[] | null | undefined,
  owner: string | null | undefined,
): MergedDoc<F>[] {
  const map = new Map<string, MergedDoc<F>>();
  for (const c of cached || []) {
    if (owner != null && c.owner !== owner) continue;
    map.set(c.id, { ...c.row, files: { ...(c.files || {}) }, pending: false });
  }
  const ordered = (ops || []).slice().sort((a, b) => String(a.queuedAt).localeCompare(String(b.queuedAt)));
  for (const op of ordered) {
    if (owner != null && op.owner && op.owner !== owner) continue;
    if (op.kind === "original") continue; // sauvegarde serveur seulement : jamais affichée
    if (op.kind === "delete") { map.delete(op.docId); continue; }
    const prev = map.get(op.docId);
    map.set(op.docId, {
      ...(prev || {}),
      ...op.row,
      files: { ...(prev ? prev.files : {}), ...(op.files || {}) },
      pending: true,
    });
  }
  return sortDocs(Array.from(map.values()));
}

export interface PurgeLocalOptions {
  cache: { clear(): Promise<unknown> };
  queueStore: { clear(): Promise<unknown> };
  flush?: (() => Promise<unknown>) | null;
  timeoutMs?: number;
}

/**
 * Purge à la déconnexion (cf. beta.31.2 pour les PDF) : vide le cache des
 * documents ET la file d'envoi (ces données sont personnelles : rien ne doit
 * rester sur l'appareil pour l'utilisateur suivant). Tente d'abord un dernier
 * envoi (flush) borné par `timeoutMs` pour ne pas perdre un ajout récent.
 */
export async function purgeLocal({ cache, queueStore, flush = null, timeoutMs = 4000 }: PurgeLocalOptions): Promise<void> {
  if (flush) {
    try {
      await Promise.race([flush(), new Promise((r) => setTimeout(r, timeoutMs))]);
    } catch {
      /* hors ligne : tant pis, on purge quand même */
    }
  }
  await Promise.allSettled([cache.clear(), queueStore.clear()]);
}
