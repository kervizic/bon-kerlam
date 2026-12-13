/* data.ts - portage TypeScript de front/assets/data.js, logique inchangée.
 *
 * Façade d'accès aux données : bascule transparente entre le vrai client
 * Supabase (supabase-client.ts) et le jeu de données fictif du mode démo
 * (demo-data.ts) piloté par `?demo=1` dans l'URL.
 *
 * Pourquoi une façade plutôt que des `if (demo)` disséminés dans l'application :
 * les écrans importent les fonctions de data.ts SOUS LES MÊMES NOMS que celles de
 * supabase-client.ts (getLv, createTour, listCamions, ...) - aucun appelant
 * n'a besoin de savoir dans quel mode il tourne. Le mode démo doit être
 * TOTALEMENT inerte en usage normal (pas de ?demo=1) : `isDemoMode()` renvoie
 * alors false et chaque fonction ci-dessous délègue immédiatement au vrai
 * client, sans aucun détour.
 *
 * Le parsing de l'URL (isDemoMode, demoScreenParam, demoThemeParam) est celui de
 * @/lib/demo, ré-exporté ici pour garder la même API que front/.
 */

import { demoForcedRoles, rolesOf } from "@/features/auth/auth-logic";
import type { UsageHabituel } from "@/lib/logic/usages";
import { isDemoMode } from "@/lib/demo";
import { rowOf, thumbPathOf } from "@/lib/logic/photo-queue";
import * as live from "./supabase-client";
import { bonLocal } from "@/lib/offline/bon-local-instance";
import { envoyerOriginal } from "@/lib/logic/originaux";
import * as seed from "./demo-data";
import type {
  DocumentPartage,
  DocumentPartageAlbum,
  DocumentPartageEnvoi,
  AddressSuggestion,
  AdresseChantier,
  Article,
  Camion,
  Chauffeur,
  Client,
  ClientAdresse,
  CompteChauffeur,
  Contact,
  Creneau,
  DernierChargementLigne,
  DernierePrestation,
  DerniereQuantiteEstimee,
  DocumentChauffeur,
  DocumentOp,
  DoublonClient,
  DoublonSite,
  Fusion,
  IdLike,
  JsonObject,
  BonOuvert,
  DoublonEcarte,
  DerniereMesure,
  LettreVoiture,
  LignePhoto,
  ListFusionsOptions,
  ListLettresOptions,
  LvPoids,
  LvPrestation,
  LvProjet,
  LvSupprimerLotResult,
  Materiel,
  PhotoUploadItem,
  Prefill,
  Prestation,
  Profil,
  Projet,
  Reglage,
  SessionLike,
  Site,
  SiteDoublonProche,
  SitePour,
  SiteSociete,
  Tour,
  TourLigne,
  TypeDocument,
  TypeFusion,
  Utilisateur,
} from "./types";

export { isDemoMode, demoScreenParam, demoThemeParam } from "@/lib/demo";

const DEMO = isDemoMode();

export const sb = DEMO ? null : live.sb;

/* ----------------------------------------------------- Magasin démo mutable == */
// Tables en mémoire, clonées depuis le seed au premier accès (une seule fois
// par session d'onglet) pour que les écritures de la démo (autosave, création)
// persistent pendant la navigation sans jamais toucher le réseau.
interface DemoDb {
  camions: Camion[];
  chauffeurs: Chauffeur[];
  clients: Client[];
  contacts: Contact[];
  projets: Projet[];
  sites: Site[];
  articles: Article[];
  materiels: Materiel[];
  prestations: Prestation[];
  lv_prestations: LvPrestation[];
  utilisateurs: Utilisateur[];
  reglages: Reglage[];
  lettres_voiture: LettreVoiture[];
  tours: Tour[];
  tour_lignes: TourLigne[];
  client_adresses: ClientAdresse[];
  site_societes: SiteSociete[];
  fusions: Fusion[];
  doublons_clients: DoublonClient[];
  doublons_sites: DoublonSite[];
  // Tables créées à la volée au premier usage (comme dans front/).
  lv_projets?: LvProjet[];
  doublons_ecartes?: DoublonEcarte[];
  /** Mémoire « dernière mesure » (0043), tenue comme le déclencheur serveur. */
  mesures?: Record<string, DerniereMesure & { chauffeur_id: string }>;
  ligne_photos?: LignePhoto[];
  documents_chauffeur?: DocumentChauffeur[];
  /** 0052 : documents d'entreprise et de clients (albums). */
  documents_partages?: DocumentPartageAlbum[];
}

const demoDb: DemoDb | null = DEMO
  ? {
      camions: seed.cloneSeed(seed.CAMIONS),
      chauffeurs: seed.cloneSeed(seed.CHAUFFEURS),
      clients: seed.cloneSeed(seed.CLIENTS),
      contacts: seed.cloneSeed(seed.CONTACTS),
      projets: seed.cloneSeed(seed.PROJETS),
      sites: seed.cloneSeed(seed.SITES),
      articles: seed.cloneSeed(seed.ARTICLES),
      materiels: seed.cloneSeed(seed.MATERIELS),
      prestations: seed.cloneSeed(seed.PRESTATIONS),
      lv_prestations: seed.cloneSeed(seed.LV_PRESTATIONS),
      utilisateurs: seed.cloneSeed(seed.UTILISATEURS),
      reglages: seed.cloneSeed(seed.REGLAGES),
      lettres_voiture: seed.cloneSeed(seed.LETTRES_VOITURE),
      tours: seed.cloneSeed(seed.TOURS),
      tour_lignes: seed.cloneSeed(seed.TOUR_LIGNES),
      client_adresses: seed.cloneSeed(seed.CLIENT_ADRESSES),
      site_societes: seed.cloneSeed(seed.SITE_SOCIETES),
      fusions: [],
      // front/ lisait seed.DOUBLONS_CLIENTS / DOUBLONS_SITES, jamais exportés par
      // demo-data.js (valeur effective []). Une paire de sites sert désormais à
      // tester l'encadré « Doublons possibles » (démo réservée aux tests).
      doublons_clients: [],
      doublons_sites: seed.cloneSeed(seed.DOUBLONS_SITES),
    }
  : null;

/** Magasin démo (n'est appelé que dans les branches `if (DEMO)`). */
function db(): DemoDb {
  if (!demoDb) throw new Error("Magasin démo indisponible hors mode démo.");
  return demoDb;
}

type Row = { id: IdLike };
type TableKey = {
  [K in keyof DemoDb]-?: NonNullable<DemoDb[K]> extends Row[] ? K : never;
}[keyof DemoDb];
type RowOf<K extends TableKey> = NonNullable<DemoDb[K]>[number];

function rows<K extends TableKey>(table: K): RowOf<K>[] {
  return (db()[table] || []) as RowOf<K>[];
}
function setRows<K extends TableKey>(table: K, value: RowOf<K>[]): void {
  (db() as unknown as Record<K, RowOf<K>[]>)[table] = value;
}

// CRUD démo minimal (ids horodatés) pour les tables beta.22 absentes du seed.
function demoCrudLocal<K extends "client_adresses" | "site_societes">(table: K) {
  type T = RowOf<K>;
  return {
    create: async (fields: Partial<T>): Promise<T> => {
      const row = { id: Date.now() + Math.floor(Math.random() * 1000), actif: true, ...fields } as T;
      rows(table).push(row);
      return row;
    },
    update: async (id: IdLike, patch: Partial<T>): Promise<T | null> => {
      const row = byId(rows(table), id);
      if (row) Object.assign(row, patch);
      return row;
    },
    delete: async (id: IdLike): Promise<void> => {
      setRows(table, rows(table).filter((r) => String(r.id) !== String(id)));
    },
  };
}

type FusionKind = "clients" | "sites" | "site_societes";
type FusionTable = "clients" | "sites" | "site_societes";
interface FusionnableRow {
  id: IdLike;
  merged_into_id?: IdLike | null;
  actif?: boolean;
  statut?: string;
}

function fusionRows(table: FusionTable): FusionnableRow[] {
  return rows(table);
}

// Fusion démo : marque les fiches fusionnées, journalise, réversible en mémoire.
function demoFusionner(kind: FusionKind, gardeId: IdLike, fusionnesIds: IdLike[] | null | undefined): JsonObject {
  const table: FusionTable = kind === "clients" ? "clients" : kind === "sites" ? "sites" : "site_societes";
  const type: TypeFusion = kind === "clients" ? "client" : kind === "sites" ? "site" : "site_societe";
  let done = 0;
  for (const fid of fusionnesIds || []) {
    if (String(fid) === String(gardeId)) continue;
    const row = byId(fusionRows(table), fid);
    if (!row || row.merged_into_id) continue;
    const snapshot = { ...row };
    row.merged_into_id = gardeId;
    if (table === "sites") row.statut = "termine"; else row.actif = false;
    db().fusions.push({ id: Date.now() + db().fusions.length, type, garde_id: gardeId, fusionne_id: fid, snapshot });
    done += 1;
  }
  return { type, garde: gardeId, fusionnes: done };
}
function demoFusionAnnuler(fusionId: IdLike): JsonObject {
  const fu = byId(db().fusions, fusionId);
  if (!fu || fu.annulee_at) return { deja_annulee: !!fu };
  const table: FusionTable = fu.type === "client" ? "clients" : fu.type === "site" ? "sites" : "site_societes";
  const row = byId(fusionRows(table), fu.fusionne_id);
  if (row) { row.merged_into_id = null; if (table === "sites") row.statut = "actif"; else row.actif = true; }
  fu.annulee_at = new Date().toISOString();
  return { annulee: true, type: fu.type };
}

function byId<T extends Row>(list: T[], id: IdLike | null | undefined): T | null {
  return list.find((r) => String(r.id) === String(id)) || null;
}

type CrudKey = "camions" | "chauffeurs" | "clients" | "contacts" | "projets" | "sites" | "articles" | "prestations" | "utilisateurs";

function demoCrud<K extends CrudKey>(table: K, kind: seed.DemoIdKind) {
  type T = RowOf<K>;
  return {
    // Copies (comme le réseau) : une fiche modifiée sur place serait sinon vue
    // inchangée par le cache (partage structurel de TanStack Query).
    list: async (): Promise<T[]> => rows(table).map((r) => ({ ...r })),
    get: async (id: IdLike): Promise<T | null> => byId(rows(table), id),
    create: async (fields: Partial<T>): Promise<T> => {
      // created_by : défaut serveur bon.current_actor() (e-mail de la session).
      const row = { id: seed.nextId(kind), created_by: seed.DEMO_PROFILE.email, ...fields } as T;
      rows(table).push(row);
      return row;
    },
    update: async (id: IdLike, patch: Partial<T>): Promise<T | null> => {
      const row = byId(rows(table), id);
      if (!row) return null;
      Object.assign(row, patch, { updated_at: new Date().toISOString() });
      return row;
    },
    delete: async (id: IdLike): Promise<void> => {
      setRows(table, rows(table).filter((r) => String(r.id) !== String(id)));
    },
  };
}

/* ------------------------------------------------------------------ Auth ===== */
export async function getSession(): Promise<SessionLike | null> {
  if (DEMO) return { user: { id: "demo-user", email: seed.DEMO_PROFILE.email } };
  return live.getSession();
}
/** Saisie refusée par le serveur, signalée pour le bureau (0057) ; démo : rien. */
export async function signalerSaisieRefusee(lvId: IdLike | null, op: unknown, erreur: string): Promise<void> {
  if (DEMO) return;
  return live.signalerSaisieRefusee(lvId, op, erreur);
}
/** Saisies du chauffeur refusées pour une lettre (0057) ; démo : aucune. */
export async function listSaisiesRefusees(lvId: IdLike): Promise<Awaited<ReturnType<typeof live.listSaisiesRefusees>>> {
  if (DEMO || Number(lvId) < 0) return [];
  return live.listSaisiesRefusees(lvId);
}
/** Clé de stockage de la session (lecture hors réseau) ; démo : aucune. */
export function cleSession(): string | null {
  return DEMO ? null : live.cleSession();
}
type AuthCallback = Parameters<typeof live.onAuthStateChange>[0];
export function onAuthStateChange(callback: AuthCallback): { data: { subscription: { unsubscribe(): void } } } {
  if (DEMO) return { data: { subscription: { unsubscribe() {} } } };
  return live.onAuthStateChange(callback);
}
export async function signInWithGoogle(): Promise<Awaited<ReturnType<typeof live.signInWithGoogle>> | undefined> {
  if (DEMO) return;
  return live.signInWithGoogle();
}
export async function sendEmailOtp(email: string): Promise<void> {
  if (DEMO) return;
  return live.sendEmailOtp(email);
}
type VerifyOtpResult = Awaited<ReturnType<typeof live.verifyEmailOtp>>;
export async function verifyEmailOtp(email: string, code: string): Promise<VerifyOtpResult | { session: null; user: null }> {
  if (DEMO) return { session: null, user: null };
  return live.verifyEmailOtp(email, code);
}
export async function signOut(): Promise<Awaited<ReturnType<typeof live.signOut>> | undefined> {
  if (DEMO) return;
  return live.signOut();
}
// Passkeys / Face ID (beta.27). En démo, on NE propose PAS de passkey (aucun
// backend auth) : webauthnSupported renvoie false pour désactiver toute l'UI.
export function webauthnSupported(): boolean {
  if (DEMO) return false;
  return live.webauthnSupported();
}
export async function platformAuthenticatorAvailable(): Promise<boolean> {
  if (DEMO) return false;
  return live.platformAuthenticatorAvailable();
}
export async function registerPasskey(): Promise<Awaited<ReturnType<typeof live.registerPasskey>> | { demo: true }> {
  if (DEMO) return { demo: true };
  return live.registerPasskey();
}
type PasskeySignIn = Awaited<ReturnType<typeof live.signInWithPasskey>>;
export async function signInWithPasskey(): Promise<PasskeySignIn | { session: null; user: null }> {
  if (DEMO) return { session: null, user: null };
  return live.signInWithPasskey();
}
export async function listPasskeys(): Promise<Awaited<ReturnType<typeof live.listPasskeys>>> {
  if (DEMO) return [];
  return live.listPasskeys();
}
export async function deletePasskey(passkeyId: string): Promise<void> {
  if (DEMO) return;
  return live.deletePasskey(passkeyId);
}
export async function getProfil(): Promise<Profil | null> {
  if (DEMO) return seed.cloneSeed(seed.DEMO_PROFILE);
  return live.getProfil();
}
export async function getChauffeurByEmail(email: string | null | undefined): Promise<Chauffeur | null> {
  if (DEMO) {
    const row = db().chauffeurs.find((c) => (c.email || "").toLowerCase() === (email || "").toLowerCase());
    return row || seed.cloneSeed(seed.DEMO_CHAUFFEUR);
  }
  return live.getChauffeurByEmail(email);
}

/* ------------------------------------------------------- Lettres de voiture == */
export async function getLvDuJour(chauffeurId: IdLike, date: string = todayIso()): Promise<LettreVoiture | null> {
  if (DEMO) {
    return (
      db().lettres_voiture.find(
        (lv) => String(lv.chauffeur_id) === String(chauffeurId) && lv.date_etablissement === date && !lv.deleted_at
      ) || null
    );
  }
  return live.getLvDuJour(chauffeurId, date);
}
export async function getLv(lvId: IdLike): Promise<LettreVoiture | null> {
  if (DEMO) return byId(db().lettres_voiture, lvId);
  return bonLocal.getLv(Number(lvId));
}
export async function createLv(fields: Partial<LettreVoiture>): Promise<LettreVoiture> {
  if (DEMO) {
    const id = seed.nextId("lv");
    // 0039 : numéro attribué à la création (même format que le serveur).
    const row = { id, numero: "KER-0" + (3000 + id), statut: "en_cours", preparee: false, deleted_at: null, ...fields } as LettreVoiture;
    db().lettres_voiture.push(row);
    return { ...row };
  }
  return live.createLv(fields);
}
export async function updateLv(lvId: IdLike, patch: Partial<LettreVoiture>): Promise<LettreVoiture | null> {
  if (DEMO) {
    const row = byId(db().lettres_voiture, lvId);
    if (row) Object.assign(row, patch);
    return row;
  }
  // Bon sur le téléphone (13/12/2026) : au journal, envoyé dès que le réseau répond.
  await bonLocal.patchLv(Number(lvId), patch as Record<string, unknown>);
  return bonLocal.vue().lvs[bonLocal.resoudre(Number(lvId))] ?? null;
}
export async function listLettresVoiture(opts?: ListLettresOptions): Promise<LettreVoiture[]> {
  if (DEMO) {
    // Les lettres annulées (numéro conservé) sont masquées des listes (0017).
    let list = db().lettres_voiture.filter((lv) => !lv.deleted_at && (opts?.statut ? lv.statut === opts.statut : lv.statut !== "annulee"));
    if (opts && opts.date) list = list.filter((lv) => lv.date_etablissement === opts.date);
    if (opts && opts.query) {
      const needle = opts.query.toLowerCase();
      list = list.filter(
        (lv) =>
          (lv.numero || "").toLowerCase().includes(needle) ||
          (lv.expediteur || "").toLowerCase().includes(needle) ||
          (lv.destinataire || "").toLowerCase().includes(needle)
      );
    }
    return list.slice().sort((a, b) => (a.date_etablissement < b.date_etablissement ? 1 : -1));
  }
  return live.listLettresVoiture(opts);
}
export async function listPlanningLv(): Promise<LettreVoiture[]> {
  if (DEMO) return db().lettres_voiture.filter((lv) => lv.preparee && !lv.deleted_at && lv.statut !== "annulee");
  return live.listPlanningLv();
}


// Annulation (0041) : toute lettre non signée est ANNULÉE avec motif (plus de corbeille).
// Plus de catégorie (Manu 09/12/2026, colonne supprimée par 0049) : seul le motif reste.
function demoAnnuler(lv: LettreVoiture, _categorie?: string | null, motif?: string | null) {
  lv.statut = "annulee";
  lv.annulation_motif = motif || null;
  lv.annulee_at = new Date().toISOString();
}
export async function rpcLvSupprimer(lvId: IdLike, categorie?: string | null, motif?: string | null): Promise<JsonObject> {
  if (DEMO) {
    const lv = byId(db().lettres_voiture, lvId);
    if (!lv) throw new Error("Lettre introuvable");
    if (lv.statut === "signee") throw new Error("Lettre signée : annulation impossible");
    if (lv.statut === "annulee") return { mode: "annulee", lv_id: lvId, numero: lv.numero, deja: true };
    demoAnnuler(lv, categorie, motif);
    return { mode: "annulee", lv_id: lvId, numero: lv.numero };
  }
  return live.rpcLvSupprimer(lvId, categorie, motif);
}

// Annulation GROUPÉE : non signée -> annulée, signée -> ignorée.
// Récap { corbeille (toujours 0), annulee, ignore_signee, ignore_autre }.
export async function rpcLvSupprimerLot(lvIds: IdLike[], categorie?: string | null, motif?: string | null): Promise<LvSupprimerLotResult> {
  if (DEMO) {
    let annulee = 0, ignore_signee = 0, ignore_autre = 0;
    for (const id of lvIds || []) {
      const lv = byId(db().lettres_voiture, id);
      if (!lv || lv.deleted_at || lv.statut === "annulee") { ignore_autre += 1; continue; }
      if (lv.statut === "signee") { ignore_signee += 1; continue; }
      demoAnnuler(lv, categorie, motif);
      annulee += 1;
    }
    return { corbeille: 0, annulee, ignore_signee, ignore_autre };
  }
  return live.rpcLvSupprimerLot(lvIds, categorie, motif);
}

/** Tri « plus récente d'abord » (date, puis id décroissant) des lettres démo. */
function byDateThenIdDesc(a: LettreVoiture, b: LettreVoiture): number {
  return a.date_etablissement < b.date_etablissement ? 1 : a.date_etablissement > b.date_etablissement ? -1 : b.id - a.id;
}

// Mémoire des créneaux : créneaux de la dernière lettre du chauffeur qui en a.
export async function rpcDernieresHeures(chauffeurId: IdLike): Promise<Creneau[] | null> {
  if (DEMO) {
    const lettres = db().lettres_voiture
      .filter((lv) => String(lv.chauffeur_id) === String(chauffeurId) && !lv.deleted_at && Array.isArray(lv.heures) && lv.heures.length)
      .sort(byDateThenIdDesc);
    return lettres.length ? lettres[0].heures : null;
  }
  return live.rpcDernieresHeures(chauffeurId);
}

/* --------------------------------------------------------------------- Tours == */
export async function getTours(lvId: IdLike): Promise<Tour[]> {
  if (DEMO) return db().tours.filter((t) => String(t.lv_id) === String(lvId) && !t.deleted_at).sort((a, b) => a.ordre - b.ordre);
  return bonLocal.getTours(Number(lvId));
}
export async function createTour(fields: Partial<Tour>): Promise<Tour> {
  if (DEMO) {
    const siblings = db().tours.filter((t) => String(t.lv_id) === String(fields.lv_id) && !t.deleted_at);
    const prev = siblings.sort((a, b) => b.ordre - a.ordre)[0];
    const row = {
      id: seed.nextId("tour"),
      ordre: siblings.length + 1,
      heure_depart: null,
      gps_lat: null,
      gps_lon: null,
      site_chargement_id: prev ? prev.site_dechargement_id : null,
      site_dechargement_id: null,
      expediteur: null,
      destinataire: null,
      deleted_at: null,
      ...fields,
    } as Tour;
    db().tours.push(row);
    // Premier tour de la LV : attribution du numéro, comme le trigger serveur.
    const lv = byId(db().lettres_voiture, fields.lv_id);
    if (lv && !lv.numero) lv.numero = "KER-0" + (3000 + seed.nextId("lv"));
    return row;
  }
  return bonLocal.createTour(fields);
}
export async function updateTour(tourId: IdLike, patch: Partial<Tour>): Promise<Tour | null> {
  if (DEMO) {
    const row = byId(db().tours, tourId);
    if (row) Object.assign(row, patch);
    return row;
  }
  return bonLocal.updateTour(Number(tourId), patch as Record<string, unknown>);
}
export async function deleteTour(tourId: IdLike): Promise<void> {
  if (DEMO) {
    const row = byId(db().tours, tourId);
    if (row) row.deleted_at = new Date().toISOString();
    return;
  }
  return bonLocal.deleteTour(Number(tourId));
}

/* ------------------------------------------------------------- Lignes d'article */
export async function getLignes(tourId: IdLike): Promise<TourLigne[]> {
  if (DEMO) return db().tour_lignes.filter((l) => String(l.tour_id) === String(tourId));
  return bonLocal.getLignes(Number(tourId));
}
export async function createLigne(fields: Partial<TourLigne>): Promise<TourLigne> {
  if (DEMO) {
    const row = { id: seed.nextId("ligne"), article_id: null, quantite: null, unite: "t", ...fields } as TourLigne;
    db().tour_lignes.push(row);
    demoMemoriserMesure(row);
    return row;
  }
  return bonLocal.createLigne(fields);
}
export async function updateLigne(ligneId: IdLike, patch: Partial<TourLigne>): Promise<TourLigne | null> {
  if (DEMO) {
    const row = byId(db().tour_lignes, ligneId);
    if (row) {
      Object.assign(row, patch);
      if ("unite" in patch || "article_id" in patch || "quantite" in patch) demoMemoriserMesure(row);
    }
    return row;
  }
  return bonLocal.updateLigne(Number(ligneId), patch as Record<string, unknown>);
}
export async function deleteLigne(ligneId: IdLike): Promise<void> {
  if (DEMO) {
    db().tour_lignes = db().tour_lignes.filter((l) => String(l.id) !== String(ligneId));
    return;
  }
  return bonLocal.deleteLigne(Number(ligneId));
}

/* ------------------------------------------------------------------ Référentiels */
/** Sites terminés (écart voulu avec front/ : le bureau peut les revoir et les rouvrir). */
export async function listSitesTermines(): Promise<Site[]> {
  if (DEMO) return db().sites.filter((s) => s.statut === "termine" && s.merged_into_id == null);
  return live.listSitesTermines();
}
export async function listSites(): Promise<Site[]> {
  // Copies : une fiche modifiée sur place doit être vue comme changée par le cache.
  if (DEMO) return db().sites.filter((s) => s.statut === "actif").map((s) => ({ ...s }));
  return live.listSites();
}
export async function listArticles(): Promise<Article[]> {
  if (DEMO) return db().articles.filter((a) => a.actif);
  return live.listArticles();
}
export async function listArticlesAll(): Promise<Article[]> {
  if (DEMO) return db().articles.slice();
  return live.listArticlesAll();
}
export async function listPrestations(): Promise<Prestation[]> {
  if (DEMO) return db().prestations.filter((p) => p.actif);
  return live.listPrestations();
}
export async function listPrestationsAll(): Promise<Prestation[]> {
  if (DEMO) return db().prestations.slice();
  return live.listPrestationsAll();
}
export async function listMateriels(): Promise<Materiel[]> {
  if (DEMO) return db().materiels.filter((m) => m.actif);
  return live.listMateriels();
}
export async function listCamions(): Promise<Camion[]> {
  if (DEMO) return db().camions.filter((c) => c.actif);
  return live.listCamions();
}
export async function listClients(): Promise<Client[]> {
  if (DEMO) {
    return db().clients.filter((c) => c.actif).map((c) => ({
      ...c,
      nb_adresses: (db().client_adresses || [])
        .filter((a) => String(a.client_id) === String(c.id) && a.actif !== false).length,
      aliases: c.alias ? [c.alias] : [],
    }));
  }
  return live.listClients();
}
export async function listProjets(clientId?: IdLike | null): Promise<Projet[]> {
  // Copies : une fiche modifiée sur place doit être vue comme changée par le cache.
  if (DEMO) return db().projets.filter((p) => !clientId || String(p.client_id) === String(clientId)).map((p) => ({ ...p }));
  return live.listProjets(clientId);
}
// beta.30 : liaison N-N lettre <-> projets.
export async function listLvProjets(lvId: IdLike): Promise<IdLike[]> {
  if (DEMO) { const d = db(); d.lv_projets = d.lv_projets || []; return d.lv_projets.filter((r) => String(r.lv_id) === String(lvId)).map((r) => r.projet_id); }
  return live.listLvProjets(lvId);
}
export async function linkLvProjet(lvId: IdLike, projetId: IdLike): Promise<void> {
  if (DEMO) { const d = db(); d.lv_projets = d.lv_projets || []; if (!d.lv_projets.some((r) => String(r.lv_id) === String(lvId) && String(r.projet_id) === String(projetId))) d.lv_projets.push({ lv_id: lvId, projet_id: projetId }); return; }
  return live.linkLvProjet(lvId, projetId);
}
export async function unlinkLvProjet(lvId: IdLike, projetId: IdLike): Promise<void> {
  if (DEMO) { const d = db(); d.lv_projets = (d.lv_projets || []).filter((r) => !(String(r.lv_id) === String(lvId) && String(r.projet_id) === String(projetId))); return; }
  return live.unlinkLvProjet(lvId, projetId);
}
export async function listContacts(clientId?: IdLike | null): Promise<Contact[]> {
  if (DEMO) return db().contacts.filter((c) => !clientId || String(c.client_id) === String(clientId));
  return live.listContacts(clientId);
}
export async function listChauffeurs(): Promise<Chauffeur[]> {
  if (DEMO) return db().chauffeurs.slice();
  return live.listChauffeurs();
}
export async function listUtilisateurs(): Promise<Utilisateur[]> {
  if (DEMO) return db().utilisateurs.slice();
  return live.listUtilisateurs();
}
export async function listReglages(): Promise<Reglage[]> {
  if (DEMO) return db().reglages.slice();
  return live.listReglages();
}
export async function upsertReglage(cle: string, valeur: string | null): Promise<Reglage | null> {
  if (DEMO) {
    const row = db().reglages.find((r) => r.cle === cle);
    if (row) row.valeur = valeur;
    return row ?? null;
  }
  return live.upsertReglage(cle, valeur);
}

/* --------------------------------------------------------- CRUD référentiels == */
// front/ ne construisait ces objets qu'en démo (null sinon) ; ici ils sont
// construits dans les deux cas mais ne touchent au magasin démo qu'à l'appel,
// lequel n'a lieu que dans les branches DEMO.
const dCamions = demoCrud("camions", "camion");
const dChauffeurs = demoCrud("chauffeurs", "chauffeur");
const dClients = demoCrud("clients", "client");
const dContacts = demoCrud("contacts", "contact");
const dProjets = demoCrud("projets", "projet");
const dSites = demoCrud("sites", "site");
const dArticles = demoCrud("articles", "article");
const dPrestations = demoCrud("prestations", "prestation");
const dUtilisateurs = demoCrud("utilisateurs", "utilisateur");
const dClientAdresses = demoCrudLocal("client_adresses");
const dSiteSocietes = demoCrudLocal("site_societes");

export async function createCamion(fields: Partial<Camion>): Promise<Camion> { return DEMO ? dCamions.create(fields) : live.createCamion(fields); }
export async function updateCamion(id: IdLike, patch: Partial<Camion>): Promise<Camion | null> { return DEMO ? dCamions.update(id, patch) : live.updateCamion(id, patch); }

export async function createChauffeur(fields: Partial<Chauffeur>): Promise<Chauffeur> { return DEMO ? dChauffeurs.create(fields) : live.createChauffeur(fields); }
export async function updateChauffeur(id: IdLike, patch: Partial<Chauffeur>): Promise<Chauffeur | null> { return DEMO ? dChauffeurs.update(id, patch) : live.updateChauffeur(id, patch); }

export async function createClient(fields: Partial<Client>): Promise<Client> { return DEMO ? dClients.create(fields) : live.createClient(fields); }
export async function updateClient(id: IdLike, patch: Partial<Client>): Promise<Client | null> { return DEMO ? dClients.update(id, patch) : live.updateClient(id, patch); }

export async function createContact(fields: Partial<Contact>): Promise<Contact> { return DEMO ? dContacts.create(fields) : live.createContact(fields); }
export async function updateContact(id: IdLike, patch: Partial<Contact>): Promise<Contact | null> { return DEMO ? dContacts.update(id, patch) : live.updateContact(id, patch); }
export async function deleteContact(id: IdLike): Promise<void> { return DEMO ? dContacts.delete(id) : live.deleteContact(id); }

export async function createProjet(fields: Partial<Projet>): Promise<Projet> { return DEMO ? dProjets.create(fields) : live.createProjet(fields); }
export async function updateProjet(id: IdLike, patch: Partial<Projet>): Promise<Projet | null> { return DEMO ? dProjets.update(id, patch) : live.updateProjet(id, patch); }

export async function createSite(fields: Partial<Site>): Promise<Site> { return DEMO ? dSites.create(fields) : live.createSite(fields); }
export async function updateSite(id: IdLike, patch: Partial<Site>): Promise<Site | null> { return DEMO ? dSites.update(id, patch) : live.updateSite(id, patch); }

// -------------------------------------------------- beta.22 : société -> adresses
export async function listClientAdresses(clientId?: IdLike | null): Promise<ClientAdresse[]> {
  if (DEMO) {
    const list = (db().client_adresses || []).filter(
      (a) => a.actif !== false && (!clientId || String(a.client_id) === String(clientId)));
    return list.sort((a, b) => (b.is_principale ? 1 : 0) - (a.is_principale ? 1 : 0));
  }
  return live.listClientAdresses(clientId);
}
export async function createClientAdresse(fields: Partial<ClientAdresse>): Promise<ClientAdresse> { return DEMO ? dClientAdresses.create(fields) : live.createClientAdresse(fields); }
export async function updateClientAdresse(id: IdLike, patch: Partial<ClientAdresse>): Promise<ClientAdresse | null> { return DEMO ? dClientAdresses.update(id, patch) : live.updateClientAdresse(id, patch); }
export async function deleteClientAdresse(id: IdLike): Promise<void> { return DEMO ? dClientAdresses.delete(id) : live.deleteClientAdresse(id); }

export async function listSiteSocietes(): Promise<SiteSociete[]> {
  if (DEMO) return (db().site_societes || []).filter((s) => s.actif !== false);
  return live.listSiteSocietes();
}
export async function createSiteSociete(fields: Partial<SiteSociete>): Promise<SiteSociete> { return DEMO ? dSiteSocietes.create(fields) : live.createSiteSociete(fields); }
export async function updateSiteSociete(id: IdLike, patch: Partial<SiteSociete>): Promise<SiteSociete | null> { return DEMO ? dSiteSocietes.update(id, patch) : live.updateSiteSociete(id, patch); }

export async function rpcFusionnerClients(gardeId: IdLike, fusionnesIds: IdLike[]): Promise<JsonObject> {
  if (DEMO) return demoFusionner("clients", gardeId, fusionnesIds);
  return live.rpcFusionnerClients(gardeId, fusionnesIds);
}
export async function rpcFusionnerSites(gardeId: IdLike, fusionnesIds: IdLike[]): Promise<JsonObject> {
  if (DEMO) return demoFusionner("sites", gardeId, fusionnesIds);
  return live.rpcFusionnerSites(gardeId, fusionnesIds);
}
export async function rpcFusionnerSiteSocietes(gardeId: IdLike, fusionnesIds: IdLike[]): Promise<JsonObject> {
  if (DEMO) return demoFusionner("site_societes", gardeId, fusionnesIds);
  return live.rpcFusionnerSiteSocietes(gardeId, fusionnesIds);
}
export async function rpcFusionAnnuler(fusionId: IdLike): Promise<JsonObject> {
  if (DEMO) return demoFusionAnnuler(fusionId);
  return live.rpcFusionAnnuler(fusionId);
}
function demoEcartee(type: "client" | "site", a: IdLike, b: IdLike): boolean {
  const [x, y] = [Number(a), Number(b)].sort((m, n) => m - n);
  return (db().doublons_ecartes || []).some((e) => e.type === type && Number(e.id_min) === x && Number(e.id_max) === y);
}
export async function listDoublonsClients(): Promise<DoublonClient[]> {
  if (DEMO) return (db().doublons_clients || []).filter((p) => !demoEcartee("client", p.id_a, p.id_b));
  return live.listDoublonsClients();
}
export async function listDoublonsSites(): Promise<DoublonSite[]> {
  if (DEMO) return (db().doublons_sites || []).filter((p) => !demoEcartee("site", p.id_a, p.id_b));
  return live.listDoublonsSites();
}
export async function listFusions(opts?: ListFusionsOptions): Promise<Fusion[]> {
  if (DEMO) {
    return (db().fusions || []).filter((f) => !f.annulee_at
      && (!opts || !opts.type || f.type === opts.type)
      && (!opts || !opts.gardeId || String(f.garde_id) === String(opts.gardeId)))
      .sort((a, b) => b.id - a.id);
  }
  return live.listFusions(opts);
}

export async function createArticle(fields: Partial<Article>): Promise<Article> { return DEMO ? dArticles.create(fields) : live.createArticle(fields); }
export async function updateArticle(id: IdLike, patch: Partial<Article>): Promise<Article | null> { return DEMO ? dArticles.update(id, patch) : live.updateArticle(id, patch); }

export async function createPrestation(fields: Partial<Prestation>): Promise<Prestation> { return DEMO ? dPrestations.create(fields) : live.createPrestation(fields); }
export async function updatePrestation(id: IdLike, patch: Partial<Prestation>): Promise<Prestation | null> { return DEMO ? dPrestations.update(id, patch) : live.updatePrestation(id, patch); }

/* ------------------------------------------------ Prestations d'une lettre (H) */
function byOrdreThenId(a: LvPrestation, b: LvPrestation): number {
  return (a.ordre - b.ordre) || (a.id - b.id);
}
export async function getPrestationsLv(lvId: IdLike): Promise<LvPrestation[]> {
  if (DEMO) {
    return db().lv_prestations
      .filter((p) => String(p.lv_id) === String(lvId))
      .sort(byOrdreThenId);
  }
  return live.getPrestationsLv(lvId);
}
export async function createPrestationLigne(fields: Partial<LvPrestation>): Promise<LvPrestation> {
  if (DEMO) {
    const row = { id: seed.nextId("lvPrestation"), prestation_id: null, quantite: null, unite: null, materiel_id: null, ordre: 1, ...fields } as LvPrestation;
    db().lv_prestations.push(row);
    return row;
  }
  return live.createPrestationLigne(fields);
}
export async function updatePrestationLigne(id: IdLike, patch: Partial<LvPrestation>): Promise<LvPrestation | null> {
  if (DEMO) {
    const row = byId(db().lv_prestations, id);
    if (row) Object.assign(row, patch);
    return row;
  }
  return live.updatePrestationLigne(id, patch);
}
export async function deletePrestationLigne(id: IdLike): Promise<void> {
  if (DEMO) {
    db().lv_prestations = db().lv_prestations.filter((p) => String(p.id) !== String(id));
    return;
  }
  return live.deletePrestationLigne(id);
}
export async function rpcDernierePrestation(chauffeurId: IdLike): Promise<DernierePrestation | null> {
  if (DEMO) {
    const lettres = db().lettres_voiture
      .filter((lv) => String(lv.chauffeur_id) === String(chauffeurId) && !lv.deleted_at)
      .sort(byDateThenIdDesc);
    for (const lv of lettres) {
      const lignes = db().lv_prestations
        .filter((p) => String(p.lv_id) === String(lv.id))
        .sort(byOrdreThenId);
      if (lignes.length) {
        const l = lignes[0];
        return { prestation_id: l.prestation_id, unite: l.unite, quantite: l.quantite, materiel_id: l.materiel_id };
      }
    }
    return null;
  }
  return live.rpcDernierePrestation(chauffeurId);
}
export async function rpcDerniereQuantiteEstimee(chauffeurId: IdLike, clientId: IdLike): Promise<DerniereQuantiteEstimee | null> {
  if (DEMO) {
    const lv = db().lettres_voiture
      .filter((l) => String(l.chauffeur_id) === String(chauffeurId)
        && String(l.client_id) === String(clientId)
        && !l.deleted_at && l.quantite_estimee != null)
      .sort(byDateThenIdDesc)[0];
    return lv ? { quantite: lv.quantite_estimee, unite: lv.quantite_estimee_unite } : null;
  }
  return live.rpcDerniereQuantiteEstimee(chauffeurId, clientId);
}

export async function createUtilisateur(fields: Partial<Utilisateur>): Promise<Utilisateur> { return DEMO ? dUtilisateurs.create(fields) : live.createUtilisateur(fields); }
export async function updateUtilisateur(id: IdLike, patch: Partial<Utilisateur>): Promise<Utilisateur | null> { return DEMO ? dUtilisateurs.update(id, patch) : live.updateUtilisateur(id, patch); }
export async function deleteUtilisateur(id: IdLike): Promise<void> {
  if (DEMO) {
    setRows("utilisateurs", rows("utilisateurs").filter((r) => String(r.id) !== String(id)));
    return;
  }
  return live.deleteUtilisateur(id);
}

export async function rpcFusionnerArticle(): Promise<never> {
  if (DEMO) throw new Error("RPC_ABSENTE");
  return live.rpcFusionnerArticle();
}

/* ------------------------------------------------ Photos de ligne (beta.35) == */
// Démo : métadonnées en mémoire + images en Blob local (URL objet). Hors ligne
// simulé via navigator.onLine (Playwright context.set_offline) : l'envoi échoue
// comme une coupure réseau réelle et la photo reste en file.
const demoPhotoBlobs = new Map<string, Blob>();
// Sonde réseau réelle (même origine, non mise en cache) : échoue hors ligne
// comme le ferait un appel à l'API ou à Storage.
async function demoRequireNetwork(): Promise<void> {
  let reachable = typeof navigator === "undefined" || navigator.onLine !== false;
  if (reachable) {
    try {
      const r = await fetch(`version.json?photo-ping=${Date.now()}`, { cache: "no-store" });
      reachable = r.ok;
    } catch {
      reachable = false;
    }
  }
  if (!reachable) throw Object.assign(new Error("TypeError: Failed to fetch"), { code: "" });
}
export async function listLignePhotos(lvId: IdLike): Promise<LignePhoto[]> {
  if (DEMO) return (db().ligne_photos || []).filter((p) => String(p.lv_id) === String(lvId));
  return live.listLignePhotos(lvId);
}
export async function uploadLignePhoto(item: PhotoUploadItem): Promise<void> {
  if (DEMO) {
    await demoRequireNetwork();
    const row = rowOf(item);
    const d = db();
    d.ligne_photos = d.ligne_photos || [];
    if (d.ligne_photos.some((p) => p.id === row.id)) return;
    demoPhotoBlobs.set(row.storage_path, item.blob);
    demoPhotoBlobs.set(thumbPathOf(row.storage_path), item.thumb);
    d.ligne_photos.push({ ...row, created_by: seed.DEMO_PROFILE.email, created_at: new Date().toISOString() } as LignePhoto);
    return;
  }
  // Photo d'une ligne créée hors réseau : elle attend que la ligne soit enregistrée.
  const ids = { ligneId: bonLocal.resoudre(Number(item.ligneId)), tourId: bonLocal.resoudre(Number(item.tourId)), lvId: bonLocal.resoudre(Number(item.lvId)) };
  if (ids.ligneId < 0 || ids.tourId < 0 || ids.lvId < 0) throw new TypeError("Failed to fetch : ligne pas encore enregistrée");
  return live.uploadLignePhoto({ ...item, ...ids });
}
export async function deleteLignePhoto(id: string): Promise<void> {
  if (DEMO) {
    const d = db();
    const row = (d.ligne_photos || []).find((p) => p.id === id);
    const lv = row && byId(d.lettres_voiture, row.lv_id);
    if (!row || (lv && lv.statut === "signee")) throw Object.assign(new Error("Suppression refusée."), { code: "42501" });
    d.ligne_photos = (d.ligne_photos || []).filter((p) => p.id !== id);
    return;
  }
  return live.deleteLignePhoto(id);
}
export async function signedUrlsLignePhotos(paths: string[]): Promise<Record<string, string>> {
  if (DEMO) {
    const out: Record<string, string> = {};
    for (const p of paths) {
      const b = demoPhotoBlobs.get(p);
      if (b) out[p] = URL.createObjectURL(b);
    }
    return out;
  }
  return live.signedUrlsLignePhotos(paths);
}

/* -------------------------------------------------- Mes documents (beta.36) == */
// Démo : métadonnées en mémoire + fichiers en Blob local. Deux autres chauffeurs
// fictifs ont des documents (écran admin). Hors ligne simulé comme les photos.
const demoDocBlobs = new Map<string, Blob>();
function demoCardSvg(title: string, sub: string, hue: number): Blob {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="856" height="540" viewBox="0 0 856 540">
<rect width="856" height="540" rx="32" fill="hsl(${hue},45%,88%)"/><rect x="40" y="40" width="200" height="250" rx="12" fill="hsl(${hue},20%,70%)"/>
<text x="280" y="100" font-family="sans-serif" font-size="44" font-weight="700" fill="#222">${title}</text>
<text x="280" y="160" font-family="sans-serif" font-size="30" fill="#333">${sub}</text>
<rect x="280" y="200" width="480" height="18" fill="#555"/><rect x="280" y="240" width="380" height="18" fill="#777"/>
<rect x="40" y="340" width="776" height="22" fill="#666"/><rect x="40" y="390" width="640" height="22" fill="#888"/></svg>`;
  return new Blob([svg], { type: "image/svg+xml" });
}
/** PDF de démonstration de `pages` pages (texte seul, structure minimale valide), sans dépendance. */
export function demoPdf(title: string, pages: number): Blob {
  const objs: string[] = [];
  const kids: string[] = [];
  objs[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objs[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>";
  for (let i = 0; i < pages; i++) {
    const page = 4 + i * 2, content = page + 1;
    kids.push(`${page} 0 R`);
    const text = `BT /F1 28 Tf 60 760 Td (${title}) Tj 0 -48 Td /F1 20 Tf (Page ${i + 1} sur ${pages}) Tj ET`;
    objs[page] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${content} 0 R >>`;
    objs[content] = `<< /Length ${text.length} >>\nstream\n${text}\nendstream`;
  }
  objs[2] = `<< /Type /Pages /Kids [${kids.join(" ")}] /Count ${pages} >>`;
  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  for (let n = 1; n < objs.length; n++) {
    offsets[n] = out.length;
    out += `${n} 0 obj\n${objs[n]}\nendobj\n`;
  }
  const xref = out.length;
  out += `xref\n0 ${objs.length}\n0000000000 65535 f \n`;
  for (let n = 1; n < objs.length; n++) out += `${String(offsets[n]).padStart(10, "0")} 00000 n \n`;
  out += `trailer\n<< /Size ${objs.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new Blob([out], { type: "application/pdf" });
}
function demoDocsSeed(): DocumentChauffeur[] {
  const docs: DocumentChauffeur[] = [];
  const add = (ownerId: number, id: string, type: TypeDocument, libelle: string | null, expiration: string, title: string, sub: string, hue: number) => {
    const recto = `u/${ownerId}/${id}/${id.replace(/^.{8}/, "f0000000")}.jpg`;
    const blob = demoCardSvg(title, sub, hue);
    demoDocBlobs.set(recto, blob);
    demoDocBlobs.set(recto.replace(/\.jpg$/, ".thumb.jpg"), blob);
    docs.push({ id, owner_id: ownerId, type, libelle, expiration, recto_path: recto, verso_path: null,
      created_at: "2026-10-01T08:00:00Z" });
  };
  const inDays = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
  add(1, "d0000001-0000-4000-8000-000000000001", "permis", null, inDays(700), "PERMIS DE CONDUIRE", "Marc DUBREUIL", 330);
  // Visionneuse (08/12/2026) : permis recto + verso (« ‹ 1 / 2 › ») et un PDF de 3 pages.
  {
    const permis = docs[docs.length - 1]!;
    const verso = permis.recto_path!.replace(/\.jpg$/, "-verso.jpg");
    demoDocBlobs.set(verso, demoCardSvg("PERMIS - VERSO", "Catégories B, C, CE", 30));
    permis.verso_path = verso;
    const pdfId = "d0000001-0000-4000-8000-000000000003";
    const pdfPath = `u/1/${pdfId}/f0000000-0000-4000-8000-000000000003.pdf`;
    demoDocBlobs.set(pdfPath, demoPdf("ATTESTATION DE FORMATION", 3));
    docs.push({ id: pdfId, owner_id: 1, type: "autre", libelle: "Attestation de formation", expiration: inDays(300),
      recto_path: pdfPath, verso_path: null, created_at: "2026-10-02T08:00:00Z" });
  }
  add(1, "d0000001-0000-4000-8000-000000000002", "carte_conducteur", null, inDays(40), "CARTE CONDUCTEUR", "Marc DUBREUIL", 200);
  add(4, "d0000004-0000-4000-8000-000000000001", "fco_fimo", null, inDays(-12), "FCO", "Fatou DIALLO", 120);
  // Onglet Documents du profil démo (08/12/2026) : spécimens de chaque type, échéances
  // lointaine / proche (< 60 j) / dépassée, un recto + verso et un numéro.
  const me = seed.DEMO_PROFILE.id;
  const specimens: [TypeDocument, string | null, number, string, number][] = [
    ["permis", null, 1100, "PERMIS DE CONDUIRE", 330],
    ["carte_conducteur", null, 44, "CARTE CONDUCTEUR", 200],
    ["fco_fimo", null, 900, "CARTE CQC", 120],
    ["caces", "R482 cat. A", -12, "CACES R482", 45],
    ["aipr", null, 1500, "AIPR OPÉRATEUR", 260],
    ["autre", "Visite médicale", 200, "APTITUDE MÉDICALE", 0],
  ];
  specimens.forEach(([type, libelle, days, title, hue], i) => {
    const id = `d0000003-0000-4000-8000-00000000000${i + 1}`;
    add(me, id, type, libelle, inDays(days), title, "SPÉCIMEN", hue);
    const doc = docs[docs.length - 1]!;
    if (type === "permis") {
      const verso = doc.recto_path!.replace(/\.jpg$/, "-verso.jpg");
      demoDocBlobs.set(verso, demoCardSvg("PERMIS - VERSO", "SPÉCIMEN", 30));
      doc.verso_path = verso;
    }
  });
  return docs;
}
export async function listDocumentsChauffeur(ownerId: IdLike | null = null, chauffeurId: IdLike | null = null): Promise<DocumentChauffeur[]> {
  if (DEMO) {
    await demoRequireNetwork();
    const d = db();
    if (!d.documents_chauffeur) d.documents_chauffeur = demoDocsSeed();
    const me = seed.DEMO_PROFILE.id;
    const wantOwner = ownerId == null && chauffeurId == null ? me : ownerId;
    return d.documents_chauffeur
      .filter((doc) => (wantOwner != null && doc.owner_id === wantOwner)
        || (chauffeurId != null && String(doc.chauffeur_id) === String(chauffeurId)))
      .map((doc) => ({ ...doc }));
  }
  return live.listDocumentsChauffeur(ownerId, chauffeurId);
}
/* Démo : originaux (0055) gardés « côté serveur » fictif ; même règle de dépôt que la base
   (face existante seulement), suppression liée émulée. Lisibles par les tests seuls. */
const demoOriginaux = new Map<string, Blob>();
if (DEMO && typeof window !== "undefined")
  (window as unknown as { __originauxDemo?: () => Array<[string, Blob]> }).__originauxDemo = () => [...demoOriginaux.entries()];
function demoFaceExiste(path: string): boolean {
  const docs = db().documents_chauffeur ?? [];
  return docs.some((d) => d.recto_path === path || d.verso_path === path) || demoPartagesFaces().has(path);
}
function demoPartagesFaces(): Set<string> {
  return new Set(demoDocsPartages().flatMap((x) => x.fichiers.map((f) => f.path)));
}
function demoPurgerOriginaux(chemins: Array<string | null | undefined>) {
  for (const p of chemins) if (p) demoOriginaux.delete(p);
}

/** Photo d'origine (0055) : dépôt seul ; refus si la face n'existe plus ; 409 si déjà déposée. */
export async function deposerOriginal(path: string, blob: Blob): Promise<void> {
  if (DEMO) {
    await demoRequireNetwork();
    if (!demoFaceExiste(path)) throw { message: "new row violates row-level security policy", statusCode: "403" };
    if (demoOriginaux.has(path)) throw { message: "The resource already exists", status: 400, statusCode: "409" };
    demoOriginaux.set(path, blob);
    return;
  }
  return live.deposerOriginal(path, blob);
}

export async function sendDocumentOp(op: DocumentOp): Promise<void> {
  if (op.kind === "original") {
    if (!DEMO) return live.sendDocumentOp(op);
    for (const [p, b] of Object.entries(op.files)) await envoyerOriginal(deposerOriginal, p, b);
    return;
  }
  if (DEMO) {
    await demoRequireNetwork();
    const d = db();
    if (!d.documents_chauffeur) d.documents_chauffeur = demoDocsSeed();
    const list = d.documents_chauffeur;
    if (op.kind === "delete") {
      const parti = list.find((doc) => doc.id === op.docId);
      demoPurgerOriginaux([parti?.recto_path, parti?.verso_path]);
      d.documents_chauffeur = list.filter((doc) => doc.id !== op.docId);
      return;
    }
    for (const [p, b] of Object.entries(op.files || {})) demoDocBlobs.set(p, b);
    const row = list.find((doc) => doc.id === op.docId);
    if (row) {
      if ("recto_path" in op.row && op.row.recto_path !== row.recto_path) demoPurgerOriginaux([row.recto_path]);
      if ("verso_path" in op.row && op.row.verso_path !== row.verso_path) demoPurgerOriginaux([row.verso_path]);
    }
    if (row) Object.assign(row, op.row);
    else list.push({ owner_id: seed.DEMO_PROFILE.id, created_at: new Date().toISOString(), ...op.row } as DocumentChauffeur);
    return;
  }
  return live.sendDocumentOp(op);
}
/* -------------------------------- Documents d'entreprise et de clients (0052) == */
// Démo : données FICTIVES (aucun vrai document) ; fichiers en Blob local comme « Mes documents ».
function demoPartagesSeed(): DocumentPartageAlbum[] {
  const docs: DocumentPartageAlbum[] = [];
  const add = (n: number, d: Omit<DocumentPartage, "id">, pages: Array<[string, string, number] | ["pdf", string, number]>) => {
    const id = `e0000000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;
    const fichiers = pages.map(([kind, titre, x], k) => {
      const fid = `f${String(n).padStart(2, "0")}00000-0000-4000-8000-0000000000${String(k).padStart(2, "0")}`;
      const pdf = kind === "pdf";
      const path = `d/${id}/${fid}.${pdf ? "pdf" : "jpg"}`;
      if (pdf) {
        demoDocBlobs.set(path, demoPdf(titre, x));
        // Vignette de 1re page (Manu 10/12/2026), comme celle que fabrique le dépôt.
        demoDocBlobs.set(path.replace(/\.pdf$/, ".thumb.jpg"), demoCardSvg(titre, "Page 1", x));
      }
      else {
        const b = demoCardSvg(titre, "SPÉCIMEN", x);
        demoDocBlobs.set(path, b);
        demoDocBlobs.set(path.replace(/\.jpg$/, ".thumb.jpg"), b);
      }
      return { id: fid, document_id: id, ordre: k, path, created_at: "2026-12-01T08:00:00Z" };
    });
    docs.push({ id, ...d, created_at: "2026-12-01T08:00:00Z", updated_at: "2026-12-01T08:00:00Z", fichiers });
  };
  const base = { client_id: null, chauffeur_id: null, libelle: null, date_document: null, expiration: null } as const;
  add(1, { ...base, portee: "entreprise", type: "licence_transport", expiration: "2028-11-30" },
    [["LICENCE N° 1", "Copie conforme", 30], ["LICENCE N° 2", "Copie conforme", 30], ["LICENCE N° 3", "Copie conforme", 30]]);
  add(2, { ...base, portee: "entreprise", type: "duer", date_document: "2026-02-18" }, [["pdf", "Document unique (fictif)", 3]]);
  add(3, { ...base, portee: "entreprise", type: "recepisse_dechets", date_document: "2024-04-26" }, [["pdf", "Recepisse dechets (fictif)", 1]]);
  add(4, { ...base, portee: "client", client_id: 6, type: "charte" }, [["pdf", "Charte louageurs (fictif)", 2]]);
  add(5, { ...base, portee: "client", client_id: 6, type: "protocole_securite", date_document: "2026-01-21" }, [["pdf", "Protocole chargement (fictif)", 2]]);
  add(6, { ...base, portee: "client", client_id: 6, chauffeur_id: 1, type: "attestation_louageur", date_document: "2026-10-16" }, [["pdf", "Attestation louageur (fictif)", 1]]);
  add(7, { ...base, portee: "client", client_id: 1, type: "plan_prevention", expiration: "2027-03-31" }, [["pdf", "Plan de prevention (fictif)", 2]]);
  // Attestation d'un AUTRE chauffeur chez le même client (Manu 10/12/2026) : jamais montrée dans
  // la vue chauffeur, même à un compte qui a aussi le rôle bureau.
  add(8, { ...base, portee: "client", client_id: 6, chauffeur_id: 3, type: "attestation_louageur", date_document: "2026-10-16" }, [["pdf", "Attestation louageur (fictif)", 1]]);
  return docs;
}
function demoDocsPartages(): DocumentPartageAlbum[] {
  const d = db();
  if (!d.documents_partages) d.documents_partages = demoPartagesSeed();
  return d.documents_partages;
}
export async function listDocumentsPartages(): Promise<DocumentPartageAlbum[]> {
  if (DEMO) {
    await demoRequireNetwork();
    // Règle de lecture de 0053 : un document lié à un chauffeur, seulement lui et le bureau.
    const roles = demoForcedRoles(location.search) ?? rolesOf(seed.DEMO_PROFILE);
    const moi = seed.DEMO_CHAUFFEUR?.id ?? null;
    return demoDocsPartages()
      .filter((x) => roles.includes("bureau") || x.chauffeur_id == null || String(x.chauffeur_id) === String(moi))
      .map((x) => ({ ...x, fichiers: x.fichiers.map((f) => ({ ...f })) }));
  }
  return live.listDocumentsPartages();
}
export async function enregistrerDocumentPartage(envoi: DocumentPartageEnvoi): Promise<void> {
  if (DEMO) {
    await demoRequireNetwork();
    const list = demoDocsPartages();
    for (const n of envoi.nouveaux) for (const [p, b] of Object.entries(n.blobs)) demoDocBlobs.set(p, b);
    let row = list.find((x) => x.id === envoi.doc.id);
    if (!row) {
      row = { ...envoi.doc, created_at: new Date().toISOString(), fichiers: [] };
      list.push(row);
    } else Object.assign(row, envoi.doc);
    row.updated_at = new Date().toISOString();
    demoPurgerOriginaux(row.fichiers.filter((f) => envoi.retires.includes(f.id)).map((f) => f.path));
    row.fichiers = row.fichiers.filter((f) => !envoi.retires.includes(f.id)).concat(envoi.nouveaux.map((n) => ({ ...n.fichier })));
    for (const o of envoi.ordre) {
      const f = row.fichiers.find((x) => x.id === o.id);
      if (f) f.ordre = o.ordre;
    }
    return;
  }
  return live.enregistrerDocumentPartage(envoi);
}
export async function supprimerDocumentPartage(id: string): Promise<void> {
  if (DEMO) {
    await demoRequireNetwork();
    const d = db();
    demoPurgerOriginaux(demoDocsPartages().find((x) => x.id === id)?.fichiers.map((f) => f.path) ?? []);
    d.documents_partages = demoDocsPartages().filter((x) => x.id !== id);
    return;
  }
  return live.supprimerDocumentPartage(id);
}
export async function signedUrlsDocumentsPartages(paths: string[]): Promise<Record<string, string>> {
  if (DEMO) {
    await demoRequireNetwork();
    const out: Record<string, string> = {};
    for (const p of paths) {
      const b = demoDocBlobs.get(p);
      if (b) out[p] = URL.createObjectURL(b);
    }
    return out;
  }
  return live.signedUrlsDocumentsPartages(paths);
}

export async function signedUrlsDocuments(paths: string[]): Promise<Record<string, string>> {
  if (DEMO) {
    await demoRequireNetwork();
    const out: Record<string, string> = {};
    for (const p of paths) {
      const b = demoDocBlobs.get(p);
      if (b) out[p] = URL.createObjectURL(b);
    }
    return out;
  }
  return live.signedUrlsDocuments(paths);
}
export async function rpcDocumentsCompteChauffeur(chauffeurId: IdLike): Promise<CompteChauffeur | null> {
  if (DEMO) {
    await demoRequireNetwork();
    const c = (db().chauffeurs || []).find((x) => String(x.id) === String(chauffeurId));
    const mail = c && c.email ? String(c.email).trim().toLowerCase() : null;
    const u = mail ? (db().utilisateurs || []).find((x) => String(x.email).trim().toLowerCase() === mail) : null;
    return u ? { owner_id: u.id, nom: u.nom, email: u.email, actif: u.actif } : null;
  }
  return live.rpcDocumentsCompteChauffeur(chauffeurId);
}

/* --------------------------------------------------------------- bon-worker === */
export async function workerAlertes(): Promise<JsonObject> {
  if (DEMO) {
    return {
      camions: db().camions.filter((c) => c.actif),
      chauffeurs: db().chauffeurs.filter((c) => !c.date_sortie),
    };
  }
  return live.workerAlertes();
}
export async function workerEnvoiGroupe(lvIds: IdLike[]): Promise<JsonObject> {
  if (DEMO) {
    return {
      declenche_par: "bouton", auto: false, documenso: "hors_perimetre_beta",
      lv: db().lettres_voiture.filter((lv) => lvIds.map(String).includes(String(lv.id))),
    };
  }
  return live.workerEnvoiGroupe(lvIds);
}
export async function workerChauffeurDepart(chauffeurId: IdLike): Promise<JsonObject> {
  if (DEMO) {
    const row = byId(db().chauffeurs, chauffeurId);
    if (row) row.date_sortie = todayIso();
    return { date_sortie: row ? row.date_sortie : null };
  }
  return live.workerChauffeurDepart(chauffeurId);
}
export async function workerSignatureWarm(lvIds: IdLike[]): Promise<JsonObject> {
  // beta.25 : préchauffe LOCALE du cache PDF (aucun document Documenso, aucun mail).
  if (DEMO) return { warmed: (lvIds || []).length };
  return live.workerSignatureWarm(lvIds);
}
export async function workerSignatureSurPlace(lvIds: IdLike[], signaturePng: string): Promise<JsonObject> {
  if (DEMO) {
    // beta.33 : la signature est dessinée dans l'appli ; en démo on confirme juste.
    return { mode: "sur_place", ok: true, lv_ids: lvIds,
      numeros: lvIds.map((id) => byId(db().lettres_voiture, id)?.numero || "#" + id) };
  }
  return live.workerSignatureSurPlace(lvIds, signaturePng);
}
interface RecapLigne { nom: string; quantite_aff: string; unite_aff: string }
interface RecapTransport {
  chargement_nom: string;
  chargement_adresse: string;
  dechargement_nom: string;
  dechargement_adresse: string;
  lignes: RecapLigne[];
  sens_aff?: string;
}
export async function workerLvRecap(lvId: IdLike): Promise<JsonObject> {
  if (DEMO) {
    const d = db();
    const lv: Partial<LettreVoiture> = byId(d.lettres_voiture, lvId) || {};
    const cl: Partial<Client> = byId(d.clients, lv.client_id) || {};
    // beta.37 : tours et lignes réellement enregistrés (comme le worker, qui lit la
    // base) -> une ligne brouillon jamais enregistrée n'y figure pas.
    const siteNom = (id: IdLike | null | undefined) => byId(d.sites, id)?.nom || "";
    const artNom = (id: IdLike | null | undefined) => byId(d.articles, id)?.nom || "";
    const dbTours = d.tours
      .filter((t) => String(t.lv_id) === String(lvId) && !t.deleted_at)
      .sort((a, b) => a.ordre - b.ordre)
      .flatMap((t) => {
        // Comme le worker : lignes vides jamais imprimées (beta.37.1) ; un tour avec
        // retour = deux transports « Aller » A -> B puis « Retour » B -> A (beta.38).
        const lignesDe = (sens: "aller" | "retour"): RecapLigne[] => d.tour_lignes
          .filter((l) => String(l.tour_id) === String(t.id) && (l.sens === "retour" ? "retour" : "aller") === sens
            && (l.article_id != null || l.quantite != null))
          .map((l) => ({ nom: artNom(l.article_id), quantite_aff: l.quantite == null ? "" : String(l.quantite).replace(".", ","), unite_aff: l.unite || "" }));
        const a = { nom: siteNom(t.site_chargement_id), adresse: t.chargement_adresse || "" };
        const b = { nom: siteNom(t.site_dechargement_id), adresse: t.dechargement_adresse || "" };
        const tr = (x: typeof a, y: typeof a, lignes: RecapLigne[], sens_aff?: string): RecapTransport => ({
          chargement_nom: x.nom, chargement_adresse: x.adresse, dechargement_nom: y.nom, dechargement_adresse: y.adresse,
          lignes, ...(sens_aff ? { sens_aff } : {}),
        });
        if (!t.avec_retour) return [tr(a, b, lignesDe("aller"))];
        return [tr(a, b, lignesDe("aller"), "Aller"), tr(b, a, lignesDe("retour"), "Retour")];
      });
    return {
      lv: { numero: lv.numero || "#" + lvId, date: "11/11/2026",
        expediteur: cl.raison_sociale || "Client démo", destinataire: cl.raison_sociale || "Client démo",
        projets_aff: "Régie Franciliane", heures_aff: "7h00–16h00" },
      prestations: [{ libelle: "Jour de régie avec chauffeur", quantite_aff: "1", unite_aff: "jour", materiel: "20 t 8×4 bi-benne grue" }],
      tours: dbTours.length ? dbTours : [{ chargement_nom: "Cemex · Ivry béton", chargement_adresse: "Quai Marcel Boyer, 94200 Ivry",
        dechargement_nom: "Veolia · Noisy", dechargement_adresse: "2 rue de la Plaine, 93160 Noisy",
        lignes: [{ nom: "Grave", quantite_aff: "12", unite_aff: "t" }] }],
    };
  }
  return live.workerLvRecap(lvId);
}
/** Démo : NOUVEL objet (le cache de requêtes ne voit pas une modification en place). */
function remplacerLvDemo(id: IdLike, f: (lv: LettreVoiture) => LettreVoiture): void {
  const list = db().lettres_voiture;
  const i = list.findIndex((x) => String(x.id) === String(id));
  if (i >= 0) list[i] = f(list[i] as LettreVoiture);
}

export async function workerSignatureCancel(lvIds: IdLike[]): Promise<JsonObject> {
  if (DEMO) {
    // Comme le worker (signature.py) : retour à « à signer », envoi effacé.
    for (const id of lvIds) {
      remplacerLvDemo(id, (lv) => (lv.statut === "signee" ? lv : { ...lv, statut: "a_signer", signature_mode: null, signature_sent_at: null, documenso_document_id: null, signature_job_state: null }));
    }
    return { cancelled: lvIds, documenso: "supprime" };
  }
  return live.workerSignatureCancel(lvIds);
}
export async function workerSignatureResend(lvIds: IdLike[]): Promise<JsonObject> {
  if (DEMO) return { resent: true };
  return live.workerSignatureResend(lvIds);
}
export async function workerSignatureParMail(lvIds: IdLike[]): Promise<JsonObject> {
  if (DEMO) {
    const first: Partial<LettreVoiture> = byId(db().lettres_voiture, lvIds[0]) || {};
    // Comme le worker : statut « envoyée », mode e-mail, document créé, heure d'envoi.
    const now = new Date().toISOString();
    for (const id of lvIds) {
      remplacerLvDemo(id, (lv) => ({ ...lv, statut: "envoyee", signature_mode: "par_mail", signature_sent_at: now, documenso_document_id: 1234 }));
    }
    return { mode: "par_mail", document_id: 1234, contact_email: "contact@demo.test", lv_ids: lvIds, _demo: first };
  }
  return live.workerSignatureParMail(lvIds);
}
export async function workerSignatureSync(documentId?: IdLike | null): Promise<JsonObject> {
  if (DEMO) return { verifiees: 0, signees: 0 };
  return live.workerSignatureSync(documentId);
}
export async function workerLvPdf(lvId: IdLike): Promise<Blob> {
  if (DEMO) {
    // En démo (captures), pas de worker : PDF 1 page VALIDE que la visionneuse
    // intégrée (pdf.js) sait rendre.
    const bin = atob(seed.DEMO_PDF_B64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], { type: "application/pdf" });
  }
  return live.workerLvPdf(lvId);
}

/* -------------------------------------------------------- Adresse (api-adresse) */
export async function searchAddress(query: string): Promise<AddressSuggestion[]> {
  if (DEMO) {
    if (!query || query.trim().length < 2) return [];
    const needle = query.toLowerCase();
    const matches = seed.DEMO_ADDRESS_SUGGESTIONS.filter((s) => s.label.toLowerCase().includes(needle));
    return matches.length ? matches : seed.DEMO_ADDRESS_SUGGESTIONS;
  }
  return live.searchAddress(query);
}
export async function reverseAddress(lat: number, lon: number): Promise<AddressSuggestion | null> {
  if (DEMO) return seed.DEMO_ADDRESS_SUGGESTIONS[0];
  return live.reverseAddress(lat, lon);
}

/* ------------------------------------------------------------------------- RPC */
export async function rpcLvPoids(lvId: IdLike): Promise<LvPoids> {
  if (DEMO) {
    const d = db();
    const tours = d.tours.filter((t) => String(t.lv_id) === String(lvId) && !t.deleted_at);
    const lv = byId(d.lettres_voiture, lvId);
    const camion = lv ? byId(d.camions, lv.camion_id) : null;
    const poidsVideT = camion ? (camion.poids_vide_kg || 0) / 1000 : 0;
    let chargementT = 0;
    let partiel = false;
    let nonComptees = 0;
    for (const t of tours) {
      for (const l of d.tour_lignes.filter((x) => String(x.tour_id) === String(t.id))) {
        const art = byId(d.articles, l.article_id);
        if (!l.quantite) continue;
        if (l.unite === "t") chargementT += l.quantite;
        else if (l.unite === "m3" && art && art.densite_t_m3) chargementT += l.quantite * art.densite_t_m3;
        else if (l.unite === "unite" && art && art.poids_unitaire_t) chargementT += l.quantite * art.poids_unitaire_t;
        else { partiel = true; nonComptees++; }
      }
    }
    const masseTotaleT = Math.round((poidsVideT + chargementT) * 1000) / 1000;
    const ptacT = camion ? (camion.ptac_kg || 0) / 1000 : null;
    const ratio = ptacT ? masseTotaleT / ptacT : null;
    const gauge = ratio == null ? "ok" : ratio >= 1.05 ? "danger" : ratio >= 1.0 ? "warn" : "ok";
    return {
      poids_vide_t: poidsVideT, chargement_t: chargementT, masse_totale_t: masseTotaleT,
      ptac_t: ptacT, ratio, gauge, poids_partiel: partiel, lignes_non_comptees: nonComptees,
    };
  }
  return live.rpcLvPoids(lvId);
}

export async function rpcPrefill(chauffeurId: IdLike): Promise<Prefill> {
  if (DEMO) {
    const d = db();
    const ch = byId(d.chauffeurs, chauffeurId);
    const lastLv = d.lettres_voiture
      .filter((lv) => String(lv.chauffeur_id) === String(chauffeurId) && !lv.deleted_at)
      .sort((a, b) => (a.date_etablissement < b.date_etablissement ? 1 : -1))[0];
    return {
      camion_id: ch ? ch.camion_id : null,
      client_id: lastLv ? lastLv.client_id : null,
      projet_id: lastLv ? lastLv.projet_id : null,
      contact_id: lastLv ? lastLv.contact_id : null,
      lv_id: lastLv && lastLv.statut !== "signee" ? lastLv.id : null,
    };
  }
  return live.rpcPrefill(chauffeurId);
}

export async function rpcSitesPour(chauffeurId: IdLike, clientId?: IdLike | null): Promise<SitePour[]> {
  if (DEMO) {
    const sites = db().sites.filter((s) => s.statut === "actif" && (!clientId || !s.client_id || String(s.client_id) === String(clientId)));
    return sites.map((s, i) => ({ id: s.id, nom: s.nom, adresse: s.adresse, source: s.client_id ? 2 : 3, rang: i + 1 }));
  }
  return live.rpcSitesPour(chauffeurId, clientId);
}

type TourSide = "chargement" | "dechargement";
/** Équivalent typé de `t[side + "_adresse"]`, `t[side + "_lat"]`, `t[side + "_lon"]`. */
function tourAdresse(t: Tour, side: TourSide) {
  return side === "chargement"
    ? { adresse: t.chargement_adresse, lat: t.chargement_lat, lon: t.chargement_lon, siteId: t.site_chargement_id }
    : { adresse: t.dechargement_adresse, lat: t.dechargement_lat, lon: t.dechargement_lon, siteId: t.site_dechargement_id };
}

export async function rpcAdressesChantier(clientId?: IdLike | null): Promise<AdresseChantier[]> {
  if (DEMO) {
    const d = db();
    const tours = (d.tours || []).filter((t) => !t.deleted_at);
    const lvById = new Map((d.lettres_voiture || []).map((l) => [l.id, l]));
    const usages: AdresseChantier[] = [];
    for (const t of tours) {
      const lv: Partial<LettreVoiture> = lvById.get(t.lv_id) || {};
      for (const side of ["chargement", "dechargement"] as const) {
        const { adresse: adr, lat, lon } = tourAdresse(t, side);
        if (adr) usages.push({ adresse: adr, lat, lon, client_id: lv.client_id, derniere: t.created_at || new Date().toISOString(), nb: 1 });
      }
    }
    return usages;
  }
  return live.rpcAdressesChantier(clientId);
}

// beta.34 : lignes du dernier tour partant d'un lieu de chargement (site OU adresse).
export async function rpcDernierChargementLignes(
  siteId: IdLike | null | undefined,
  adresse: string | null | undefined,
  excludeTourId: IdLike | null | undefined,
): Promise<DernierChargementLigne[]> {
  if (DEMO) {
    const d = db();
    const norm = (s: unknown) => String(s == null ? "" : s).trim().toLowerCase();
    const lvById = new Map((d.lettres_voiture || []).map((l) => [l.id, l]));
    // beta.38 : un chargement = l'aller d'un tour partant de ce lieu (lignes 'aller')
    // OU le retour d'un tour (avec_retour) dont le déchargement est ce lieu (lignes
    // 'retour'). Même tri que la RPC 0036 (retour après l'aller du même tour).
    const at = (t: Tour, side: TourSide) => {
      const lieu = tourAdresse(t, side);
      return (siteId != null && String(lieu.siteId) === String(siteId))
        || (adresse && lieu.adresse && norm(lieu.adresse) === norm(adresse));
    };
    const candidats: { t: Tour; sens: "aller" | "retour"; rang: number }[] = [];
    for (const t of d.tours || []) {
      if (t.deleted_at) continue;
      if (excludeTourId != null && String(t.id) === String(excludeTourId)) continue;
      const lv = lvById.get(t.lv_id);
      if (!lv || lv.deleted_at) continue;
      if (at(t, "chargement")) candidats.push({ t, sens: "aller", rang: 0 });
      if (t.avec_retour && at(t, "dechargement")) candidats.push({ t, sens: "retour", rang: 1 });
    }
    candidats.sort(({ t: a, rang: ra }, { t: b, rang: rb }) => {
      const la: Partial<LettreVoiture> = lvById.get(a.lv_id) || {}, lb: Partial<LettreVoiture> = lvById.get(b.lv_id) || {};
      const da = String(la.date_etablissement || ""), dbDate = String(lb.date_etablissement || "");
      if (da !== dbDate) return dbDate.localeCompare(da);
      const ca = String(la.created_at || ""), cb = String(lb.created_at || "");
      if (ca !== cb) return cb.localeCompare(ca);
      return (b.ordre || 0) - (a.ordre || 0) || (b.id || 0) - (a.id || 0) || rb - ra;
    });
    const cible = candidats[0];
    if (!cible) return [];
    const artById = new Map((d.articles || []).map((a) => [a.id, a]));
    return (d.tour_lignes || [])
      .filter((l) => String(l.tour_id) === String(cible.t.id) && (l.sens === "retour" ? "retour" : "aller") === cible.sens
        && (l.article_id != null || l.quantite != null))
      .sort((a, b) => (a.id || 0) - (b.id || 0))
      .map((l) => ({
        article_id: l.article_id != null ? l.article_id : null,
        article_nom: (l.article_id != null ? artById.get(l.article_id) : undefined)?.nom || null,
        quantite: l.quantite != null ? l.quantite : null,
        unite: l.unite || null,
      }));
  }
  return live.rpcDernierChargementLignes(siteId, adresse, excludeTourId);
}

/**
 * Règle des articles (Manu 09/12/2026) : articles, quantité et unité du DERNIER aller vers ce lieu de
 * DÉCHARGEMENT (jamais les photos), sur les lettres visibles de l'utilisateur
 * (non mutualisé), lettres supprimées ou annulées exclues.
 */
export async function dernierAllerVersLignes(
  siteId: IdLike | null | undefined,
  adresse: string | null | undefined,
  excludeTourId: IdLike | null | undefined,
): Promise<DernierChargementLigne[]> {
  if (DEMO) {
    const d = db();
    const norm = (x: unknown) => String(x == null ? "" : x).trim().toLowerCase();
    const lvById = new Map((d.lettres_voiture || []).map((l) => [l.id, l]));
    const candidats = (d.tours || []).filter((t) => {
      if (t.deleted_at || (excludeTourId != null && String(t.id) === String(excludeTourId))) return false;
      const lv = lvById.get(t.lv_id);
      if (!lv || lv.deleted_at || lv.statut === "annulee") return false;
      const lieu = tourAdresse(t, "dechargement");
      return (siteId != null && String(lieu.siteId) === String(siteId)) || (!!adresse && !!lieu.adresse && norm(lieu.adresse) === norm(adresse));
    });
    candidats.sort((a, b) => {
      const la: Partial<LettreVoiture> = lvById.get(a.lv_id) || {}, lb: Partial<LettreVoiture> = lvById.get(b.lv_id) || {};
      return String(lb.date_etablissement || "").localeCompare(String(la.date_etablissement || "")) || String(lb.created_at || "").localeCompare(String(la.created_at || "")) || (b.ordre || 0) - (a.ordre || 0) || (b.id || 0) - (a.id || 0);
    });
    const cible = candidats[0];
    if (!cible) return [];
    const artById = new Map((d.articles || []).map((a) => [a.id, a]));
    return (d.tour_lignes || [])
      .filter((l) => String(l.tour_id) === String(cible.id) && (l.sens ?? "aller") !== "retour" && l.article_id != null)
      .sort((a, b) => (a.id || 0) - (b.id || 0))
      .map((l) => ({ article_id: l.article_id ?? null, article_nom: artById.get(l.article_id!)?.nom || null, quantite: l.quantite ?? null, unite: l.unite || null }));
  }
  return live.dernierAllerVersLignes(siteId, adresse, excludeTourId);
}

export async function rpcSiteDoublon(lat: number, lon: number, rayonM = 100.0): Promise<SiteDoublonProche[]> {
  if (DEMO) {
    return db().sites
      .filter((s): s is Site & { lat: number; lon: number } => s.lat != null && s.lon != null)
      .map((s) => ({ id: s.id, nom: s.nom, distance_m: haversine(lat, lon, s.lat, s.lon) }))
      .filter((s) => s.distance_m <= rayonM);
  }
  return live.rpcSiteDoublon(lat, lon, rayonM);
}
function haversine(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const toRad = (x: number) => (x * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export async function rpcLvUndo(lvId: IdLike): Promise<JsonObject> {
  if (DEMO) return { undone: false, reason: "demo" };
  return live.rpcLvUndo(lvId);
}
export async function rpcSetDerniereUnite(chauffeurId: IdLike, articleId: IdLike, unite: string): Promise<void> {
  if (DEMO) return;
  return live.rpcSetDerniereUnite(chauffeurId, articleId, unite);
}

export function todayIso(): string {
  return seed.todayIso();
}

/* ---------------------------------------------- Chantier numérotation (0039-0043) */
const demoAvecTours = (lvId: IdLike) => db().tours.some((t) => String(t.lv_id) === String(lvId) && !t.deleted_at);

/** api.ouvrir_bon (0039, règle 0056) : bon en cours le plus ancien du chauffeur, numéroté, sinon nouveau bon. */
export async function rpcOuvrirBon(chauffeurId: IdLike | null, nouvelle = false): Promise<BonOuvert> {
  if (DEMO) {
    const d = db();
    const today = todayIso();
    const ch = String(chauffeurId);
    const miens = d.lettres_voiture.filter((lv) => String(lv.chauffeur_id) === ch && !lv.deleted_at).sort(byDateThenIdDesc);
    let lv: LettreVoiture | undefined;
    let source: BonOuvert["source"] | null = null;
    if (!nouvelle) {
      // 0056 (Manu 11/12/2026) : bon en cours le plus ancien (hors préparés), quelle que
      // soit sa date, avec ou sans tour.
      lv = miens
        .filter((x) => x.statut === "en_cours" && !x.preparee)
        .sort((a, b) => String(a.created_at ?? "").localeCompare(String(b.created_at ?? "")) || Number(a.id) - Number(b.id))[0];
      if (lv) source = demoAvecTours(lv.id) ? "en_cours" : "vierge";
    } else {
      // Raccourci des TESTS seulement (« nouvelle », plus atteignable dans l'appli depuis le
      // 09/12/2026) : comportement d'avant (un seul bon vierge). Le serveur (0056) l'ignore.
      lv = miens.find((x) => x.statut === "en_cours" && !x.preparee && !demoAvecTours(x.id));
      if (lv) source = "vierge";
    }
    if (!source) {
      const last = miens.find((x) => x.statut !== "annulee");
      const camion = d.chauffeurs.find((c) => String(c.id) === ch)?.camion_id ?? null;
      const heures = await rpcDernieresHeures(ch);
      const created = await createLv({
        date_etablissement: today, chauffeur_id: Number(ch), owner_email: seed.DEMO_PROFILE.email,
        camion_id: last?.camion_id ?? camion, client_id: last?.client_id ?? null, projet_id: last?.projet_id ?? null,
        contact_id: last?.contact_id ?? null, statut: "en_cours", heures,
      } as Partial<LettreVoiture>);
      lv = byId(d.lettres_voiture, created.id) ?? created;
      source = "nouveau";
      // Projets du dernier bon, seulement ceux de son client (projets attachés au client).
      if (last && last.client_id != null) {
        d.lv_projets = d.lv_projets || [];
        for (const lp of d.lv_projets.filter((r) => String(r.lv_id) === String(last.id))) {
          const pr = d.projets.find((p) => String(p.id) === String(lp.projet_id));
          if (pr && String(pr.client_id) === String(last.client_id)) d.lv_projets.push({ lv_id: created.id, projet_id: lp.projet_id });
        }
      }
    }
    if (lv && !lv.numero) lv.numero = "KER-0" + (3000 + Number(lv.id));
    return { ...(lv as LettreVoiture), source };
  }
  void nouvelle; // ignoré par le serveur depuis 0056
  if (chauffeurId == null) return live.rpcOuvrirBon(chauffeurId, false);
  return bonLocal.ouvrirBon(Number(chauffeurId)) as Promise<BonOuvert>;
}

/** api.lv_terminer (0040, « Valider » depuis 0056) : saisie close, statut « à signer », rien envoyé. */
export async function rpcLvTerminer(lvId: IdLike): Promise<JsonObject> {
  if (DEMO) {
    const lv = byId(db().lettres_voiture, lvId);
    if (!lv) throw new Error("Lettre introuvable");
    if (lv.statut !== "en_cours" && lv.statut !== "preparee") throw new Error("Seule une lettre en cours peut être validée");
    // 0056 : client et date obligatoires pour valider (contact et tours facultatifs).
    if (lv.client_id == null) throw Object.assign(new Error("Client obligatoire pour valider le bon"), { code: "23514" });
    if (!lv.date_etablissement) throw Object.assign(new Error("Date obligatoire pour valider le bon"), { code: "23514" });
    // 0044 (Manu 08/12/2026) : un bon sans tour se termine aussi (journée en régie).
    lv.statut = "a_signer";
    return { lv_id: lvId, numero: lv.numero, statut: "a_signer" };
  }
  // « Valider » possible sans réseau (Manu 13/12/2026) : au journal, envoyé avant le bon suivant.
  return bonLocal.valider(Number(lvId)) as unknown as Promise<JsonObject>;
}

/** api.lv_rouvrir (0040) : « à signer » -> en cours, si aucune signature engagée. */
export async function rpcLvRouvrir(lvId: IdLike): Promise<JsonObject> {
  if (DEMO) {
    const lv = byId(db().lettres_voiture, lvId);
    if (!lv) throw new Error("Lettre introuvable");
    if (lv.statut !== "a_signer") throw new Error("Seule une lettre à signer peut être rouverte");
    if (lv.documenso_document_id != null || lv.signature_job_state) throw new Error("Signature engagée");
    lv.statut = "en_cours";
    return { lv_id: lvId, numero: lv.numero, statut: "en_cours" };
  }
  return live.rpcLvRouvrir(lvId);
}

/** « Pas un doublon » (0042, bureau). */
export async function rpcDoublonEcarter(type: "client" | "site", idA: IdLike, idB: IdLike): Promise<void> {
  if (DEMO) {
    const d = db();
    const [x, y] = [Number(idA), Number(idB)].sort((m, n) => m - n);
    d.doublons_ecartes = d.doublons_ecartes || [];
    if (!demoEcartee(type, x, y)) d.doublons_ecartes.unshift({ type, id_min: x, id_max: y, par: seed.DEMO_PROFILE.email, created_at: new Date().toISOString() });
    return;
  }
  return live.rpcDoublonEcarter(type, idA, idB);
}
export async function rpcDoublonRetablir(type: "client" | "site", idA: IdLike, idB: IdLike): Promise<void> {
  if (DEMO) {
    const d = db();
    const [x, y] = [Number(idA), Number(idB)].sort((m, n) => m - n);
    d.doublons_ecartes = (d.doublons_ecartes || []).filter((e) => !(e.type === type && Number(e.id_min) === x && Number(e.id_max) === y));
    return;
  }
  return live.rpcDoublonRetablir(type, idA, idB);
}
export async function listDoublonsEcartes(type: "client" | "site"): Promise<DoublonEcarte[]> {
  if (DEMO) {
    const d = db();
    const nom = (id: IdLike) =>
      type === "client"
        ? d.clients.find((c) => String(c.id) === String(id))?.raison_sociale ?? null
        : d.sites.find((x) => String(x.id) === String(id))?.nom ?? null;
    return (d.doublons_ecartes || []).filter((e) => e.type === type).map((e) => ({ ...e, nom_min: nom(e.id_min), nom_max: nom(e.id_max) }));
  }
  return live.listDoublonsEcartes(type);
}

/** Démo : comme bon.trg_ligne_memorise_unite (0043) - unité et quantité par
 *  chauffeur + article ; une quantité vide ne remplace la mémoire que si l'unité change. */
function demoMemoriserMesure(l: TourLigne) {
  if (!DEMO || l.article_id == null || !l.unite) return;
  const d = db();
  const tour = d.tours.find((t) => String(t.id) === String(l.tour_id));
  const ch = tour ? d.lettres_voiture.find((lv) => String(lv.id) === String(tour.lv_id))?.chauffeur_id : null;
  if (ch == null) return;
  d.mesures = d.mesures || {};
  const k = `${ch}:${l.article_id}`;
  const prev = d.mesures[k];
  const quantite = l.quantite != null ? l.quantite : prev && prev.unite === l.unite ? prev.quantite : null;
  d.mesures[k] = { chauffeur_id: String(ch), article_id: l.article_id, unite: l.unite, quantite, updated_at: new Date().toISOString() };
}

/** Dernière mesure (0043) : unité + quantité par article, pour le chauffeur. */
export async function rpcDernieresMesures(chauffeurId: IdLike): Promise<DerniereMesure[]> {
  if (DEMO) {
    return Object.values(db().mesures || {})
      .filter((m) => m.chauffeur_id === String(chauffeurId))
      .map(({ chauffeur_id: _c, ...m }) => m);
  }
  return live.rpcDernieresMesures(chauffeurId);
}

/* ------------------------------------- Partage des documents (0047, 09/12/2026) == */
export interface PartageCree { id: number; jeton: string; lien: string; expire_le: string }
export interface PartageJournal { evenement: "creation" | "ouverture" | "mail" | "arret"; le: string; destinataire?: string | null; par?: string | null }
export interface PartageResume {
  id: number; cree_le: string; expire_le: string; arrete_le: string | null; ouvertures: number;
  nb_documents: number; actif: boolean; journal: PartageJournal[];
}
const demoPartages: (PartageResume & { jeton: string; doc_ids: string[] })[] = [];
const demoLien = (jeton: string) => `${location.origin}/partage.html?demo=1#${jeton}`;

export async function creerPartage(docIds: string[], chauffeurId: IdLike | null = null): Promise<PartageCree> {
  if (DEMO) {
    const jeton = Array.from(crypto.getRandomValues(new Uint8Array(43)), (b) => "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"[b % 64]).join("");
    const now = new Date();
    const p = { id: demoPartages.length + 1, cree_le: now.toISOString(), expire_le: new Date(now.getTime() + 3600_000).toISOString(), arrete_le: null, ouvertures: 0, nb_documents: docIds.length, actif: true, journal: [{ evenement: "creation" as const, le: now.toISOString(), par: "Amine Cherif" }], jeton, doc_ids: docIds };
    demoPartages.unshift(p);
    void chauffeurId;
    return { id: p.id, jeton, lien: demoLien(jeton), expire_le: p.expire_le };
  }
  return (await live.workerPartage("/creer", { doc_ids: docIds, ...(chauffeurId != null ? { chauffeur_id: chauffeurId } : {}) })) as unknown as PartageCree;
}
export async function arreterPartage(id: number): Promise<void> {
  if (DEMO) {
    const p = demoPartages.find((x) => x.id === id);
    if (p && p.actif) Object.assign(p, { actif: false, arrete_le: new Date().toISOString(), journal: [...p.journal, { evenement: "arret", le: new Date().toISOString() }] });
    return;
  }
  await live.workerPartage("/arreter", { id });
}
export async function envoyerPartageMail(id: number, jeton: string, destinataire: string): Promise<{ restants: number }> {
  if (DEMO) {
    const p = demoPartages.find((x) => x.id === id)!;
    if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(destinataire)) throw new Error("Adresse e-mail invalide.");
    const n = p.journal.filter((j) => j.evenement === "mail").length;
    if (n >= 5) throw new Error("Limite de 5 envois atteinte pour ce partage.");
    p.journal = [...p.journal, { evenement: "mail", le: new Date().toISOString(), destinataire, par: "Amine Cherif" }];
    return { restants: 4 - n };
  }
  return (await live.workerPartage("/mail", { id, jeton, destinataire })) as unknown as { restants: number };
}
export async function listePartages(chauffeurId: IdLike | null = null): Promise<PartageResume[]> {
  if (DEMO) return demoPartages.map(({ jeton: _j, doc_ids: _d, ...p }) => ({ ...p }));
  const r = await live.workerPartage(chauffeurId != null ? `/liste?chauffeur_id=${chauffeurId}` : "/liste");
  return (r.partages as unknown as PartageResume[]) ?? [];
}

/** Compteurs d'usage par client (0050) ; démo : calculés sur les données de démo, mêmes règles. */
export async function usagesHabituels(chauffeurId: IdLike | null): Promise<UsageHabituel[]> {
  if (!DEMO) return live.usagesHabituels(chauffeurId);
  const d = db();
  const ref = chauffeurId ?? seed.DEMO_CHAUFFEUR?.id ?? null;
  const cpt = new Map<string, UsageHabituel>();
  const add = (client_id: IdLike, type: UsageHabituel["type"], ref_id: IdLike, chauffeur: unknown) => {
    const k = `${client_id}|${type}|${ref_id}`;
    const u = cpt.get(k) ?? { client_id: Number(client_id), type, ref_id: Number(ref_id), nb_chauffeur: 0, nb_tous: 0 };
    u.nb_tous += 1;
    if (ref != null && String(chauffeur) === String(ref)) u.nb_chauffeur += 1;
    cpt.set(k, u);
  };
  const lvs = (d.lettres_voiture || []).filter((l) => !l.deleted_at && l.statut !== "annulee" && l.client_id != null);
  const lvIds = new Map(lvs.map((l) => [String(l.id), l]));
  for (const t of d.tours || []) {
    const l = lvIds.get(String(t.lv_id));
    if (!l || t.deleted_at) continue;
    if (t.site_chargement_id != null) add(l.client_id!, "chargement", t.site_chargement_id, l.chauffeur_id);
    if (t.site_dechargement_id != null) add(l.client_id!, "dechargement", t.site_dechargement_id, l.chauffeur_id);
  }
  for (const l of lvs) {
    add(l.client_id!, "client", l.client_id!, l.chauffeur_id);
    if (l.contact_id != null) add(l.client_id!, "contact", l.contact_id, l.chauffeur_id);
    if (l.projet_id != null) add(l.client_id!, "projet", l.projet_id, l.chauffeur_id);
  }
  return [...cpt.values()];
}

/**
 * Lieu de chargement du premier tour d'une lettre neuve (Manu 09/12/2026 : « ni le dernier site
 * de chargement ») : celui du dernier tour de la DERNIÈRE lettre du chauffeur (règle « dernière
 * lettre du chauffeur », front/ ne le faisait pas). Lettres annulées ou supprimées exclues.
 */
export async function dernierChargementChauffeur(chauffeurId: IdLike, excludeLvId: IdLike | null): Promise<Partial<Tour> | null> {
  const champs = (t: Partial<Tour>): Partial<Tour> | null =>
    t.site_chargement_id != null || t.chargement_adresse
      ? { site_chargement_id: t.site_chargement_id ?? null, chargement_adresse: t.chargement_adresse ?? null, chargement_lat: t.chargement_lat ?? null, chargement_lon: t.chargement_lon ?? null }
      : null;
  if (DEMO) {
    const d = db();
    const lvs = (d.lettres_voiture || [])
      .filter((l) => String(l.chauffeur_id) === String(chauffeurId) && !l.deleted_at && l.statut !== "annulee" && (excludeLvId == null || String(l.id) !== String(excludeLvId)))
      .sort((a, b) => String(b.date_etablissement || "").localeCompare(String(a.date_etablissement || "")) || String(b.created_at || "").localeCompare(String(a.created_at || "")));
    for (const lv of lvs) {
      const t = (d.tours || []).filter((x) => String(x.lv_id) === String(lv.id) && !x.deleted_at).sort((a, b) => (b.ordre || 0) - (a.ordre || 0))[0];
      const c = t ? champs(t) : null;
      if (c) return c;
    }
    return null;
  }
  return live.dernierChargementChauffeur(chauffeurId, excludeLvId);
}
