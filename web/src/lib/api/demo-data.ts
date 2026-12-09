/* demo-data.ts - portage TypeScript de front/assets/demo-data.js (logique inchangée).
 *
 * demo-data.js - jeu de données FICTIF pour le mode démo (?demo=1).
 *
 * Aucune donnée réelle KERLAM ici : noms, immatriculations, clients et adresses
 * sont tous inventés, uniquement pour permettre des captures d'écran CI sans
 * backend joignable. Les tableaux ci-dessous sont mutables : les écrans bureau
 * (autosave, undo/redo, création) écrivent directement dedans en mémoire, pour
 * un rendu réaliste, sans jamais toucher le réseau.
 *
 * Convention : chaque table expose un tableau `TABLE` + un compteur d'id
 * `nextTableId()`. Les fonctions de lecture/écriture miroir de supabase-client.js
 * sont assemblées dans data.ts (qui bascule dessus quand isDemoMode() === true).
 */

import type {
  DoublonSite,
  AddressSuggestion,
  Article,
  Camion,
  Chauffeur,
  Client,
  ClientAdresse,
  Contact,
  LettreVoiture,
  LvPrestation,
  Materiel,
  Prestation,
  Profil,
  Projet,
  Reglage,
  Site,
  SiteSociete,
  Tour,
  TourLigne,
  Utilisateur,
} from "./types";

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

function makeCounter(start: number): () => number {
  let n = start;
  return () => ++n;
}

export const todayIso: () => string = (() => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return () => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
})();

/* ------------------------------------------------------------------ Camions */
const nextCamionId = makeCounter(6);
export const CAMIONS: Camion[] = [
  { id: 1, immatriculation: "GH-204-TY", type: "10 t benne", ptac_kg: 10000, poids_vide_kg: 4200, charge_utile_kg: 5800, volume_benne_m3: 6.5, ct_echeance: addDays(20), chrono_echeance: addDays(400), actif: true, materiel_id: 1 },
  { id: 2, immatriculation: "QL-812-ZX", type: "15 t bibenne grue", ptac_kg: 15000, poids_vide_kg: 6800, charge_utile_kg: 8200, volume_benne_m3: 9.0, ct_echeance: addDays(-5), chrono_echeance: addDays(300), actif: true, materiel_id: 2 },
  { id: 3, immatriculation: "RB-553-PV", type: "19 t ampliroll", ptac_kg: 19000, poids_vide_kg: 8300, charge_utile_kg: 10700, volume_benne_m3: 12.0, ct_echeance: addDays(120), chrono_echeance: addDays(45), actif: true, materiel_id: 4 },
  { id: 4, immatriculation: "SN-071-KD", type: "26 t porteur grue", ptac_kg: 26000, poids_vide_kg: 11200, charge_utile_kg: 14800, volume_benne_m3: 15.0, ct_echeance: addDays(200), chrono_echeance: addDays(180), actif: true, materiel_id: 3 },
  { id: 5, immatriculation: "TM-399-JH", type: "8 t plateau", ptac_kg: 8000, poids_vide_kg: 3500, charge_utile_kg: 4500, volume_benne_m3: 0, ct_echeance: addDays(250), chrono_echeance: addDays(250), actif: false, materiel_id: null },
];

/* ---------------------------------------------------------------- Chauffeurs */
const nextChauffeurId = makeCounter(5);
export const CHAUFFEURS: Chauffeur[] = [
  { id: 1, civilite: "M.", nom: "Marc Dubreuil", tel: "06 11 22 33 44", email: "demo.chauffeur@kerlam.fr", camion_id: 1, fco_echeance: addDays(40), carte_echeance: addDays(500), nav_app: "google_maps", theme: "auto", actif: true, date_sortie: null },
  { id: 2, civilite: "Mme", nom: "Fatou Diallo", tel: "06 22 33 44 55", email: "fatou.diallo@kerlam.fr", camion_id: 2, fco_echeance: addDays(-10), carte_echeance: addDays(300), nav_app: "waze", theme: "auto", actif: true, date_sortie: null },
  { id: 3, nom: "Hugo Lefèvre", tel: "06 33 44 55 66", email: "hugo.lefevre@kerlam.fr", camion_id: 3, fco_echeance: addDays(400), carte_echeance: addDays(20), nav_app: "google_maps", theme: "sombre", actif: true, date_sortie: null },
  { id: 4, nom: "Nadia Belkacem", tel: "06 44 55 66 77", email: "nadia.belkacem@kerlam.fr", camion_id: 4, fco_echeance: addDays(600), carte_echeance: addDays(700), nav_app: "apple_plans", theme: "auto", actif: true, date_sortie: null },
];

/* ------------------------------------------------------------- Clients / contacts */
const nextClientId = makeCounter(6);
export const CLIENTS: Client[] = [
  { id: 1, raison_sociale: "Travaux Publics Chantereine", adresse: "12 avenue des Peupliers, 77400 Lagny-Démo", siren: "123 456 789", alias: null, actif: true },
  { id: 2, raison_sociale: "Groupe Valoris Environnement", adresse: "4 rue des Tanneries, 93160 Noisy-Démo", siren: "234 567 890", alias: null, actif: true },
  // beta.22.2 : société fusionnée affichée « Veolia » (alias de groupe), raison
  // sociale légale « Veolia Eau Épinay » conservée sur la fiche et le PDF.
  { id: 6, raison_sociale: "Veolia Eau Épinay", adresse: "2 rue Pasteur, 93800 Épinay-sur-Seine", siren: "524 334 943", alias: "Veolia", actif: true },
  { id: 3, raison_sociale: "SARL Bétons de l'Est", adresse: "27 rue du Port, 93460 Gournay-Démo", siren: "345 678 901", alias: null, actif: true },
  // Alias de recherche (beta.17) : « jean » -> EJL, « svtp » -> Société Voirie…
  { id: 4, raison_sociale: "EJL (Jean Lefebvre)", adresse: "9 rue des Chantiers, 93160 Noisy-Démo", siren: "456 789 012", alias: "Jean Lefebvre", actif: true },
  { id: 5, raison_sociale: "Société Voirie de Travaux Publics (SVTP)", adresse: "3 allée du Dépôt, 77400 Lagny-Démo", siren: "567 890 123", alias: "SVTP", actif: true },
];

const nextContactId = makeCounter(3);
export const CONTACTS: Contact[] = [
  { id: 1, client_id: 1, nom: "Claire Fontaine", tel: "01 23 45 67 89", email: "claire.fontaine@tp-chantereine-demo.fr", fonction: "Conductrice de travaux", signataire: true },
  { id: 2, client_id: 2, nom: "Julien Masse", tel: "01 98 76 54 32", email: "julien.masse@valoris-demo.fr", fonction: "Responsable d'exploitation", signataire: true },
  { id: 3, client_id: 3, nom: "Sophie Rinaldi", tel: "01 11 22 33 44", email: "sophie.rinaldi@betons-est-demo.fr", fonction: "Assistante", signataire: false },
];

/* --------------------------------------------------------------------- Projets */
const nextProjetId = makeCounter(5);
export const PROJETS: Projet[] = [
  { id: 1, client_id: 1, nom: "Réfection voirie Chantereine", adresse: "Avenue des Peupliers, 77400 Lagny-sur-Marne", lat: 48.8773, lon: 2.705, ref_contrat: "CTR-2026-014", ref_ordre_mission: "OM-014-A", ligne_regie: "Régie terrassement", tarif: 480.0, contact_id: 1, date_debut: addDays(-120), date_fin: addDays(60), statut: "actif" },
  { id: 2, client_id: 2, nom: "Évacuation déchets site Nord", ref_contrat: "CTR-2026-021", ref_ordre_mission: "OM-021-B", ligne_regie: "Régie évacuation", tarif: 520.0, contact_id: 2, date_debut: addDays(-30), date_fin: addDays(150), statut: "actif" },
  { id: 3, client_id: 3, nom: "Livraison centrale à béton", ref_contrat: "CTR-2025-098", ref_ordre_mission: "OM-098-C", ligne_regie: "Régie livraison", tarif: 410.0, contact_id: 3, date_debut: addDays(-400), date_fin: addDays(-10), statut: "termine" },
  // Second projet du client 1 (tests : ligne « Projets » avec deux projets).
  // Projet SANS adresse ni créateur (tests : « Adresse à faire compléter par le bureau »).
  { id: 5, client_id: 1, nom: "Bordures avenue de Paris", adresse: null, ref_contrat: "CTR-2026-040" } as Projet,
  { id: 4, client_id: 1, nom: "Enrobés parking mairie", adresse: "Place de la Mairie, 77400 Lagny-sur-Marne", ref_contrat: "CTR-2026-031" } as Projet,
];

/* ----------------------------------------------------------------------- Sites */
const nextSiteId = makeCounter(15); // 15 sites de démo (dont le doublon de test n°15)
export const SITES: Site[] = [
  { id: 1, nom: "Dépôt Démo Claye", adresse: "15 rue des Démonstrations, 77410 Claye-Démo", lat: 48.9465, lon: 2.7765, type: "depot", portee: "commun", client_id: null, societe_id: null, statut: "actif", derniere_utilisation: addDays(-1) },
  { id: 2, nom: "Plateforme recyclage Démo", adresse: "6 rue Fictive, 77400 Lagny-Démo", lat: 48.8773, lon: 2.7050, type: "recyclage", portee: "commun", client_id: null, societe_id: null, statut: "actif", derniere_utilisation: addDays(-2) },
  { id: 3, nom: "Chantier Chantereine Lot 3", adresse: "12 avenue des Peupliers, 77400 Lagny-Démo", lat: 48.8790, lon: 2.7110, type: "chantier", portee: "chantier", client_id: 1, societe_id: null, statut: "actif", derniere_utilisation: addDays(-1) },
  { id: 4, nom: "Site Nord Valoris", adresse: "4 rue des Tanneries, 93160 Noisy-Démo", lat: 48.8460, lon: 2.5540, type: "chantier", portee: "chantier", client_id: 2, societe_id: null, statut: "actif", derniere_utilisation: addDays(-3) },
  { id: 5, nom: "Centrale à béton Démo Gournay", adresse: "27 rue du Port, 93460 Gournay-Démo", lat: 48.8700, lon: 2.5850, type: "chantier", portee: "chantier", client_id: 3, societe_id: null, statut: "termine", derniere_utilisation: addDays(-90) },
  // beta.22.1 : sociétés de sites à PLUSIEURS adresses (test du sélecteur groupé).
  { id: 6, nom: "Cemex Nanterre", adresse: "5 rue Lavoisier, 92000 Nanterre-Démo", lat: 48.8954, lon: 2.1727, type: "BPE", portee: "commun", client_id: null, societe_id: 1, statut: "actif", derniere_utilisation: addDays(-5) },
  { id: 7, nom: "Cemex Ivry béton", adresse: "Quai Marcel Boyer, 94200 Ivry-Démo", lat: 48.8234, lon: 2.3908, type: "BPE", portee: "commun", client_id: null, societe_id: 1, statut: "actif", derniere_utilisation: addDays(-2) },
  { id: 8, nom: "Cemex Ivry granulats", adresse: "3 quai Marcel Boyer, 94200 Ivry-Démo", lat: 48.8248, lon: 2.3892, type: "granulats", portee: "commun", client_id: null, societe_id: 1, statut: "actif", derniere_utilisation: addDays(-10) },
  { id: 9, nom: "Cemex Le Mée-sur-Seine", adresse: "ZAC Courtilleraies, 77350 Le Mée-Démo", lat: 48.5395, lon: 2.6451, type: "BPE", portee: "commun", client_id: null, societe_id: 1, statut: "actif", derniere_utilisation: addDays(-20) },
  { id: 10, nom: "RFM Bondy", adresse: "Chemin de Halage, 93140 Bondy-Démo", lat: 48.8895, lon: 2.4961, type: "plateforme", portee: "commun", client_id: null, societe_id: 2, statut: "actif", derniere_utilisation: addDays(-7) },
  { id: 11, nom: "RFM Livry-Gargan", adresse: "60 allée de l'Est, 93190 Livry-Démo", lat: 48.9324, lon: 2.5597, type: "plateforme", portee: "commun", client_id: null, societe_id: 2, statut: "actif", derniere_utilisation: addDays(-9) },
  { id: 12, nom: "Asten Gennevilliers", adresse: "1 route du Môle Central, 92230 Gennevilliers-Démo", lat: 48.9401, lon: 2.2863, type: "enrobés", portee: "commun", client_id: null, societe_id: 3, statut: "actif", derniere_utilisation: addDays(-15) },
  // beta.22.5 : noms avec tiret demi-cadratin -> libellé court « Noisy » / « Usine des Terres ».
  { id: 13, nom: "Veolia – Noisy", adresse: "6 rue de la Plaine, 93160 Noisy-le-Grand-Démo", lat: 48.851, lon: 2.533, type: "dépôt", portee: "commun", client_id: null, societe_id: 4, statut: "actif", derniere_utilisation: addDays(-4) },
  // Doublon volontaire du site 10 (même adresse, même GPS, autre société) : encadré « Doublons possibles ».
  { id: 15, nom: "Plateforme Bondy", adresse: "Chemin de Halage, 93140 Bondy-Démo", lat: 48.8895, lon: 2.4961, type: "plateforme", portee: "commun", client_id: null, societe_id: null, statut: "actif", derniere_utilisation: null },
  { id: 14, nom: "Veolia – Usine des Terres", adresse: "2 rue de la Plaine, 93160 Noisy-le-Grand-Démo", lat: 48.852, lon: 2.534, type: "dépôt", portee: "commun", client_id: null, societe_id: 4, statut: "actif", derniere_utilisation: addDays(-6) },
];

/* Paires telles que les renverrait la vue serveur api.doublons_sites (migration 0022). */
export const DOUBLONS_SITES: DoublonSite[] = [
  { id_a: 10, nom_a: "RFM Bondy", id_b: 15, nom_b: "Plateforme Bondy", score_nom: 0.29, distance_m: 0, meme_adresse: true },
];

/* Sociétés de sites (beta.22) : Cemex a 4 adresses, RFM 2, Asten 1 (choix direct). */
export const SITE_SOCIETES: SiteSociete[] = [
  { id: 1, nom: "Cemex", siren: null, actif: true },
  { id: 2, nom: "RFM", siren: "478603228", actif: true },
  { id: 3, nom: "Asten", siren: "542057336", actif: true },
  { id: 4, nom: "Veolia", siren: "524334943", actif: true },
];

/* Adresses de clients (beta.22) : Groupe Valoris a 2 adresses (test société->adresse). */
export const CLIENT_ADRESSES: ClientAdresse[] = [
  { id: 1, client_id: 2, libelle: "Siège", adresse: "4 rue des Tanneries, 93160 Noisy-Démo", lat: 48.846, lon: 2.554, is_principale: true, actif: true },
  { id: 2, client_id: 2, libelle: "Agence Est", adresse: "18 avenue de l'Industrie, 77100 Meaux-Démo", lat: 48.96, lon: 2.88, is_principale: false, actif: true },
  { id: 3, client_id: 6, libelle: "Épinay", adresse: "2 rue Pasteur, 93800 Épinay-sur-Seine", lat: 48.955, lon: 2.313, is_principale: true, actif: true },
  { id: 4, client_id: 6, libelle: "Noisy", adresse: "6 rue de la Plaine, TSA 40001, 93160 Noisy-le-Grand", lat: 48.851, lon: 2.533, is_principale: false, actif: true },
];

/* -------------------------------------------------------------------- Articles */
const nextArticleId = makeCounter(7);
export const ARTICLES: Article[] = [
  { id: 1, nom: "Grave", commentaire_interne: "0/31,5 · granulométrie en commentaire interne uniquement", unites: ["t", "m3"], densite_t_m3: 1.8, poids_unitaire_t: null, actif: true },
  { id: 2, nom: "Terre végétale", commentaire_interne: "Vérifier humidité avant pesée", unites: ["t", "m3"], densite_t_m3: 1.4, poids_unitaire_t: null, actif: true },
  { id: 3, nom: "Enrobé à chaud 0/10", commentaire_interne: "Livraison avant 11h impérative (refroidissement)", unites: ["t"], densite_t_m3: null, poids_unitaire_t: null, actif: true },
  { id: 4, nom: "Bordure béton T2", commentaire_interne: "Vendue à l'unité, palette de 40", unites: ["unite"], densite_t_m3: null, poids_unitaire_t: 0.032, actif: true },
  { id: 5, nom: "DIB (déchets industriels banals)", commentaire_interne: null, unites: ["t", "m3", "unite"], densite_t_m3: null, poids_unitaire_t: null, actif: true },
  // beta.38 : scénario aller / retour (gravats au départ du chantier, sable au retour).
  { id: 6, nom: "Gravats", commentaire_interne: null, unites: ["t", "m3", "benne"], densite_t_m3: 1.6, poids_unitaire_t: null, actif: true },
  { id: 7, nom: "Sable", commentaire_interne: null, unites: ["t", "m3", "benne"], densite_t_m3: 1.5, poids_unitaire_t: null, actif: true },
];

/* ------------------------------------------------------------------ Matériels */
const nextMaterielId = makeCounter(5);
export const MATERIELS: Materiel[] = [
  { id: 1, libelle: "15 t 6×4 bi-benne grue", actif: true },
  { id: 2, libelle: "20 t 8×4 bi-benne", actif: false },
  { id: 3, libelle: "20 t 8×4 bi-benne grue", actif: true },
  { id: 4, libelle: "20 t 8×4 ampliroll grue", actif: true },
  { id: 5, libelle: "Mini-pelle sur chenilles 2–2,8 t", actif: true },
];

/* ----------------------------------------------------------------- Prestations */
const nextPrestationId = makeCounter(5);
export const PRESTATIONS: Prestation[] = [
  { id: 1, libelle: "Jour de régie avec chauffeur", unite_defaut: "jour", commentaire_interne: null, actif: true },
  { id: 2, libelle: "Heure supplémentaire jour", unite_defaut: "heure", commentaire_interne: null, actif: true },
  { id: 3, libelle: "Heure supplémentaire nuit", unite_defaut: "heure", commentaire_interne: null, actif: true },
  { id: 4, libelle: "Heure supplémentaire week-end", unite_defaut: "heure", commentaire_interne: null, actif: true },
  { id: 5, libelle: "Astreinte", unite_defaut: "unite", commentaire_interne: null, actif: true },
];

/* ---------------------------------------------------------------- Utilisateurs */
const nextUtilisateurId = makeCounter(5);
export const UTILISATEURS: Utilisateur[] = [
  { id: 1, email: "demo.chauffeur@kerlam.fr", role: "chauffeur", roles: ["chauffeur"], nom: "Marc Dubreuil", actif: true },
  { id: 2, email: "demo.bureau@kerlam.fr", role: "bureau", roles: ["bureau"], nom: "Lucie Perrin", actif: true },
  { id: 3, email: "demo.directeur@kerlam.fr", role: "bureau", roles: ["bureau", "chauffeur"], nom: "Amine Cherif", actif: true },
  { id: 4, email: "fatou.diallo@kerlam.fr", role: "chauffeur", roles: ["chauffeur"], nom: "Fatou Diallo", actif: true },
  { id: 5, email: "ancien.compte@kerlam.fr", role: "desactive", roles: [], nom: "Compte désactivé", actif: false },
];

/* ------------------------------------------------------------------- Réglages */
export const REGLAGES: Reglage[] = [
  { cle: "signature_envoi_auto", valeur: "false", libelle: "Envoi en signature : manuel (bouton) uniquement — jamais automatique" },
  { cle: "documenso_cc_contact", valeur: "contact@kerlam-demo.fr", libelle: "Copie des mails finaux de signature électronique à cette adresse" },
  { cle: "alerte_jours", valeur: "60", libelle: "Nombre de jours avant échéance déclenchant une alerte" },
  { cle: "carte_conducteur_retard_jours", valeur: "28", libelle: "Retard max de téléchargement de la carte conducteur" },
];

/* ---------------------------------------------------------- Lettres de voiture */
function addDays(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() + n);
  const pad = (x: number) => String(x).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function nowIsoAt(hh: number, mm: number): string {
  const d = new Date();
  d.setHours(hh, mm, 0, 0);
  return d.toISOString();
}

const nextLvId = makeCounter(5);
export const LETTRES_VOITURE: LettreVoiture[] = [
  {
    id: 1, numero: "KER-03041", date_etablissement: todayIso(), date_prise_en_charge: todayIso(),
    expediteur: "KERLAM", destinataire: "KERLAM", dest_identique: true,
    camion_id: 1, chauffeur_id: 1, client_id: 1, projet_id: 1, contact_id: 1, heures_regie: null,
    heures: [{ debut: "08:00", fin: "12:00" }, { debut: "13:00", fin: "17:00" }],
    // beta.26 : les lettres démo appartiennent au profil démo actif (demo.directeur)
    // pour que la vue chauffeur (filtrée par owner_email) reste peuplée. La
    // non-fuite vers un autre propriétaire est couverte par lv-visibility.test.mjs.
    statut: "en_cours", preparee: false, owner_email: "demo.directeur@kerlam.fr", deleted_at: null,
  },
  {
    id: 2, numero: "KER-03042", date_etablissement: todayIso(), date_prise_en_charge: todayIso(),
    expediteur: "KERLAM", destinataire: "KERLAM", dest_identique: true,
    camion_id: 2, chauffeur_id: 2, client_id: 1, projet_id: 1, contact_id: 1, heures_regie: null,
    heures: [{ debut: "06:45", fin: "15:15" }],
    statut: "a_signer", preparee: false, owner_email: "demo.directeur@kerlam.fr", deleted_at: null,
  },
  {
    // 0039 : une lettre préparée par le bureau est numérotée dès sa création.
    id: 3, numero: "KER-03045", date_etablissement: addDays(1), date_prise_en_charge: null,
    expediteur: "KERLAM", destinataire: "KERLAM", dest_identique: true,
    camion_id: 3, chauffeur_id: 3, client_id: 1, projet_id: 1, contact_id: 1, heures_regie: null,
    heures: null,
    statut: "preparee", preparee: true, owner_email: "demo.directeur@kerlam.fr", deleted_at: null,
  },
  // beta.23.2 : lettre d'un AUTRE contact signataire (Julien Masse, client 2) pour
  // illustrer l'envoi groupé multi-signataires (feuille regroupée par signataire).
  {
    id: 4, numero: "KER-03043", date_etablissement: addDays(-2), date_prise_en_charge: addDays(-2),
    expediteur: "Groupe Valoris Environnement", destinataire: "Groupe Valoris Environnement", dest_identique: true,
    camion_id: 2, chauffeur_id: 2, client_id: 2, projet_id: 2, contact_id: 2, heures_regie: null,
    heures: [{ debut: "08:00", fin: "16:00" }],
    statut: "a_signer", preparee: false, owner_email: "demo.directeur@kerlam.fr", deleted_at: null,
  },
  // beta.33.6 : une lettre DÉJÀ signée (bouton « Signer » toujours masqué dessus).
  // Masquée par défaut dans « Mes LV » (case « Signées » pour l'afficher).
  {
    id: 5, numero: "KER-03040", date_etablissement: addDays(-5), date_prise_en_charge: addDays(-5),
    expediteur: "KERLAM", destinataire: "KERLAM", dest_identique: true,
    camion_id: 1, chauffeur_id: 1, client_id: 1, projet_id: 1, contact_id: 1, heures_regie: null,
    heures: [{ debut: "08:00", fin: "16:00" }],
    statut: "signee", preparee: false, owner_email: "demo.directeur@kerlam.fr", deleted_at: null,
  },
];

const nextTourId = makeCounter(3);
export const TOURS: Tour[] = [
  // beta.28 : le déchargement du 1er tour est une ADRESSE DE CHANTIER libre (pas un
  // site permanent) -> alimente « Chantiers récents » et illustre la saisie libre.
  { id: 1, lv_id: 1, ordre: 1, heure_depart: nowIsoAt(7, 45), gps_lat: null, gps_lon: null, site_chargement_id: 1, site_dechargement_id: null, dechargement_adresse: "18 rue du Chantier, 77400 Lagny-sur-Marne", dechargement_lat: 48.8773, dechargement_lon: 2.705, expediteur: null, destinataire: null, deleted_at: null, created_at: nowIsoAt(7, 45) },
  { id: 2, lv_id: 2, ordre: 1, heure_depart: nowIsoAt(7, 0), gps_lat: null, gps_lon: null, site_chargement_id: 4, site_dechargement_id: 2, expediteur: null, destinataire: null, deleted_at: null, created_at: nowIsoAt(7, 0) },
  // beta.37 : un chargement passé au départ de Veolia (lettre signée KER-03040)
  // -> reprise de ses lignes quand un tour part de Veolia (beta.34 / beta.37).
  { id: 3, lv_id: 5, ordre: 1, heure_depart: null, gps_lat: null, gps_lon: null, site_chargement_id: 13, site_dechargement_id: 2, expediteur: null, destinataire: null, deleted_at: null, created_at: nowIsoAt(6, 30) },
];

const nextLigneId = makeCounter(4);
export const TOUR_LIGNES: TourLigne[] = [
  { id: 1, tour_id: 1, article_id: 1, quantite: 3.5, unite: "t" },
  { id: 2, tour_id: 1, article_id: 2, quantite: 1, unite: "m3" },
  { id: 3, tour_id: 2, article_id: 4, quantite: 20, unite: "unite" },
  { id: 4, tour_id: 3, article_id: 5, quantite: 1, unite: "benne" },
];

/* ---------------------------------------------------- Prestations d'une lettre */
const nextLvPrestationId = makeCounter(2);
export const LV_PRESTATIONS: LvPrestation[] = [
  { id: 1, lv_id: 1, prestation_id: 1, quantite: 1, unite: "jour", materiel_id: 1, ordre: 1 },
  { id: 2, lv_id: 2, prestation_id: 2, quantite: 2, unite: "heure", materiel_id: 2, ordre: 1 },
];

/* ------------------------------------------------------------------- Helpers */
export type DemoIdKind =
  | "camion"
  | "chauffeur"
  | "client"
  | "contact"
  | "projet"
  | "site"
  | "article"
  | "materiel"
  | "prestation"
  | "lvPrestation"
  | "utilisateur"
  | "lv"
  | "tour"
  | "ligne";

export function nextId(kind: DemoIdKind): number {
  switch (kind) {
    case "camion": return nextCamionId();
    case "chauffeur": return nextChauffeurId();
    case "client": return nextClientId();
    case "contact": return nextContactId();
    case "projet": return nextProjetId();
    case "site": return nextSiteId();
    case "article": return nextArticleId();
    case "materiel": return nextMaterielId();
    case "prestation": return nextPrestationId();
    case "lvPrestation": return nextLvPrestationId();
    case "utilisateur": return nextUtilisateurId();
    case "lv": return nextLvId();
    case "tour": return nextTourId();
    case "ligne": return nextLigneId();
    default: throw new Error("nextId: type inconnu " + String(kind));
  }
}

export function cloneSeed<T>(v: T): T {
  return clone(v);
}

export const DEMO_PROFILE: Profil = {
  id: 3,
  email: "demo.directeur@kerlam.fr",
  role: "bureau",
  roles: ["bureau", "chauffeur"],
  nom: "Amine Cherif",
  actif: true,
};

export const DEMO_CHAUFFEUR: Chauffeur = CHAUFFEURS[0]; // Marc Dubreuil, aligné sur la LV n°1 de démo

// PDF 1 page VALIDE (xref correct) pour la démo/captures de la visionneuse
// intégrée (beta.21) : pas de worker en mode démo, mais pdf.js doit pouvoir le
// rendre. Décodé en Blob par data.ts (workerLvPdf).
export const DEMO_PDF_B64: string =
  "JVBERi0xLjQKMSAwIG9iago8PCAvVHlwZSAvQ2F0YWxvZyAvUGFnZXMgMiAwIFIgPj4KZW5kb2JqCjIgMCBvYmoKPDwgL1R5cGUgL1BhZ2VzIC9LaWRzIFszIDAgUl0gL0NvdW50IDEgPj4KZW5kb2JqCjMgMCBvYmoKPDwgL1R5cGUgL1BhZ2UgL1BhcmVudCAyIDAgUiAvTWVkaWFCb3ggWzAgMCA1OTUgODQyXSAvUmVzb3VyY2VzIDw8IC9Gb250IDw8IC9GMSA1IDAgUiA+PiA+PiAvQ29udGVudHMgNCAwIFIgPj4KZW5kb2JqCjQgMCBvYmoKPDwgL0xlbmd0aCAxMTQgPj4Kc3RyZWFtCkJUIC9GMSAyNCBUZiA2MCA3NjAgVGQgKExldHRyZSBkZSB2b2l0dXJlIC0gREVNTykgVGogMCAtNDAgVGQgL0YxIDE0IFRmIChBcGVyY3UgUERGIGludGVncmUgLSBib24ua2VybGFtLmZyKSBUaiBFVAplbmRzdHJlYW0KZW5kb2JqCjUgMCBvYmoKPDwgL1R5cGUgL0ZvbnQgL1N1YnR5cGUgL1R5cGUxIC9CYXNlRm9udCAvSGVsdmV0aWNhID4+CmVuZG9iagp4cmVmCjAgNgowMDAwMDAwMDAwIDY1NTM1IGYgCjAwMDAwMDAwMDkgMDAwMDAgbiAKMDAwMDAwMDA1OCAwMDAwMCBuIAowMDAwMDAwMTE1IDAwMDAwIG4gCjAwMDAwMDAyNDEgMDAwMDAgbiAKMDAwMDAwMDQwNiAwMDAwMCBuIAp0cmFpbGVyCjw8IC9TaXplIDYgL1Jvb3QgMSAwIFIgPj4Kc3RhcnR4cmVmCjQ3NgolJUVPRg==";

export const DEMO_ADDRESS_SUGGESTIONS: AddressSuggestion[] = [
  { label: "12 avenue des Peupliers, 77400 Lagny-Démo", lat: 48.879, lon: 2.711 },
  { label: "4 rue des Tanneries, 93160 Noisy-Démo", lat: 48.846, lon: 2.554 },
  { label: "27 rue du Port, 93460 Gournay-Démo", lat: 48.87, lon: 2.585 },
];
