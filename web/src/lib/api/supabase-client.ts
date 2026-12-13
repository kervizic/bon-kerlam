import { cleSessionDefinitive, recupererAncienneSession } from "@/lib/session-recuperation";
/* supabase-client.ts - portage TypeScript de front/assets/supabase-client.js
 * (client Supabase configuré + helpers d'accès aux données), logique inchangée.
 *
 * Différences imposées par le passage au bundle :
 * - `window.supabase.createClient` (UMD vendorisé) devient l'import ES de
 *   @supabase/supabase-js (même version 2.119.0) : il est donc toujours
 *   disponible, le console.error « vendor indisponible » n'a plus lieu d'être ;
 * - le client n'est PAS créé en mode démo (`?demo=1`) : `sb` vaut null, aucun
 *   appel réseau (front/ le créait puis l'ignorait dans data.js) ;
 * - `auth.storageKey` vient de STORAGE (clé de session distincte de la bêta
 *   pendant la phase de test, cf. storage-keys.ts).
 *
 * Le client se connecte sur le schéma PostgREST "api" (vues security_invoker +
 * RPC) décrit par supabase/migrations/0005_api.sql. La RLS réelle vit dans le
 * schéma "bon" (0004_rls.sql) et s'applique via ces vues.
 */

import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import type { AuthChangeEvent, Session } from "@supabase/supabase-js";
import { isDemoMode } from "@/lib/demo";
import { photoPaths, rowOf, isDuplicate } from "@/lib/logic/photo-queue";
import { envoyerOriginal } from "@/lib/logic/originaux";
import { STORAGE } from "@/lib/storage-keys";
import { readConfig } from "./config";
import type {
  DocumentPartage,
  DocumentPartageAlbum,
  DocumentPartageEnvoi,
  DocumentPartageFichier,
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
  LvSupprimerLotResult,
  Materiel,
  PhotoUploadItem,
  Prefill,
  Prestation,
  Profil,
  Projet,
  Reglage,
  Site,
  SiteDoublonProche,
  SitePour,
  SiteSociete,
  Tour,
  TourLigne,
  Utilisateur,
} from "./types";

import type { UsageHabituel } from "@/lib/logic/usages";

const cfg = readConfig();

function createBonClient() {
  const cleDefinitive = STORAGE.supabaseAuth ?? cleSessionDefinitive(cfg.API_URL ?? "");
  recupererAncienneSession(cleDefinitive);
  return createSupabaseClient(cfg.API_URL ?? "", cfg.ANON_KEY ?? "", {
    db: { schema: "api" },
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storageKey: STORAGE.supabaseAuth ?? undefined,
    },
  });
}

export type BonSupabaseClient = ReturnType<typeof createBonClient>;

export const sb: BonSupabaseClient | null = isDemoMode() ? null : createBonClient();

function requireClient(): BonSupabaseClient {
  if (!sb) throw new Error("Client Supabase non initialisé (config.js manquant ou invalide).");
  return sb;
}

// ----------------------------------------------------------------- Auth -----

export async function getSession(): Promise<Session | null> {
  const { data, error } = await requireClient().auth.getSession();
  if (error) throw error;
  return data.session;
}

/**
 * Clé de stockage réellement utilisée par supabase-js pour la session. En production elle vaut
 * « undefined » (storageKey undefined explicite ci-dessus, qui remplace la clé par défaut) : ne
 * pas la changer sans migrer les sessions (sinon tout le monde est déconnecté).
 */
export function cleSession(): string | null {
  if (!sb) return null;
  // Le stockage convertit la clé en texte (undefined -> « undefined ») : même conversion ici.
  return String((sb.auth as unknown as { storageKey?: unknown }).storageKey);
}

export function onAuthStateChange(callback: (event: AuthChangeEvent, session: Session | null) => void) {
  return requireClient().auth.onAuthStateChange(callback);
}

export async function signInWithGoogle() {
  return requireClient().auth.signInWithOAuth({
    provider: "google",
    // Retour sur la base de l'appli (/react/ pendant la phase de test, / ensuite).
    options: { redirectTo: window.location.origin + import.meta.env.BASE_URL },
  });
}

export async function signOut() {
  // beta.32 : scope local -> ne déconnecte QUE cet appareil (les autres sessions et
  // les passkeys Face ID restent valides). Évite aussi de révoquer le refresh token
  // côté serveur (plus rapide, pas d'appel réseau bloquant).
  return requireClient().auth.signOut({ scope: "local" });
}

// Deuxième méthode de connexion : code à 6 chiffres envoyé par e-mail (OTP).
// `shouldCreateUser: true` autorise la création du compte auth au premier
// envoi ; l'autorisation réelle reste pilotée par la liste blanche
// bon.utilisateurs (cf. getProfil) - un compte auth créé sans y figurer
// tombera sur l'écran "Accès non autorisé" comme avec Google.
export async function sendEmailOtp(email: string): Promise<void> {
  const { error } = await requireClient().auth.signInWithOtp({
    email,
    options: { shouldCreateUser: true },
  });
  if (error) throw error;
}

export async function verifyEmailOtp(email: string, code: string) {
  const { data, error } = await requireClient().auth.verifyOtp({
    email,
    token: code,
    type: "email",
  });
  if (error) throw error;
  return data; // { session, user }
}

// --------------------------------------------- Passkeys / Face ID (beta.27) --
// WebAuthn natif Supabase (GoTrue v2.190, supabase-js 2.119). Une passkey ne peut
// être enregistrée que par un utilisateur DÉJÀ connecté : elle n'ouvre jamais un
// compte hors liste blanche.

// Le navigateur gère-t-il WebAuthn (et de préférence un authentificateur de
// plateforme = Face ID / Touch ID / Windows Hello) ?
export function webauthnSupported(): boolean {
  return typeof window !== "undefined" &&
    typeof window.PublicKeyCredential === "function" &&
    !!(navigator.credentials && typeof navigator.credentials.create === "function");
}

// Y a-t-il un authentificateur de plateforme (Face ID / Touch ID) disponible ?
export async function platformAuthenticatorAvailable(): Promise<boolean> {
  if (!webauthnSupported() || !window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable) {
    return false;
  }
  try {
    return await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

// Enregistre une passkey pour l'utilisateur connecté (cérémonie WebAuthn complète).
export async function registerPasskey() {
  const { data, error } = await requireClient().auth.registerPasskey();
  if (error) throw error;
  return data;
}

// Connexion par passkey (cérémonie complète -> session).
export async function signInWithPasskey() {
  const { data, error } = await requireClient().auth.signInWithPasskey();
  if (error) throw error;
  return data; // { session, user }
}

export async function listPasskeys() {
  const { data, error } = await requireClient().auth.passkey.list();
  if (error) throw error;
  return data || [];
}

export async function deletePasskey(passkeyId: string): Promise<void> {
  const { error } = await requireClient().auth.passkey.delete({ passkeyId });
  if (error) throw error;
}

// --------------------------------------------------------------- Profil -----

// api.profil : vide (aucune ligne) si l'e-mail connecté n'est pas sur la liste
// blanche bon.utilisateurs (actif=true, role<>'desactive'). C'est le signal
// utilisé par l'application pour afficher l'écran "Accès non autorisé".
export async function getProfil(): Promise<Profil | null> {
  const { data, error } = await requireClient().from("profil").select("*").maybeSingle();
  if (error) throw error;
  return data; // null => non autorisé
}

// --------------------------------------------------------- Lettres de voiture --

export async function getLvDuJour(chauffeurId: IdLike, date: string = todayIso()): Promise<LettreVoiture | null> {
  const { data, error } = await requireClient()
    .from("lettres_voiture")
    .select("*")
    .eq("chauffeur_id", chauffeurId)
    .eq("date_etablissement", date)
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function getLv(lvId: IdLike): Promise<LettreVoiture | null> {
  const { data, error } = await requireClient().from("lettres_voiture").select("*").eq("id", lvId).maybeSingle();
  if (error) throw error;
  return data;
}

export async function createLv(fields: Partial<LettreVoiture>): Promise<LettreVoiture> {
  const { data, error } = await requireClient().from("lettres_voiture").insert(fields).select().single();
  if (error) throw error;
  return data;
}

export async function updateLv(lvId: IdLike, patch: Partial<LettreVoiture>): Promise<LettreVoiture | null> {
  const { data, error } = await requireClient().from("lettres_voiture").update(patch).eq("id", lvId).select().maybeSingle();
  if (error) throw error;
  return data;
}

// --------------------------------------------------------------------- Tours --

export async function getTours(lvId: IdLike): Promise<Tour[]> {
  const { data, error } = await requireClient()
    .from("tours")
    .select("*")
    .eq("lv_id", lvId)
    .is("deleted_at", null)
    .order("ordre", { ascending: true });
  if (error) throw error;
  return data || [];
}

export async function createTour(fields: Partial<Tour>): Promise<Tour> {
  const { data, error } = await requireClient().from("tours").insert(fields).select().single();
  if (error) throw error;
  return data;
}

export async function updateTour(tourId: IdLike, patch: Partial<Tour>): Promise<Tour | null> {
  const { data, error } = await requireClient().from("tours").update(patch).eq("id", tourId).select().maybeSingle();
  if (error) throw error;
  return data;
}

export async function deleteTour(tourId: IdLike): Promise<void> {
  const { error } = await requireClient().from("tours").update({ deleted_at: new Date().toISOString() }).eq("id", tourId);
  if (error) throw error;
}

/** Création IDEMPOTENTE d'un tour (0057) : rejouée avec le même uid, elle rend le même tour. */
export async function creerTour(clientUid: string, champs: Record<string, unknown>): Promise<Tour> {
  const { data, error } = await requireClient().rpc("creer_tour", { p_client_uid: clientUid, p_champs: champs });
  if (error) throw error;
  return data as Tour;
}

// ------------------------------------------------------------- Lignes d'article --

export async function getLignes(tourId: IdLike): Promise<TourLigne[]> {
  const { data, error } = await requireClient().from("tour_lignes").select("*").eq("tour_id", tourId).order("id", { ascending: true });
  if (error) throw error;
  return data || [];
}

export async function createLigne(fields: Partial<TourLigne>): Promise<TourLigne> {
  const { data, error } = await requireClient().from("tour_lignes").insert(fields).select().single();
  if (error) throw error;
  return data;
}

export async function updateLigne(ligneId: IdLike, patch: Partial<TourLigne>): Promise<TourLigne | null> {
  const { data, error } = await requireClient().from("tour_lignes").update(patch).eq("id", ligneId).select().maybeSingle();
  if (error) throw error;
  return data;
}

/** Création IDEMPOTENTE d'une ligne d'article (0057). */
export async function creerLigne(clientUid: string, champs: Record<string, unknown>): Promise<TourLigne> {
  const { data, error } = await requireClient().rpc("creer_ligne", { p_client_uid: clientUid, p_champs: champs });
  if (error) throw error;
  return data as TourLigne;
}

/** Saisie du téléphone refusée par le serveur (0057) : signalée pour que le bureau la voie. */
export async function signalerSaisieRefusee(lvId: IdLike | null, op: unknown, erreur: string): Promise<void> {
  const { error } = await requireClient().rpc("signaler_saisie_refusee", { p_lv_id: lvId, p_op: op, p_erreur: erreur });
  if (error) throw error;
}

/** Saisies du chauffeur refusées pour une lettre (bureau ; le chauffeur voit les siennes). */
export async function listSaisiesRefusees(lvId: IdLike): Promise<Array<{ id: number; op: unknown; erreur: string | null; created_at: string; owner_email: string }>> {
  const { data, error } = await requireClient().from("saisies_refusees").select("*").eq("lv_id", lvId).order("created_at", { ascending: true });
  if (error) throw error;
  return data || [];
}

export async function deleteLigne(ligneId: IdLike): Promise<void> {
  const { error } = await requireClient().from("tour_lignes").delete().eq("id", ligneId);
  if (error) throw error;
}

// ------------------------------------------------------------------ Référentiels --

/** Sites terminés (bureau : revoir et rouvrir ; api.sites expose tous les statuts, RLS select = membres). */
export async function listSitesTermines(): Promise<Site[]> {
  const { data, error } = await requireClient().from("sites").select("*").eq("statut", "termine").is("merged_into_id", null).order("nom");
  if (error) throw error;
  return data || [];
}

export async function listSites(): Promise<Site[]> {
  const { data, error } = await requireClient().from("sites").select("*").eq("statut", "actif").order("nom");
  if (error) throw error;
  return data || [];
}

export async function listArticles(): Promise<Article[]> {
  const { data, error } = await requireClient().from("articles").select("*").eq("actif", true).order("nom");
  if (error) throw error;
  return data || [];
}

export async function listCamions(): Promise<Camion[]> {
  const { data, error } = await requireClient().from("camions").select("*").eq("actif", true).order("immatriculation");
  if (error) throw error;
  return data || [];
}

export async function listClients(): Promise<Client[]> {
  const { data, error } = await requireClient().from("clients").select("*").eq("actif", true).order("raison_sociale");
  if (error) throw error;
  return data || [];
}

export async function listProjets(clientId?: IdLike | null): Promise<Projet[]> {
  let q = requireClient().from("projets").select("*").order("nom");
  if (clientId) q = q.eq("client_id", clientId);
  const { data, error } = await q;
  if (error) throw error;
  return data || [];
}

export async function listContacts(clientId?: IdLike | null): Promise<Contact[]> {
  let q = requireClient().from("contacts").select("*").order("nom");
  if (clientId) q = q.eq("client_id", clientId);
  const { data, error } = await q;
  if (error) throw error;
  return data || [];
}

// ---------------------------------------------------------- CRUD référentiels --
// Toutes ces fonctions suivent le même schéma : insert/update sur la vue `api.*`
// correspondante, qui applique la RLS du schéma `bon` (cf. 0004_rls.sql). Les
// écrans bureau les appellent via autosave champ-par-champ.

interface Crud<T> {
  create: (fields: Partial<T>) => Promise<T>;
  update: (id: IdLike, patch: Partial<T>) => Promise<T | null>;
}

function makeCrud<T>(table: string): Crud<T> {
  return {
    create: async (fields) => {
      const { data, error } = await requireClient().from(table).insert(fields as Record<string, unknown>).select().single();
      if (error) throw error;
      return data as T;
    },
    update: async (id, patch) => {
      const { data, error } = await requireClient().from(table).update(patch as Record<string, unknown>).eq("id", id).select().maybeSingle();
      if (error) throw error;
      return data as T | null;
    },
  };
}

const crudProjets = makeCrud<Projet>("projets");
export const createProjet = crudProjets.create;
export const updateProjet = crudProjets.update;

// beta.30 : liaison N-N lettre <-> projets (api.lv_projets). Lecture + (dé)liaison.
export async function listLvProjets(lvId: IdLike): Promise<IdLike[]> {
  const { data, error } = await requireClient().from("lv_projets").select("projet_id").eq("lv_id", lvId);
  if (error) throw error;
  return ((data || []) as { projet_id: IdLike }[]).map((r) => r.projet_id);
}
export async function linkLvProjet(lvId: IdLike, projetId: IdLike): Promise<void> {
  const { error } = await requireClient().from("lv_projets").upsert({ lv_id: lvId, projet_id: projetId }, { onConflict: "lv_id,projet_id" });
  if (error) throw error;
}
export async function unlinkLvProjet(lvId: IdLike, projetId: IdLike): Promise<void> {
  const { error } = await requireClient().from("lv_projets").delete().eq("lv_id", lvId).eq("projet_id", projetId);
  if (error) throw error;
}

const crudClients = makeCrud<Client>("clients");
export const createClient = crudClients.create;
export const updateClient = crudClients.update;

const crudContacts = makeCrud<Contact>("contacts");
export const createContact = crudContacts.create;
export const updateContact = crudContacts.update;
export async function deleteContact(id: IdLike): Promise<void> {
  const { error } = await requireClient().from("contacts").delete().eq("id", id);
  if (error) throw error;
}

const crudSites = makeCrud<Site>("sites");
export const createSite = crudSites.create;
export const updateSite = crudSites.update;

// ------------------------------------------------------ beta.22 : société -> adresses
export async function listClientAdresses(clientId?: IdLike | null): Promise<ClientAdresse[]> {
  let q = requireClient().from("client_adresses").select("*").eq("actif", true)
    .order("is_principale", { ascending: false }).order("libelle");
  if (clientId) q = q.eq("client_id", clientId);
  const { data, error } = await q;
  if (error) throw error;
  return data || [];
}
const crudClientAdresses = makeCrud<ClientAdresse>("client_adresses");
export const createClientAdresse = crudClientAdresses.create;
export const updateClientAdresse = crudClientAdresses.update;
export async function deleteClientAdresse(id: IdLike): Promise<void> {
  const { error } = await requireClient().from("client_adresses").delete().eq("id", id);
  if (error) throw error;
}

export async function listSiteSocietes(): Promise<SiteSociete[]> {
  const { data, error } = await requireClient().from("site_societes").select("*")
    .eq("actif", true).order("nom");
  if (error) throw error;
  return data || [];
}
const crudSiteSocietes = makeCrud<SiteSociete>("site_societes");
export const createSiteSociete = crudSiteSocietes.create;
export const updateSiteSociete = crudSiteSocietes.update;

// Fusion réversible (RPC SECURITY DEFINER) + détection de doublons.
export async function rpcFusionnerClients(gardeId: IdLike, fusionnesIds: IdLike[]): Promise<JsonObject> {
  const { data, error } = await requireClient().rpc("fusionner_clients",
    { p_garde: gardeId, p_fusionnes: fusionnesIds });
  if (error) throw error;
  return data;
}
export async function rpcFusionnerSites(gardeId: IdLike, fusionnesIds: IdLike[]): Promise<JsonObject> {
  const { data, error } = await requireClient().rpc("fusionner_sites",
    { p_garde: gardeId, p_fusionnes: fusionnesIds });
  if (error) throw error;
  return data;
}
export async function rpcFusionnerSiteSocietes(gardeId: IdLike, fusionnesIds: IdLike[]): Promise<JsonObject> {
  const { data, error } = await requireClient().rpc("fusionner_site_societes",
    { p_garde: gardeId, p_fusionnes: fusionnesIds });
  if (error) throw error;
  return data;
}
export async function rpcFusionAnnuler(fusionId: IdLike): Promise<JsonObject> {
  const { data, error } = await requireClient().rpc("fusion_annuler", { p_fusion_id: fusionId });
  if (error) throw error;
  return data;
}
export async function listDoublonsClients(): Promise<DoublonClient[]> {
  const { data, error } = await requireClient().from("doublons_clients").select("*");
  if (error) throw error;
  return data || [];
}
export async function listDoublonsSites(): Promise<DoublonSite[]> {
  const { data, error } = await requireClient().from("doublons_sites").select("*");
  if (error) throw error;
  return data || [];
}
export async function listFusions({ type, gardeId }: ListFusionsOptions = {}): Promise<Fusion[]> {
  let q = requireClient().from("fusions").select("*").is("annulee_at", null).order("id", { ascending: false });
  if (type) q = q.eq("type", type);
  if (gardeId) q = q.eq("garde_id", gardeId);
  const { data, error } = await q;
  if (error) throw error;
  return data || [];
}

const crudCamions = makeCrud<Camion>("camions");
export const createCamion = crudCamions.create;
export const updateCamion = crudCamions.update;

const crudChauffeurs = makeCrud<Chauffeur>("chauffeurs");
export const createChauffeur = crudChauffeurs.create;
export const updateChauffeur = crudChauffeurs.update;

export async function listChauffeurs(): Promise<Chauffeur[]> {
  const { data, error } = await requireClient().from("chauffeurs").select("*").order("nom");
  if (error) throw error;
  return data || [];
}

const crudArticles = makeCrud<Article>("articles");
export const createArticle = crudArticles.create;
export const updateArticle = crudArticles.update;

export async function listArticlesAll(): Promise<Article[]> {
  // Variante de listArticles() sans filtre actif=true : utile pour l'écran
  // bureau "Articles" qui doit aussi pouvoir réactiver un article désactivé.
  const { data, error } = await requireClient().from("articles").select("*").order("nom");
  if (error) throw error;
  return data || [];
}

// ------------------------------------------------------- Prestations (H) --
// Catalogue commun bon.prestations (comme les articles) + matériels + lignes de
// prestation d'une lettre (bon.lv_prestations, rattachées directement à la LV).

export async function listPrestations(): Promise<Prestation[]> {
  const { data, error } = await requireClient().from("prestations").select("*").eq("actif", true).order("libelle");
  if (error) throw error;
  return data || [];
}
export async function listPrestationsAll(): Promise<Prestation[]> {
  const { data, error } = await requireClient().from("prestations").select("*").order("libelle");
  if (error) throw error;
  return data || [];
}
const crudPrestations = makeCrud<Prestation>("prestations");
export const createPrestation = crudPrestations.create;
export const updatePrestation = crudPrestations.update;

export async function listMateriels(): Promise<Materiel[]> {
  const { data, error } = await requireClient().from("materiels").select("*").eq("actif", true).order("libelle");
  if (error) throw error;
  return data || [];
}

export async function getPrestationsLv(lvId: IdLike): Promise<LvPrestation[]> {
  const { data, error } = await requireClient()
    .from("lv_prestations")
    .select("*")
    .eq("lv_id", lvId)
    .order("ordre", { ascending: true })
    .order("id", { ascending: true });
  if (error) throw error;
  return data || [];
}
export async function createPrestationLigne(fields: Partial<LvPrestation>): Promise<LvPrestation> {
  const { data, error } = await requireClient().from("lv_prestations").insert(fields).select().single();
  if (error) throw error;
  return data;
}
export async function updatePrestationLigne(id: IdLike, patch: Partial<LvPrestation>): Promise<LvPrestation | null> {
  const { data, error } = await requireClient().from("lv_prestations").update(patch).eq("id", id).select().maybeSingle();
  if (error) throw error;
  return data;
}
export async function deletePrestationLigne(id: IdLike): Promise<void> {
  const { error } = await requireClient().from("lv_prestations").delete().eq("id", id);
  if (error) throw error;
}

// Report automatique : première prestation de la dernière lettre du chauffeur.
export async function rpcDernierePrestation(chauffeurId: IdLike): Promise<DernierePrestation | null> {
  const { data, error } = await requireClient().rpc("derniere_prestation", { p_chauffeur_id: chauffeurId });
  if (error) throw error;
  return data; // { prestation_id, unite, quantite, materiel_id } ou null
}

export async function rpcDerniereQuantiteEstimee(chauffeurId: IdLike, clientId: IdLike): Promise<DerniereQuantiteEstimee | null> {
  const { data, error } = await requireClient().rpc("derniere_quantite_estimee",
    { p_chauffeur_id: chauffeurId, p_client_id: clientId });
  if (error) throw error;
  return data; // { quantite, unite } ou null
}

// Pas de fonction api.fusionner_article() exposée côté SQL (cf. migrations) :
// on signale clairement l'absence plutôt que de faire semblant. L'écran
// Articles affiche alors un stub bureau-only (cf. handleFusionArticle).
export async function rpcFusionnerArticle(): Promise<never> {
  throw new Error("RPC_ABSENTE");
}

export async function listUtilisateurs(): Promise<Utilisateur[]> {
  const { data, error } = await requireClient().from("utilisateurs").select("*").order("email");
  if (error) throw error;
  return data || [];
}
const crudUtilisateurs = makeCrud<Utilisateur>("utilisateurs");
export const createUtilisateur = crudUtilisateurs.create;
export const updateUtilisateur = crudUtilisateurs.update;
/** Annulation d'un compte tout juste créé (« Ajouter une personne » dont la fiche chauffeur échoue). */
export async function deleteUtilisateur(id: IdLike): Promise<void> {
  const { error } = await requireClient().from("utilisateurs").delete().eq("id", id);
  if (error) throw error;
}

export async function listReglages(): Promise<Reglage[]> {
  const { data, error } = await requireClient().from("reglages").select("*").order("cle");
  if (error) throw error;
  return data || [];
}
export async function upsertReglage(cle: string, valeur: string | null): Promise<Reglage | null> {
  const { data, error } = await requireClient().from("reglages").update({ valeur }).eq("cle", cle).select().maybeSingle();
  if (error) throw error;
  return data;
}

// Toutes les lettres de voiture (écran "LV"), et celles préparées par le bureau
// (écran "Planning" : preparee=true, pas encore de tour).
export async function listLettresVoiture({ query, date, statut }: ListLettresOptions = {}): Promise<LettreVoiture[]> {
  let q = requireClient().from("lettres_voiture").select("*").is("deleted_at", null);
  // Lettres annulées masquées des listes (numéro conservé en base, cf. 0017).
  if (statut) q = q.eq("statut", statut);
  else q = q.neq("statut", "annulee");
  if (date) q = q.eq("date_etablissement", date);
  q = q.order("date_etablissement", { ascending: false }).order("id", { ascending: false }).limit(200);
  const { data, error } = await q;
  if (error) throw error;
  let rows: LettreVoiture[] = data || [];
  if (query) {
    const needle = query.toLowerCase();
    rows = rows.filter((lv) =>
      (lv.numero || "").toLowerCase().includes(needle) ||
      (lv.expediteur || "").toLowerCase().includes(needle) ||
      (lv.destinataire || "").toLowerCase().includes(needle)
    );
  }
  return rows;
}

export async function listPlanningLv(): Promise<LettreVoiture[]> {
  const { data, error } = await requireClient()
    .from("lettres_voiture")
    .select("*")
    .eq("preparee", true)
    .is("deleted_at", null)
    .neq("statut", "annulee")
    .order("date_etablissement", { ascending: true });
  if (error) throw error;
  return data || [];
}

// Corbeille : lettres mises au rebut dans les 30 derniers jours (vue api.lv_corbeille).
export async function listCorbeille(): Promise<LettreVoiture[]> {
  const { data, error } = await requireClient()
    .from("lv_corbeille")
    .select("*")
    .order("deleted_at", { ascending: false });
  if (error) throw error;
  return data || [];
}

// Suppression / annulation (0017). Brouillon sans numéro -> corbeille ; lettre
// numérotée non signée -> statut « annulée » + motif ; lettre signée -> refus serveur.
export async function rpcLvSupprimer(lvId: IdLike, categorie?: string | null, motif?: string | null): Promise<JsonObject> {
  const { data, error } = await requireClient().rpc("lv_supprimer", {
    p_lv_id: lvId, p_categorie: categorie ?? null, p_motif: motif ?? null,
  });
  if (error) throw error;
  return data;
}

export async function rpcLvRestaurer(lvId: IdLike): Promise<JsonObject> {
  const { data, error } = await requireClient().rpc("lv_restaurer", { p_lv_id: lvId });
  if (error) throw error;
  return data;
}

// Suppression GROUPÉE d'une sélection (0021). Applique par lot : brouillon ->
// corbeille, numérotée non signée -> annulée, signée -> ignorée. Renvoie le
// récapitulatif { corbeille, annulee, ignore_signee, ignore_autre }.
export async function rpcLvSupprimerLot(lvIds: IdLike[], categorie?: string | null, motif?: string | null): Promise<LvSupprimerLotResult> {
  const { data, error } = await requireClient().rpc("lv_supprimer_lot", {
    p_lv_ids: lvIds, p_categorie: categorie ?? null, p_motif: motif ?? null,
  });
  if (error) throw error;
  return data;
}

// Mémoire des créneaux horaires : créneaux de la dernière lettre du chauffeur.
export async function rpcDernieresHeures(chauffeurId: IdLike): Promise<Creneau[] | null> {
  const { data, error } = await requireClient().rpc("dernieres_heures", { p_chauffeur_id: chauffeurId });
  if (error) throw error;
  return data || null;
}

// ------------------------------------------------ Photos de ligne (beta.35) --
// Bucket PRIVÉ ; lecture par URL signées courtes. L'envoi est idempotent (l'id de
// la photo est aussi son nom de fichier) : un doublon n'est pas une erreur.
const PHOTOS_BUCKET = "photos-lignes";

export async function listLignePhotos(lvId: IdLike): Promise<LignePhoto[]> {
  const { data, error } = await requireClient()
    .from("ligne_photos").select("*").eq("lv_id", lvId).order("taken_at", { ascending: true });
  if (error) throw error;
  return data || [];
}

export async function uploadLignePhoto(item: PhotoUploadItem): Promise<void> {
  const { path, thumbPath } = photoPaths(item.lvId, item.ligneId, item.id);
  const bucket = requireClient().storage.from(PHOTOS_BUCKET);
  const files: [string, Blob][] = [[path, item.blob], [thumbPath, item.thumb]];
  for (const [p, blob] of files) {
    const { error } = await bucket.upload(p, blob, { contentType: "image/jpeg", upsert: false, cacheControl: "31536000" });
    if (error && !isDuplicate(error)) throw error;
  }
  const { error } = await requireClient().from("ligne_photos").insert(rowOf(item));
  if (error && !isDuplicate(error)) throw error;
}

export async function deleteLignePhoto(id: string): Promise<void> {
  const { data, error } = await requireClient().from("ligne_photos").delete().eq("id", id).select("id");
  if (error) throw error;
  if (!data || !data.length) throw Object.assign(new Error("Suppression refusée."), { code: "42501" });
}

/** { chemin: URL signée } pour une liste de chemins (une seule requête). */
export async function signedUrlsLignePhotos(paths: string[], expiresInSec = 600): Promise<Record<string, string>> {
  if (!paths.length) return {};
  const { data, error } = await requireClient().storage.from(PHOTOS_BUCKET).createSignedUrls(paths, expiresInSec);
  if (error) throw error;
  const out: Record<string, string> = {};
  for (const r of data || []) if (r && r.signedUrl && !r.error && r.path) out[r.path] = r.signedUrl;
  return out;
}

// ------------------------------------------------ Mes documents (beta.36) --
// Bucket PRIVÉ dédié ; lecture par URL signées courtes (2 min). Visibles du seul
// propriétaire et de l'admin (RLS + policies storage, migration 0034).
const PERSO_DOCS_BUCKET = "documents-chauffeurs";

// beta.38.2 : documents d'un compte (ownerId) et / ou d'une fiche chauffeur sans compte
// (chauffeurId). « Mes documents » passe TOUJOURS son propre ownerId (l'admin voit tout
// par la RLS : sans filtre, ses documents se mélangeaient à ceux des chauffeurs).
export async function listDocumentsChauffeur(ownerId: IdLike | null = null, chauffeurId: IdLike | null = null): Promise<DocumentChauffeur[]> {
  let q = requireClient().from("documents_chauffeur").select("*");
  if (ownerId != null && chauffeurId != null) q = q.or(`owner_id.eq.${Number(ownerId)},chauffeur_id.eq.${Number(chauffeurId)}`);
  else if (ownerId != null) q = q.eq("owner_id", ownerId);
  else if (chauffeurId != null) q = q.eq("chauffeur_id", chauffeurId);
  const { data, error } = await q.order("created_at", { ascending: true });
  if (error) throw error;
  return data || [];
}

/** Envoi idempotent d'une opération de la file (ajout/modification/suppression). */
/** Colonnes de api.documents_chauffeur qu'une opération d'envoi peut écrire. */
const DOCUMENT_COLONNES = ["id", "owner_id", "chauffeur_id", "type", "libelle", "expiration", "recto_path", "verso_path"] as const;
export function documentRowPermis<T extends object>(row: T): Partial<T> {
  return Object.fromEntries(Object.entries(row).filter(([k]) => (DOCUMENT_COLONNES as readonly string[]).includes(k))) as Partial<T>;
}

export async function sendDocumentOp(op: DocumentOp): Promise<void> {
  const c = requireClient();
  if (op.kind === "original") {
    for (const [p, b] of Object.entries(op.files)) await envoyerOriginal(deposerOriginal, p, b);
    return;
  }
  if (op.kind === "delete") {
    const { error } = await c.from("documents_chauffeur").delete().eq("id", op.docId);
    if (error) throw error;
    return;
  }
  const bucket = c.storage.from(PERSO_DOCS_BUCKET);
  for (const [path, blob] of Object.entries(op.files || {})) {
    const { error } = await bucket.upload(path, blob, {
      contentType: blob.type || "image/jpeg", upsert: false, cacheControl: "31536000",
    });
    if (error && !isDuplicate(error)) throw error;
  }
  // Champs connus seulement (migration 0049) : un envoi en attente laissé par la bêta
  // peut encore porter « numero », colonne supprimée ; l'API le refuserait.
  const row = documentRowPermis(op.row);
  const { data, error } = await c.from("documents_chauffeur").update(row).eq("id", op.docId).select("id");
  if (error) throw error;
  if (data && data.length) return;
  const ins = await c.from("documents_chauffeur").insert(row);
  if (ins.error && !isDuplicate(ins.error)) throw ins.error;
}

/** Photo d'origine (0055) : dépôt seul, jamais d'écrasement ; aucune lecture possible par l'appli. */
const ORIGINAUX_BUCKET = "documents-originaux";
export async function deposerOriginal(path: string, blob: Blob): Promise<void> {
  const { error } = await requireClient().storage.from(ORIGINAUX_BUCKET).upload(path, blob, { contentType: "image/jpeg", upsert: false });
  if (error) throw error;
}

/** { chemin: URL signée } (une seule requête). */
export async function signedUrlsDocuments(paths: string[], expiresInSec = 120): Promise<Record<string, string>> {
  if (!paths.length) return {};
  const { data, error } = await requireClient().storage.from(PERSO_DOCS_BUCKET).createSignedUrls(paths, expiresInSec);
  if (error) throw error;
  const out: Record<string, string> = {};
  for (const r of data || []) if (r && r.signedUrl && !r.error && r.path) out[r.path] = r.signedUrl;
  return out;
}

// ------------------------------------ Documents d'entreprise et de clients (0052) --
// Lecture : tout compte actif ; écriture : bureau (RLS + policies storage, migration 0052).
const PARTAGES_BUCKET = "documents-entreprise";

export async function listDocumentsPartages(): Promise<DocumentPartageAlbum[]> {
  const c = requireClient();
  const [docs, fichiers] = await Promise.all([
    c.from("documents_partages").select("*").order("created_at", { ascending: true }),
    c.from("documents_partages_fichiers").select("*").order("ordre", { ascending: true }),
  ]);
  if (docs.error) throw docs.error;
  if (fichiers.error) throw fichiers.error;
  const par = new Map<string, DocumentPartageFichier[]>();
  for (const f of (fichiers.data || []) as DocumentPartageFichier[]) {
    if (!par.has(f.document_id)) par.set(f.document_id, []);
    par.get(f.document_id)!.push(f);
  }
  return ((docs.data || []) as DocumentPartage[]).map((d) => ({ ...d, fichiers: par.get(d.id) ?? [] }));
}

/** Colonnes écrites (client_effectif_id est calculé par la vue). */
const PARTAGE_COLONNES = ["id", "portee", "client_id", "chauffeur_id", "type", "libelle", "date_document", "expiration"] as const;

export async function enregistrerDocumentPartage(envoi: DocumentPartageEnvoi): Promise<void> {
  const c = requireClient();
  const bucket = c.storage.from(PARTAGES_BUCKET);
  // 1. Fichiers d'abord (un échec ne laisse pas de ligne sans fichier).
  for (const n of envoi.nouveaux)
    for (const [path, blob] of Object.entries(n.blobs)) {
      const { error } = await bucket.upload(path, blob, { contentType: blob.type || "image/jpeg", upsert: false, cacheControl: "31536000" });
      if (error && !isDuplicate(error)) throw error;
    }
  // 2. Document (création ou modification).
  const row = Object.fromEntries(Object.entries(envoi.doc).filter(([k]) => (PARTAGE_COLONNES as readonly string[]).includes(k)));
  const up = await c.from("documents_partages").update(row).eq("id", envoi.doc.id).select("id");
  if (up.error) throw up.error;
  if (!up.data?.length) {
    const ins = await c.from("documents_partages").insert(row);
    if (ins.error && !isDuplicate(ins.error)) throw ins.error;
  }
  // 3. Album : retraits, ajouts, ordre.
  if (envoi.retires.length) {
    const { error } = await c.from("documents_partages_fichiers").delete().in("id", envoi.retires);
    if (error) throw error;
  }
  if (envoi.nouveaux.length) {
    const { error } = await c.from("documents_partages_fichiers").insert(envoi.nouveaux.map((n) => ({ id: n.fichier.id, document_id: n.fichier.document_id, ordre: n.fichier.ordre, path: n.fichier.path })));
    if (error && !isDuplicate(error)) throw error;
  }
  for (const o of envoi.ordre) {
    const { error } = await c.from("documents_partages_fichiers").update({ ordre: o.ordre }).eq("id", o.id);
    if (error) throw error;
  }
}

export async function supprimerDocumentPartage(id: string): Promise<void> {
  const { error } = await requireClient().from("documents_partages").delete().eq("id", id);
  if (error) throw error;
}

export async function signedUrlsDocumentsPartages(paths: string[], expiresInSec = 300): Promise<Record<string, string>> {
  if (!paths.length) return {};
  const { data, error } = await requireClient().storage.from(PARTAGES_BUCKET).createSignedUrls(paths, expiresInSec);
  if (error) throw error;
  const out: Record<string, string> = {};
  for (const r of data || []) if (r && r.signedUrl && !r.error && r.path) out[r.path] = r.signedUrl;
  return out;
}

/** beta.38.1 : compte (utilisateur) d'une fiche chauffeur, par e-mail - admin seul
 * (null sinon, ou si le chauffeur n'a pas de compte). */
export async function rpcDocumentsCompteChauffeur(chauffeurId: IdLike): Promise<CompteChauffeur | null> {
  const { data, error } = await requireClient().rpc("documents_compte_chauffeur", { p_chauffeur_id: chauffeurId });
  if (error) throw error;
  const rows = data as CompteChauffeur[] | null;
  return (rows && rows[0]) || null;
}

// --------------------------------------------------------------- bon-worker ----
// `/worker/*` est proxifié même-origine par nginx (cf. deploy/nginx/bon.kerlam.fr.conf) :
// un simple fetch relatif suffit, pas besoin de CORS. Ces endpoints exigent
// actuellement un jeton IA dédié côté serveur (X-AI-Token, cf. worker/app/auth.py) -
// hors périmètre de ce front : on tente l'appel avec le jeton de session Supabase
// en Authorization, et on échoue proprement (message clair) si le serveur refuse.
async function authHeaderOrEmpty(): Promise<Record<string, string>> {
  let authHeader: Record<string, string> = {};
  try {
    const session = await getSession();
    if (session && session.access_token) authHeader = { Authorization: `Bearer ${session.access_token}` };
  } catch {
    /* ignore : on tente sans jeton plutôt que de bloquer l'appel */
  }
  return authHeader;
}

async function workerError(res: Response): Promise<Error> {
  let detail = "";
  try { detail = ((await res.json()) as { detail?: string }).detail || ""; } catch { /* corps non JSON */ }
  return new Error(`bon-worker ${res.status}${detail ? " — " + detail : ""}`);
}

async function callWorker(path: string, { method = "GET", body }: { method?: string; body?: unknown } = {}): Promise<JsonObject> {
  const authHeader = await authHeaderOrEmpty();
  const res = await fetch(`/worker${path}`, {
    method,
    headers: { "Content-Type": "application/json", ...authHeader },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw await workerError(res);
  return res.json() as Promise<JsonObject>;
}

export async function workerAlertes(): Promise<JsonObject> {
  return callWorker("/alertes");
}
export async function workerEnvoiGroupe(lvIds: IdLike[]): Promise<JsonObject> {
  return callWorker("/signature/envoi-groupe", { method: "POST", body: { lv_ids: lvIds } });
}
export async function workerSignatureSurPlace(lvIds: IdLike[], signaturePng: string): Promise<JsonObject> {
  return callWorker("/signature/sur-place", { method: "POST", body: { lv_ids: lvIds, signature_png: signaturePng } });
}
export async function workerSignatureCancel(lvIds: IdLike[]): Promise<JsonObject> {
  return callWorker("/signature/cancel", { method: "POST", body: { lv_ids: lvIds } });
}
export async function workerSignatureResend(lvIds: IdLike[]): Promise<JsonObject> {
  return callWorker("/signature/resend", { method: "POST", body: { lv_ids: lvIds } });
}
export async function workerSignatureParMail(lvIds: IdLike[]): Promise<JsonObject> {
  return callWorker("/signature/par-mail", { method: "POST", body: { lv_ids: lvIds } });
}
export async function workerLvRecap(lvId: IdLike): Promise<JsonObject> {
  return callWorker(`/lv/${lvId}/recap`);
}
export async function workerSignatureSync(documentId?: IdLike | null): Promise<JsonObject> {
  const body = documentId != null ? { document_id: documentId } : {};
  return callWorker("/signature/sync", { method: "POST", body });
}
export async function workerSignatureWarm(lvIds: IdLike[]): Promise<JsonObject> {
  return callWorker("/signature/warm", { method: "POST", body: { lv_ids: lvIds } });
}
export async function workerChauffeurDepart(chauffeurId: IdLike): Promise<JsonObject> {
  return callWorker(`/chauffeur/${chauffeurId}/depart`, { method: "POST" });
}

// PDF officiel de la lettre de voiture, généré par le worker (WeasyPrint) et
// authentifié par le jeton de session Supabase. Renvoie un Blob application/pdf.
export async function workerLvPdf(lvId: IdLike): Promise<Blob> {
  const authHeader = await authHeaderOrEmpty(); // on tente sans jeton : le serveur refusera proprement
  const res = await fetch(`/worker/lv/${lvId}/pdf`, { method: "POST", headers: authHeader });
  if (!res.ok) throw await workerError(res);
  return res.blob();
}

// -------------------------------------------------------- Adresse (api-adresse) --
// api-adresse.data.gouv.fr est autorisée par la CSP (connect-src) : cf. front/nginx.conf.
interface AdresseFeature {
  properties: { label: string };
  geometry: { coordinates: [number, number] };
}

export async function searchAddress(query: string, limit = 5): Promise<AddressSuggestion[]> {
  if (!query || query.trim().length < 3) return [];
  const url = `https://api-adresse.data.gouv.fr/search/?q=${encodeURIComponent(query)}&limit=${limit}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error("api-adresse: " + res.status);
  const data = (await res.json()) as { features?: AdresseFeature[] };
  return (data.features || []).map((f) => ({
    label: f.properties.label,
    lat: f.geometry.coordinates[1],
    lon: f.geometry.coordinates[0],
  }));
}

export async function reverseAddress(lat: number, lon: number): Promise<AddressSuggestion | null> {
  const url = `https://api-adresse.data.gouv.fr/reverse/?lon=${lon}&lat=${lat}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error("api-adresse: " + res.status);
  const data = (await res.json()) as { features?: AdresseFeature[] };
  const f = (data.features || [])[0];
  if (!f) return null;
  return { label: f.properties.label, lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0] };
}

// bon.my_chauffeur_id() n'est pas exposé en RPC api ; on retrouve la fiche
// chauffeur de l'utilisateur connecté via son e-mail (lecture ouverte à tout
// membre par la RLS, cf. 0004_rls.sql).
export async function getChauffeurByEmail(email: string | null | undefined): Promise<Chauffeur | null> {
  if (!email) return null;
  const { data, error } = await requireClient()
    .from("chauffeurs")
    .select("*")
    .ilike("email", email)
    .eq("actif", true)
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data;
}

// ------------------------------------------------------------------------- RPC --

export async function rpcLvPoids(lvId: IdLike): Promise<LvPoids> {
  const { data, error } = await requireClient().rpc("lv_poids", { p_lv_id: lvId });
  if (error) throw error;
  return data; // jsonb: { poids_vide_t, chargement_t, masse_totale_t, ptac_t, ratio, gauge, poids_partiel, lignes_non_comptees }
}

export async function rpcPrefill(chauffeurId: IdLike): Promise<Prefill> {
  const { data, error } = await requireClient().rpc("prefill", { p_chauffeur_id: chauffeurId });
  if (error) throw error;
  return data;
}

export async function rpcSitesPour(chauffeurId: IdLike, clientId?: IdLike | null): Promise<SitePour[]> {
  const { data, error } = await requireClient().rpc("sites_pour", { p_chauffeur_id: chauffeurId, p_client_id: clientId });
  if (error) throw error;
  return data || [];
}

// beta.28 : adresses de chantier déjà utilisées (texte) pour un client, triées
// même client d'abord puis dernière utilisation. La RLS limite au périmètre visible.
export async function rpcAdressesChantier(clientId?: IdLike | null): Promise<AdresseChantier[]> {
  const { data, error } = await requireClient().rpc("adresses_chantier", { p_client_id: clientId ?? null });
  if (error) throw error;
  return data || [];
}

// beta.34 : lignes (article, quantité, unité) du DERNIER tour partant d'un lieu de
// chargement donné (site permanent OU adresse de chantier). Sert la reprise au
// choix du lieu de chargement. p_exclude_tour_id exclut le tour en cours d'édition.
// La RLS limite aux lettres visibles (hors corbeille ; signées incluses en lecture).
/** Compteurs d'usage (migration 0050) : jamais le contenu d'une lettre. */
export async function usagesHabituels(chauffeurId: IdLike | null): Promise<UsageHabituel[]> {
  const { data, error } = await requireClient().rpc("usages_habituels", chauffeurId != null ? { p_chauffeur_id: chauffeurId } : {});
  if (error) throw error;
  return (data || []) as UsageHabituel[];
}

/** Voir data.ts dernierChargementChauffeur (droits de l'utilisateur). */
export async function dernierChargementChauffeur(chauffeurId: IdLike, excludeLvId: IdLike | null): Promise<Partial<Tour> | null> {
  const c = requireClient();
  let q = c.from("lettres_voiture").select("id").eq("chauffeur_id", chauffeurId).is("deleted_at", null).neq("statut", "annulee")
    .order("date_etablissement", { ascending: false }).order("created_at", { ascending: false }).limit(5);
  if (excludeLvId != null) q = q.neq("id", excludeLvId);
  const { data: lvs, error } = await q;
  if (error) throw error;
  for (const lv of (lvs || []) as { id: number }[]) {
    const { data: tours, error: e2 } = await c.from("tours")
      .select("site_chargement_id, chargement_adresse, chargement_lat, chargement_lon")
      .eq("lv_id", lv.id).is("deleted_at", null).order("ordre", { ascending: false }).limit(1);
    if (e2) throw e2;
    const t = ((tours || []) as Partial<Tour>[])[0];
    if (t && (t.site_chargement_id != null || t.chargement_adresse)) return t;
  }
  return null;
}

/** Règle des articles : voir data.ts dernierAllerVersLignes (droits de l'utilisateur, RLS). */
export async function dernierAllerVersLignes(
  siteId: IdLike | null | undefined,
  adresse: string | null | undefined,
  excludeTourId: IdLike | null | undefined,
): Promise<DernierChargementLigne[]> {
  const c = requireClient();
  let q = c.from("tours").select("id, lv_id, ordre, dechargement_adresse").is("deleted_at", null).order("id", { ascending: false }).limit(200);
  if (siteId != null) q = q.eq("site_dechargement_id", siteId);
  else if (adresse) q = q.ilike("dechargement_adresse", adresse.trim());
  else return [];
  const { data: tours, error } = await q;
  if (error) throw error;
  const cand = ((tours || []) as { id: number; lv_id: number; ordre: number | null }[]).filter((t) => excludeTourId == null || String(t.id) !== String(excludeTourId));
  if (!cand.length) return [];
  const { data: lvs, error: e2 } = await c
    .from("lettres_voiture")
    .select("id, date_etablissement, created_at, statut")
    .in("id", [...new Set(cand.map((t) => t.lv_id))])
    .is("deleted_at", null)
    .neq("statut", "annulee");
  if (e2) throw e2;
  const lvById = new Map(((lvs || []) as { id: number; date_etablissement: string | null; created_at: string | null }[]).map((l) => [l.id, l]));
  const tri = cand
    .filter((t) => lvById.has(t.lv_id))
    .sort((a, b) => {
      const la = lvById.get(a.lv_id)!, lb = lvById.get(b.lv_id)!;
      return String(lb.date_etablissement || "").localeCompare(String(la.date_etablissement || "")) || String(lb.created_at || "").localeCompare(String(la.created_at || "")) || (b.ordre || 0) - (a.ordre || 0) || b.id - a.id;
    });
  const cible = tri[0];
  if (!cible) return [];
  const { data: lignes, error: e3 } = await c.from("tour_lignes").select("id, article_id, quantite, unite, sens").eq("tour_id", cible.id).order("id", { ascending: true });
  if (e3) throw e3;
  return ((lignes || []) as { article_id: number | null; quantite: number | null; unite: string | null; sens: string | null }[])
    .filter((l) => (l.sens ?? "aller") !== "retour" && l.article_id != null)
    .map((l) => ({ article_id: l.article_id, article_nom: null, quantite: l.quantite, unite: l.unite }));
}

export async function rpcDernierChargementLignes(
  siteId: IdLike | null | undefined,
  adresse: string | null | undefined,
  excludeTourId: IdLike | null | undefined,
): Promise<DernierChargementLigne[]> {
  const { data, error } = await requireClient().rpc("dernier_chargement_lignes", {
    p_site_id: siteId != null ? siteId : null,
    p_adresse: adresse || null,
    p_exclude_tour_id: excludeTourId != null ? excludeTourId : null,
  });
  if (error) throw error;
  return data || [];
}

export async function rpcSiteDoublon(lat: number, lon: number, rayonM = 100.0): Promise<SiteDoublonProche[]> {
  const { data, error } = await requireClient().rpc("site_doublon", { p_lat: lat, p_lon: lon, p_rayon_m: rayonM });
  if (error) throw error;
  return data || [];
}

export async function rpcLvUndo(lvId: IdLike): Promise<JsonObject> {
  const { data, error } = await requireClient().rpc("lv_undo", { p_lv_id: lvId });
  if (error) throw error;
  return data;
}

export async function rpcSetDerniereUnite(chauffeurId: IdLike, articleId: IdLike, unite: string): Promise<void> {
  const { error } = await requireClient().rpc("set_derniere_unite", {
    p_chauffeur_id: chauffeurId,
    p_article_id: articleId,
    p_unite: unite,
  });
  if (error) throw error;
}

// ------------------------------------------------------------------------ Utils --

export function todayIso(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/* ---------------------------------------------- Chantier numérotation (0039-0043) */
export async function rpcOuvrirBon(chauffeurId: IdLike | null, nouvelle = false): Promise<BonOuvert> {
  const { data, error } = await requireClient().rpc("ouvrir_bon", { p_chauffeur_id: chauffeurId, p_nouvelle: nouvelle });
  if (error) throw error;
  return data as BonOuvert;
}
export async function rpcLvTerminer(lvId: IdLike): Promise<JsonObject> {
  const { data, error } = await requireClient().rpc("lv_terminer", { p_lv_id: lvId });
  if (error) throw error;
  return data as JsonObject;
}
export async function rpcLvRouvrir(lvId: IdLike): Promise<JsonObject> {
  const { data, error } = await requireClient().rpc("lv_rouvrir", { p_lv_id: lvId });
  if (error) throw error;
  return data as JsonObject;
}
export async function rpcDoublonEcarter(type: "client" | "site", idA: IdLike, idB: IdLike): Promise<void> {
  const { error } = await requireClient().rpc("doublon_ecarter", { p_type: type, p_id_a: idA, p_id_b: idB });
  if (error) throw error;
}
export async function rpcDoublonRetablir(type: "client" | "site", idA: IdLike, idB: IdLike): Promise<void> {
  const { error } = await requireClient().rpc("doublon_retablir", { p_type: type, p_id_a: idA, p_id_b: idB });
  if (error) throw error;
}
export async function listDoublonsEcartes(type: "client" | "site"): Promise<DoublonEcarte[]> {
  const { data, error } = await requireClient().from("doublons_ecartes").select("*").eq("type", type).order("created_at", { ascending: false });
  if (error) throw error;
  return (data || []) as DoublonEcarte[];
}
export async function rpcDernieresMesures(chauffeurId: IdLike): Promise<DerniereMesure[]> {
  const { data, error } = await requireClient().rpc("dernieres_mesures", { p_chauffeur_id: chauffeurId });
  if (error) throw error;
  return (data || []) as DerniereMesure[];
}

// ------------------------------------------- Partage des documents (0047) --
// Appels du worker avec la session ; message d'erreur = le détail renvoyé (français).
export async function workerPartage(path: string, body?: unknown): Promise<JsonObject> {
  const authHeader = await authHeaderOrEmpty();
  const res = await fetch(`/worker/partage${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { "Content-Type": "application/json", ...authHeader },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) {
    let detail = "";
    try { detail = ((await res.json()) as { detail?: string }).detail || ""; } catch { /* corps non JSON */ }
    throw new Error(detail || `Erreur ${res.status}`);
  }
  return res.json() as Promise<JsonObject>;
}
