/**
 * types.ts - entités de la couche données (vues du schéma PostgREST `api`).
 *
 * Source : supabase/migrations/*.sql (tables `bon.*` exposées par les vues
 * `api.*`) et forme du jeu de démo (demo-data.ts). Conventions :
 * - champ `T | null` : colonne nullable en base ;
 * - champ optionnel `?` : colonne présente en base mais absente du jeu de démo
 *   (métadonnées, colonnes ajoutées par des migrations ultérieures) ;
 * - dates SQL `date` -> chaîne `AAAA-MM-JJ`, `timestamptz` -> chaîne ISO,
 *   `numeric` -> number (PostgREST les renvoie en nombre JSON).
 */

/** Identifiant `bigint` (rendu en nombre par PostgREST). */
export type Id = number;
/** Identifiant accepté en paramètre : le code d'origine compare via `String(id)`. */
export type IdLike = number | string;
/** Identifiant `uuid` (photos, documents). */
export type Uuid = string;

/** Colonnes de traçabilité communes (absentes du jeu de démo). */
interface Timestamps {
  created_at?: string;
  updated_at?: string;
}

/** Colonnes de fusion réversible (beta.22, migration 0022). */
interface Fusionnable {
  merged_into_id?: Id | null;
  merged_at?: string | null;
}

/* ------------------------------------------------------------ Énumérations */
export type RoleUtilisateur = "chauffeur" | "bureau" | "desactive";
export type PorteeSite = "commun" | "chantier";
export type StatutSite = "actif" | "termine";
export type StatutLv =
  | "preparee"
  | "en_cours"
  | "cloturee"
  | "a_signer"
  | "envoyee"
  | "signee"
  | "facturee"
  | "annulee";
export type AppNav = "google_maps" | "waze" | "apple_plans";
export type ThemeChauffeur = "auto" | "clair" | "sombre";
export type SensLigne = "aller" | "retour";
export type TypePhoto = "avant" | "apres";
export type TypeDocument = "permis" | "carte_conducteur" | "fco_fimo" | "caces" | "aipr" | "autre";
export type TypeFusion = "client" | "site" | "site_societe";

/* ------------------------------------------------------------------ Entités */

/** api.camions */
export interface Camion extends Timestamps {
  id: Id;
  immatriculation: string;
  type: string | null;
  ptac_kg: number | null;
  poids_vide_kg: number | null;
  /** Colonne générée (ptac - poids à vide). */
  charge_utile_kg: number | null;
  volume_benne_m3: number | null;
  ct_echeance: string | null;
  chrono_echeance: string | null;
  actif: boolean;
  materiel_id: Id | null;
}

/** api.chauffeurs */
export interface Chauffeur extends Timestamps {
  id: Id;
  /** Civilité (0048) : « M. », « Mme » ou vide (non affichée). */
  civilite?: "M." | "Mme" | null;
  nom: string;
  tel: string | null;
  email: string | null;
  camion_id: Id | null;
  fco_echeance: string | null;
  carte_echeance: string | null;
  nav_app: AppNav;
  theme: ThemeChauffeur;
  actif: boolean;
  date_sortie: string | null;
}

/** api.clients (bon.clients + `aliases` et `nb_adresses` calculés par la vue). */
export interface Client extends Timestamps, Fusionnable {
  id: Id;
  raison_sociale: string;
  adresse: string | null;
  siren: string | null;
  alias: string | null;
  actif: boolean;
  created_by?: string | null;
  /** Calculé par la vue api.clients (null si aucun alias). */
  aliases?: string[] | null;
  /** Calculé par la vue api.clients. */
  nb_adresses?: number;
}

/** api.client_adresses (beta.22) */
export interface ClientAdresse extends Timestamps {
  id: Id;
  client_id: Id;
  libelle: string | null;
  adresse: string | null;
  lat: number | null;
  lon: number | null;
  is_principale: boolean;
  actif: boolean;
  created_by?: string | null;
}

/** api.contacts */
export interface Contact extends Timestamps {
  id: Id;
  client_id: Id;
  nom: string;
  tel: string | null;
  email: string;
  fonction: string | null;
  signataire: boolean;
  created_by?: string | null;
}

/** api.projets */
export interface Projet extends Timestamps {
  id: Id;
  client_id: Id;
  nom: string | null;
  adresse?: string | null;
  lat?: number | null;
  lon?: number | null;
  ref_contrat: string | null;
  ref_ordre_mission: string | null;
  ligne_regie: string | null;
  tarif: number | null;
  contact_id: Id | null;
  date_debut: string | null;
  date_fin: string | null;
  statut: string;
  created_by?: string | null;
}

/** api.lv_projets (beta.30, liaison N-N lettre <-> projets). */
export interface LvProjet {
  lv_id: IdLike;
  projet_id: IdLike;
}

/** api.sites */
export interface Site extends Timestamps, Fusionnable {
  id: Id;
  nom: string;
  adresse: string | null;
  lat: number | null;
  lon: number | null;
  type: string | null;
  portee: PorteeSite;
  client_id: Id | null;
  societe_id: Id | null;
  statut: StatutSite;
  derniere_utilisation: string | null;
  created_by?: string | null;
}

/** api.site_societes (beta.22) */
export interface SiteSociete extends Timestamps, Fusionnable {
  id: Id;
  nom: string;
  siren: string | null;
  actif: boolean;
  created_by?: string | null;
}

/** api.articles */
export interface Article extends Timestamps {
  id: Id;
  nom: string;
  commentaire_interne: string | null;
  unites: string[];
  densite_t_m3: number | null;
  poids_unitaire_t: number | null;
  actif: boolean;
  created_by?: string | null;
}

/** api.materiels */
export interface Materiel extends Timestamps {
  id: Id;
  libelle: string;
  actif: boolean;
  created_by?: string | null;
}

/** api.prestations (catalogue) */
export interface Prestation extends Timestamps {
  id: Id;
  libelle: string;
  unite_defaut: string | null;
  commentaire_interne: string | null;
  actif: boolean;
  created_by?: string | null;
}

/** api.lv_prestations (ligne de prestation d'une lettre) */
export interface LvPrestation extends Timestamps {
  id: Id;
  lv_id: Id;
  prestation_id: Id | null;
  quantite: number | null;
  unite: string | null;
  materiel_id: Id | null;
  ordre: number;
}

/** api.utilisateurs */
export interface Utilisateur extends Timestamps {
  id: Id;
  email: string;
  role: RoleUtilisateur;
  roles: string[];
  nom: string | null;
  actif: boolean;
  /** 0051 : lettres de ce compte ignorées dans « Les plus utilisés » (comptes de test). */
  exclu_statistiques?: boolean;
  auth_uid?: string | null;
}

/** api.profil : utilisateur connecté s'il figure sur la liste blanche. */
export interface Profil {
  id: Id;
  email: string;
  role: RoleUtilisateur;
  roles: string[];
  nom: string | null;
  actif: boolean;
}

/** api.reglages */
export interface Reglage {
  cle: string;
  valeur: string | null;
  libelle: string | null;
  updated_at?: string;
}

/** Créneau horaire d'une lettre (`heures` jsonb, migration 0017). */
export interface Creneau {
  debut: string;
  fin: string;
}

/** api.lettres_voiture (et api.lv_corbeille, même forme). */
export interface LettreVoiture extends Timestamps {
  id: Id;
  numero: string | null;
  date_etablissement: string;
  date_prise_en_charge: string | null;
  expediteur: string | null;
  destinataire: string | null;
  dest_identique: boolean;
  camion_id: Id | null;
  chauffeur_id: Id | null;
  client_id: Id | null;
  projet_id: Id | null;
  contact_id: Id | null;
  heures_regie: string | null;
  heures: Creneau[] | null;
  statut: StatutLv;
  preparee: boolean;
  owner_email: string | null;
  deleted_at: string | null;
  documenso_document_id?: number | null;
  signature_mode?: string | null;
  signed_pdf_path?: string | null;
  signature_sent_at?: string | null;
  signature_job_state?: string | null;
  annulation_motif?: string | null;
  annulee_at?: string | null;
  annulee_par?: string | null;
  deleted_par?: string | null;
  destinataire_client_id?: Id | null;
  quantite_estimee?: number | null;
  quantite_estimee_unite?: string | null;
  client_adresse_id?: Id | null;
  dest_adresse_id?: Id | null;
}

/** api.tours */
export interface Tour extends Timestamps {
  id: Id;
  lv_id: Id;
  ordre: number;
  heure_depart: string | null;
  gps_lat: number | null;
  gps_lon: number | null;
  site_chargement_id: Id | null;
  site_dechargement_id: Id | null;
  chargement_adresse?: string | null;
  chargement_lat?: number | null;
  chargement_lon?: number | null;
  dechargement_adresse?: string | null;
  dechargement_lat?: number | null;
  dechargement_lon?: number | null;
  projet_id?: Id | null;
  avec_retour?: boolean;
  expediteur: string | null;
  destinataire: string | null;
  deleted_at: string | null;
}

/** api.tour_lignes (ligne d'article d'un tour) */
export interface TourLigne extends Timestamps {
  id: Id;
  tour_id: Id;
  article_id: Id | null;
  quantite: number | null;
  unite: string | null;
  /** 'aller' par défaut en base (beta.38). */
  sens?: SensLigne;
}

/** api.ligne_photos (beta.35) */
export interface LignePhoto {
  id: Uuid;
  ligne_id: Id;
  lv_id: Id;
  tour_id: Id;
  type: TypePhoto;
  taken_at: string;
  lat: number | null;
  lng: number | null;
  accuracy_m: number | null;
  storage_path: string;
  created_by?: string;
  created_at?: string;
}

/** Élément de la file d'envoi des photos (cf. photo-queue, rowOf / uploadLignePhoto). */
export interface PhotoUploadItem {
  id: Uuid;
  ligneId: Id;
  lvId: Id;
  tourId: Id;
  type: TypePhoto;
  takenAt: string;
  lat?: number | null;
  lng?: number | null;
  accuracy?: number | null;
  /** Image pleine taille (JPEG). */
  blob: Blob;
  /** Miniature (JPEG). */
  thumb: Blob;
}

/** api.documents_chauffeur (beta.36 / beta.38.2) */
export interface DocumentChauffeur {
  id: Uuid;
  /** null pour un document de fiche chauffeur sans compte (beta.38.2). */
  owner_id: Id | null;
  chauffeur_id?: Id | null;
  type: TypeDocument;
  libelle: string | null;
  expiration: string | null;
  recto_path: string;
  verso_path: string | null;
  created_at: string;
  updated_at?: string;
}

/** Migration 0052 : documents d'entreprise et de clients (album de fichiers). */
export type DocPartagePortee = "entreprise" | "client";
export type DocPartageType =
  | "licence_transport" | "duer" | "recepisse_dechets"
  | "charte" | "protocole_securite" | "plan_prevention" | "acces_site" | "attestation_louageur"
  | "autre";

/** api.documents_partages */
export interface DocumentPartage {
  id: Uuid;
  portee: DocPartagePortee;
  client_id: Id | null;
  /** Client conservé après une fusion (lecture seule). */
  client_effectif_id?: Id | null;
  /** Attestation de louageur seulement. */
  chauffeur_id: Id | null;
  type: DocPartageType;
  libelle: string | null;
  date_document: string | null;
  expiration: string | null;
  created_at?: string;
  updated_at?: string;
}

/** api.documents_partages_fichiers : une page de l'album. */
export interface DocumentPartageFichier {
  id: Uuid;
  document_id: Uuid;
  ordre: number;
  path: string;
  created_at?: string;
}

export type DocumentPartageAlbum = DocumentPartage & { fichiers: DocumentPartageFichier[] };

/** Enregistrement d'un document et de son album (bureau, en ligne). */
export interface DocumentPartageEnvoi {
  doc: DocumentPartage;
  /** Fichiers à ajouter : chemin storage -> contenu (miniature comprise pour une image). */
  nouveaux: Array<{ fichier: DocumentPartageFichier; blobs: Record<string, Blob> }>;
  /** Ordre final de TOUS les fichiers conservés. */
  ordre: Array<{ id: Uuid; ordre: number }>;
  /** Fichiers retirés de l'album. */
  retires: Uuid[];
}

/** Opération de la file d'envoi des documents (sendDocumentOp). */
export type DocumentOp =
  | { kind: "delete"; docId: Uuid }
  | {
      kind: "upsert";
      docId: Uuid;
      /** Ligne à écrire (update puis insert si absente). */
      row: Partial<DocumentChauffeur> & { id: Uuid };
      /** Fichiers à déposer : chemin -> contenu. */
      files?: Record<string, Blob>;
    }
  | {
      /** Photo d'origine (avant cadrage), sauvegarde côté serveur seulement (0055) :
       *  chemin du fichier cadré -> original. Envoyée APRÈS sa face ; jamais bloquante. */
      kind: "original";
      docId: Uuid;
      files: Record<string, Blob>;
    };

/** api.fusions (journal des fusions réversibles, beta.22). */
export interface Fusion {
  id: Id;
  type: TypeFusion;
  garde_id: IdLike;
  fusionne_id: IdLike;
  snapshot: Record<string, unknown>;
  par?: string | null;
  cree_at?: string;
  annulee_at?: string | null;
  annulee_par?: string | null;
}

/** api.doublons_clients */
export interface DoublonClient {
  id_a: Id;
  nom_a: string;
  id_b: Id;
  nom_b: string;
  meme_siren: boolean;
  score_nom: number;
  meme_adresse: boolean;
}

/** api.doublons_sites */
export interface DoublonSite {
  id_a: Id;
  nom_a: string;
  id_b: Id;
  nom_b: string;
  score_nom: number;
  distance_m: number | null;
  meme_adresse: boolean;
}

/* ------------------------------------------------------- Résultats de RPC */

/** Session minimale exposée par la façade (la démo ne renvoie que `user`). */
export interface SessionLike {
  user: { id: string; email?: string };
  access_token?: string;
}

/** Suggestion d'adresse (api-adresse.data.gouv.fr ou démo). */
export interface AddressSuggestion {
  label: string;
  lat: number;
  lon: number;
}

/** api.lv_poids */
export interface LvPoids {
  poids_vide_t: number;
  chargement_t: number;
  masse_totale_t: number;
  ptac_t: number | null;
  ratio: number | null;
  gauge: "ok" | "warn" | "danger";
  poids_partiel: boolean;
  lignes_non_comptees: number;
}

/** api.prefill */
export interface Prefill {
  camion_id: Id | null;
  client_id: Id | null;
  projet_id: Id | null;
  contact_id: Id | null;
  lv_id: Id | null;
}

/** api.sites_pour */
export interface SitePour {
  id: Id;
  nom: string;
  adresse: string | null;
  source: number;
  rang: number;
}

/** api.adresses_chantier */
export interface AdresseChantier {
  adresse: string;
  lat: number | null | undefined;
  lon: number | null | undefined;
  client_id: Id | null | undefined;
  derniere: string;
  nb: number;
}

/** api.dernier_chargement_lignes */
export interface DernierChargementLigne {
  article_id: Id | null;
  article_nom: string | null;
  quantite: number | null;
  unite: string | null;
}

/** api.site_doublon */
export interface SiteDoublonProche {
  id: Id;
  nom: string;
  distance_m: number;
}

/** api.derniere_prestation */
export interface DernierePrestation {
  prestation_id: Id | null;
  unite: string | null;
  quantite: number | null;
  materiel_id: Id | null;
}

/** api.derniere_quantite_estimee */
export interface DerniereQuantiteEstimee {
  quantite: number | null | undefined;
  unite: string | null | undefined;
}

/** api.documents_compte_chauffeur (première ligne). */
export interface CompteChauffeur {
  owner_id: Id;
  nom: string | null;
  email: string;
  actif: boolean;
}

/** Récapitulatif de suppression groupée (api.lv_supprimer_lot). */
export interface LvSupprimerLotResult {
  corbeille: number;
  annulee: number;
  ignore_signee: number;
  ignore_autre: number;
}

/** Options de listLettresVoiture. */
export interface ListLettresOptions {
  query?: string;
  date?: string;
  statut?: StatutLv;
}

/** Options de listFusions. */
export interface ListFusionsOptions {
  type?: TypeFusion;
  gardeId?: IdLike;
}

/** Résultat hétérogène d'une RPC ou d'un appel worker (forme propre à chaque endpoint). */
export type JsonObject = Record<string, unknown>;

/* ---------------------------------------------- Chantier numérotation (0039-0043) */

/** Résultat de api.ouvrir_bon : la lettre et la façon dont elle a été obtenue. */
export type BonOuvert = LettreVoiture & { source: "preparee" | "en_cours" | "vierge" | "nouveau" };

/** api.doublons_ecartes (0042) */
export interface DoublonEcarte {
  type: "client" | "site";
  id_min: Id;
  id_max: Id;
  par?: string | null;
  created_at?: string;
  nom_min?: string | null;
  nom_max?: string | null;
}

/** api.dernieres_mesures (0043) : dernière unité + quantité par article. */
export interface DerniereMesure {
  article_id: Id;
  unite: string;
  quantite: number | string | null;
  updated_at?: string;
}
