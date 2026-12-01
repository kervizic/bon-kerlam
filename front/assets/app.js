/* app.js — coquille applicative bon.kerlam.fr (module ES).
 *
 * Depuis la 0.1.0-beta.3, tous les écrans du menu bureau (Tableau de bord,
 * Planning, Projets, Clients + Contacts, Sites, Camions, Chauffeurs + documents
 * réglementaires, Articles, Utilisateurs, Réglages) sont du vrai CRUD autosave
 * sur le schéma `api` (via assets/data.js), au même niveau que "Aujourd'hui" /
 * "Mes LV" / "Contrôle". L'accès aux données passe TOUJOURS par `./data.js`
 * (jamais directement par supabase-client.js) : c'est cette façade qui bascule
 * silencieusement vers le jeu de données fictif du mode démo (`?demo=1`, cf.
 * assets/demo-data.js) sans qu'aucun code ici n'ait besoin de le savoir.
 *
 * Limitations connues (volontaires, documentées dans README.md) :
 * - Le choix d'appli de navigation (Google Maps / Waze / Plans) est une
 *   préférence LOCALE (localStorage) : la RLS réserve l'écriture de
 *   bon.chauffeurs au rôle bureau, un chauffeur ne peut donc pas persister
 *   lui-même cette préférence côté serveur depuis ce shell.
 * - L'undo "serveur" (création/suppression de tour ou de ligne) s'appuie sur
 *   api.lv_undo, qui défait le dernier changement tracé en audit côté Postgres ;
 *   son "redo" recharge simplement l'état courant (pas de vrai rejouable
 *   côté serveur). L'undo "champ" (saisie de texte/select), lui, est pleinement
 *   réversible côté client (undo ET redo), y compris sur tous les nouveaux
 *   écrans bureau qui réutilisent wireAutosaveField.
 * - Ctrl+Z / Ctrl+Maj+Z sont interceptés globalement pour piloter la pile
 *   d'undo applicative : l'undo natif du navigateur dans un champ texte est
 *   donc volontairement désactivé au profit de cette pile.
 * - La fusion d'articles (bouton "Fusionner avec…") n'a pas d'équivalent RPC
 *   côté SQL (cf. supabase/migrations) : stub bureau qui l'indique clairement
 *   plutôt que de faire semblant.
 * - Les endpoints bon-worker (/worker/signature/envoi-groupe,
 *   /worker/chauffeur/{id}/depart) exigent un jeton IA dédié (X-AI-Token, cf.
 *   worker/app/auth.py) non disponible depuis ce shell navigateur ; l'appel est
 *   tenté avec le jeton de session Supabase et échoue proprement (message clair)
 *   si le serveur le refuse — c'est un point d'intégration hors périmètre front.
 */

import {
  sb,
  isDemoMode,
  demoScreenParam,
  demoThemeParam,
  getSession,
  onAuthStateChange,
  signInWithGoogle,
  sendEmailOtp,
  verifyEmailOtp,
  signOut,
  webauthnSupported,
  registerPasskey,
  signInWithPasskey,
  listPasskeys,
  deletePasskey,
  getProfil,
  getChauffeurByEmail,
  getLvDuJour,
  getLv,
  createLv,
  updateLv,
  getTours,
  createTour,
  updateTour,
  deleteTour,
  getLignes,
  listLignePhotos,
  uploadLignePhoto,
  deleteLignePhoto,
  signedUrlsLignePhotos,
  listDocumentsChauffeur,
  sendDocumentOp,
  signedUrlsDocuments,
  rpcDocumentsCompteChauffeur,
  createLigne,
  updateLigne,
  deleteLigne,
  listArticles,
  listArticlesAll,
  listCamions,
  listClients,
  listProjets,
  listContacts,
  listSites,
  listChauffeurs,
  listUtilisateurs,
  listReglages,
  listLettresVoiture,
  listPlanningLv,
  createProjet,
  updateProjet,
  listLvProjets,
  linkLvProjet,
  unlinkLvProjet,
  createClient,
  updateClient,
  createContact,
  updateContact,
  deleteContact,
  createSite,
  updateSite,
  createCamion,
  updateCamion,
  createChauffeur,
  updateChauffeur,
  createArticle,
  updateArticle,
  rpcFusionnerArticle,
  listPrestations,
  listPrestationsAll,
  listMateriels,
  createPrestation,
  updatePrestation,
  getPrestationsLv,
  createPrestationLigne,
  updatePrestationLigne,
  deletePrestationLigne,
  rpcDernierePrestation,
  rpcDerniereQuantiteEstimee,
  createUtilisateur,
  updateUtilisateur,
  upsertReglage,
  workerEnvoiGroupe,
  workerChauffeurDepart,
  workerLvPdf,
  workerSignatureWarm,
  workerSignatureSurPlace,
  workerSignatureCancel,
  workerSignatureResend,
  workerSignatureParMail,
  workerLvRecap,
  workerSignatureSync,
  searchAddress,
  reverseAddress,
  rpcPrefill,
  rpcSitesPour,
  rpcAdressesChantier,
  rpcDernierChargementLignes,
  rpcLvUndo,
  rpcSetDerniereUnite,
  rpcDernieresHeures,
  rpcLvSupprimer,
  rpcLvSupprimerLot,
  rpcLvRestaurer,
  listCorbeille,
  todayIso,
} from "./data.js?v=382";

// beta.22 : société -> adresses, fusion réversible, détection de doublons.
import {
  listClientAdresses, createClientAdresse, updateClientAdresse, deleteClientAdresse,
  listSiteSocietes, createSiteSociete, updateSiteSociete,
  rpcFusionnerClients, rpcFusionnerSites, rpcFusionnerSiteSocietes, rpcFusionAnnuler,
  listDoublonsClients, listDoublonsSites, listFusions,
} from "./data.js?v=382";

import { initInstall } from "./install.js?v=382";
import { UndoStack } from "./undo-stack.js?v=382";
import { PdfCache, shouldCachePdf, formatGeneratedAt } from "./pdf-cache.js?v=382";
import { statutLabel, lvBadge } from "./status-labels.js?v=382";
import { groupBySignataire, signatureBatches } from "./signature-group.js?v=382";
import { swipeActionsFor, attachSwipe, closeOpenSwipe } from "./swipe-actions.js?v=382";
import {
  recentChantiers, buildCompletion, swapPatch, addressPatch, sitePatch,
  endpointLabel, endpointLatLon, coordsForText,
} from "./tour-address.js?v=382";
import {
  peutReprendre, lignesReprises, uniteLabel, isLigneVide, newDraftLigne,
  draftLigneDoitEtreEnregistree, tourPrecedent, chargementDepuisPrecedent, cleChargement,
  UNITE_PAR_DEFAUT, sensOf, lignesDuSens, lieuDeChargement,
} from "./tour-prefill.js?v=382";
import { createLinePhotos } from "./line-photos.js?v=382";
import { createMyDocuments } from "./my-documents.js?v=382";
import { strokesBBox, exportLayout } from "./signature-pad.js?v=382";
// pdf-viewer.js (et pdf.js) chargés en import DYNAMIQUE à la 1re ouverture (g).
import { enhanceSelect, refreshCombobox, ensureOption, normalizeText as cbNormalizeText } from "./combobox.js?v=382";
import { initTooltips } from "./tooltips.js?v=382";
import { stripSocietePrefix } from "./site-label.js?v=382";
import { lvCompleteness, entityMissingFields } from "./completeness.js?v=382";
import { filterLettresForView } from "./lv-visibility.js?v=382";

/* ============================================================== IndexedDB == */
/* Deux object stores :
 *  - "cache" (clé/valeur) : dernier instantané connu (LV du jour) pour l'écran
 *    Contrôle, qui doit pouvoir s'afficher hors-ligne.
 *  - "queue" (autoIncrement) : écritures en attente quand le réseau a coupé en
 *    plein milieu d'une saisie (cf. window.bonSync plus bas).
 */
const DB_NAME = "bon-kerlam";
const DB_VERSION = 2;
let dbPromise = null;

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("cache")) db.createObjectStore("cache");
      if (!db.objectStoreNames.contains("queue")) {
        db.createObjectStore("queue", { keyPath: "id", autoIncrement: true });
      }
      // "pdfcache" (clé/valeur) : PDF des lettres non signées du chauffeur, pour
      // l'affichage hors ligne (g). Purgé à la déconnexion.
      if (!db.objectStoreNames.contains("pdfcache")) db.createObjectStore("pdfcache");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

async function idbGet(store, key) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, "readonly");
    const req = tx.objectStore(store).get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbSet(store, key, value) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, "readwrite");
    tx.objectStore(store).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function idbAdd(store, value) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, "readwrite");
    const req = tx.objectStore(store).add(value);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbDelete(store, key) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, "readwrite");
    tx.objectStore(store).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function idbAll(store) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, "readonly");
    const req = tx.objectStore(store).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

async function idbKeys(store) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, "readonly");
    const req = tx.objectStore(store).getAllKeys();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

/* ---------------------------------------- Cache local des PDF (hors ligne, g) == */
const pdfCache = new PdfCache({
  get: (k) => idbGet("pdfcache", k),
  put: (k, v) => idbSet("pdfcache", k, v),
  delete: (k) => idbDelete("pdfcache", k),
  keys: () => idbKeys("pdfcache"),
});

/* ================================================= File de synchro sortante == */
/* window.bonSync.queueLength est lu par assets/app-version.js : on ne recharge
 * jamais le shell tant que cette file n'est pas vide. */
window.bonSync = window.bonSync || { queueLength: 0, pendingSaves: 0 };

async function refreshQueueLength() {
  const items = await idbAll("queue").catch(() => []);
  window.bonSync.queueLength = items.length;
  window.dispatchEvent(new CustomEvent("bonsync:change", { detail: { length: items.length } }));
  return items.length;
}

async function enqueueWrite(op) {
  await idbAdd("queue", { ...op, createdAt: Date.now() });
  await refreshQueueLength();
  scheduleFlush();
}

let flushTimer = null;
function scheduleFlush() {
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    flushQueue();
  }, 1500);
}

const REMOTE_UPDATERS = {
  lettres_voiture: updateLv,
  tours: updateTour,
  tour_lignes: updateLigne,
  lv_prestations: updatePrestationLigne,
  prestations: updatePrestation,
  projets: updateProjet,
  clients: updateClient,
  contacts: updateContact,
  sites: updateSite,
  camions: updateCamion,
  chauffeurs: updateChauffeur,
  articles: updateArticle,
  utilisateurs: updateUtilisateur,
};

async function applyOp(op) {
  const fn = REMOTE_UPDATERS[op.table];
  if (!fn) throw new Error("Opération de file inconnue : " + op.table);
  return fn(op.id, op.patch);
}

async function flushQueue() {
  if (!navigator.onLine) return;
  const items = await idbAll("queue").catch(() => []);
  for (const item of items) {
    try {
      await applyOp(item);
      await idbDelete("queue", item.id);
    } catch (err) {
      console.warn("[app] flushQueue: échec, nouvelle tentative plus tard", err);
      break; // on garde l'ordre FIFO : on ne saute pas un item en échec
    }
  }
  await refreshQueueLength();
  setSyncState(window.bonSync.queueLength > 0 ? "offline" : "saved");
}

window.addEventListener("online", flushQueue);
setInterval(flushQueue, 30000);

/* ---------------------------------------------------------- Indicateur global */
const syncIndicatorEl = document.getElementById("sync-indicator");
function setSyncState(state) {
  syncIndicatorEl.classList.remove("sync-saved", "sync-sending", "sync-offline");
  let pending = 0;
  try { pending = (window.bonSync && window.bonSync.queueLength) || 0; } catch (e) { /* noop */ }
  const label =
    state === "sending" ? "Envoi en cours" :
    state === "offline" ? `Hors ligne – ${pending} en attente` : "Enregistré";
  syncIndicatorEl.classList.add("sync-" + (state === "sending" ? "sending" : state === "offline" ? "offline" : "saved"));
  const txt = syncIndicatorEl.querySelector(".sync-text");
  if (txt) txt.textContent = label; else syncIndicatorEl.textContent = label;
  syncIndicatorEl.setAttribute("aria-label", label);
}

async function patchRemote(table, id, patch) {
  try {
    const fn = REMOTE_UPDATERS[table];
    if (!fn) throw new Error("Table inconnue: " + table);
    await fn(id, patch);
  } catch (err) {
    if (isNetworkError(err)) {
      await enqueueWrite({ table, id, patch });
      return; // mis en file : pas une erreur pour l'appelant, juste "hors ligne"
    }
    reportIfVersionMismatch(err);
    throw err;
  }
}

function isNetworkError(err) {
  return err instanceof TypeError || (err && /network|fetch|failed to fetch/i.test(err.message || ""));
}

function reportIfVersionMismatch(err) {
  const msg = ((err && (err.message || err.details)) || "") + "";
  if (/schema cache|PGRST20[0-9]|406 not acceptable/i.test(msg)) {
    window.dispatchEvent(new CustomEvent("bon:api-version-mismatch"));
  }
}

/* -------------------------------------------------------------- Champ autosave */
const debounceTimers = new WeakMap();
// beta.38.2 : enregistrements en attente (délai de frappe + requête en cours). Lu par
// app-version.js : la mise à jour automatique ne recharge JAMAIS tant qu'il en reste
// (sinon la dernière saisie, encore dans son délai de 600 ms, serait perdue).
const pendingSaves = new Set();
function setPendingSave(el, on) {
  const before = pendingSaves.size;
  if (on) pendingSaves.add(el); else pendingSaves.delete(el);
  window.bonSync.pendingSaves = pendingSaves.size;
  if (before !== pendingSaves.size) {
    try { window.dispatchEvent(new CustomEvent("bonsync:change")); } catch (e) { /* noop */ }
  }
}
function autosaveField(el, { debounceMs = 600, save } = {}) {
  const handler = () => {
    setSyncState("sending");
    clearTimeout(debounceTimers.get(el));
    setPendingSave(el, true);
    const t = setTimeout(async () => {
      try {
        await save(el.value);
        setSyncState(window.bonSync.queueLength > 0 ? "offline" : "saved");
      } catch (err) {
        console.error("[app] autosave en échec", err);
        setSyncState(window.bonSync.queueLength > 0 ? "offline" : "saved");
      } finally {
        if (debounceTimers.get(el) === t) setPendingSave(el, false);
      }
    }, debounceMs);
    debounceTimers.set(el, t);
  };
  el.addEventListener("input", handler);
  el.addEventListener("change", handler);
}

function wireAutosaveField(el, { table, id, ensureId, field, transform }) {
  let baseline = null;
  el.addEventListener("focus", () => {
    baseline = el.value;
  });
  autosaveField(el, {
    save: async (value) => {
      const recId = ensureId ? await ensureId() : id;
      if (!recId) return;
      const v = transform ? transform(value) : value === "" ? null : value;
      await patchRemote(table, recId, { [field]: v });
    },
  });
  el.addEventListener("blur", () => {
    if (baseline !== null && baseline !== el.value) {
      const prev = baseline;
      const next = el.value;
      pushUndo({
        kind: "field",
        undo: async () => {
          el.value = prev;
          el.dispatchEvent(new Event("input"));
        },
        redo: async () => {
          el.value = next;
          el.dispatchEvent(new Event("input"));
        },
      });
    }
    baseline = null;
  });
}

function toIntOrNull(v) {
  return v === "" || v == null ? null : parseInt(v, 10);
}
function toFloatOrNull(v) {
  return v === "" || v == null ? null : parseFloat(v);
}
// Quantités : virgule décimale française affichée (3,5) ET acceptée en saisie.
function frQty(v) {
  return v == null || v === "" ? "" : String(v).replace(".", ",");
}
function parseFrFloat(v) {
  if (v == null) return null;
  const s = String(v).replace(",", ".").trim();
  if (s === "") return null;
  const n = parseFloat(s);
  return isNaN(n) ? null : n;
}

/* --------------------------------------------------------------------- Undo */
/* Annulation uniquement (pas de « refaire »). Le bouton « Annuler » n'apparaît
 * QUE dans un formulaire et SEULEMENT après une modification (masqué si la pile
 * est vide). La pile est remise à zéro quand on quitte le formulaire
 * (changement d'écran/onglet, cf. navigate()). Raccourci : Ctrl/Cmd+Z. */
const btnUndo = document.getElementById("btn-undo");
function refreshUndoButtons() {
  if (btnUndo) btnUndo.hidden = undoStack.isEmpty;
}
const undoStack = new UndoStack(refreshUndoButtons);

function pushUndo(entry) {
  undoStack.push(entry.undo);
}
function resetUndo() {
  undoStack.reset();
}
async function undo() {
  await undoStack.undo();
}
function pushServerUndo() {
  const lvId = state.lv && state.lv.id;
  if (!lvId) return;
  pushUndo({
    kind: "server",
    undo: async () => {
      await rpcLvUndo(lvId);
      await loadToursFor(state.lv);
    },
  });
}

/* --------------------------------------------------------------------- Thème */
const THEME_KEY = "bon_theme";
function getStoredTheme() {
  try {
    return localStorage.getItem(THEME_KEY) || "auto";
  } catch (e) {
    return "auto";
  }
}
function applyTheme(theme) {
  if (theme === "auto") document.documentElement.removeAttribute("data-theme");
  else document.documentElement.setAttribute("data-theme", theme);
  document.querySelectorAll('input[name="theme"]').forEach((r) => {
    r.checked = r.value === theme;
  });
}
function setTheme(theme) {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch (e) {}
  applyTheme(theme);
}

/* --------------------------------------------------------- Appli de navigation */
/* Préférence locale uniquement : cf. note de limitation en tête de fichier. */
const NAV_APP_KEY = "bon_nav_app";
function getNavApp() {
  try {
    const stored = localStorage.getItem(NAV_APP_KEY);
    if (stored) return stored;
  } catch (e) {}
  return (state.chauffeur && state.chauffeur.nav_app) || "google_maps";
}
function setNavApp(v) {
  try {
    localStorage.setItem(NAV_APP_KEY, v);
  } catch (e) {}
}
function buildNavUrl(lat, lon) {
  const navApp = getNavApp();
  if (navApp === "waze") return `https://waze.com/ul?ll=${lat},${lon}&navigate=yes`;
  if (navApp === "apple_plans") return `https://maps.apple.com/?daddr=${lat},${lon}`;
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}`;
}
function updateNavLink(anchor, site) {
  if (site && site.lat != null && site.lon != null) {
    anchor.href = buildNavUrl(site.lat, site.lon);
    anchor.hidden = false;
  } else {
    anchor.hidden = true;
  }
}

/* -------------------------------------------------------------------- État == */
const state = {
  session: null,
  profil: null,
  roles: [],
  chauffeur: null,
  refs: { camions: [], clients: [], projets: [], contacts: [], articles: [], sites: [], chauffeurs: [], prestations: [], materiels: [] },
  prestations: [], // lignes de prestation de la lettre courante
  pendingPrestation: null, // prestation reportée en attente de persistance (nouvelle lettre)
  lv: null,
  tours: [],
  prefillData: {},
  route: "dashboard",
  mode: "chauffeur", // vue active : "chauffeur" (défaut) | "bureau"
  reglages: {},
  planningSelection: new Set(),
  sitePickerTarget: null, // <select> actuellement ciblé par la feuille de choix de site
};

/* beta.35 : photos « Avant » / « Après » par ligne de marchandise. */
const linePhotos = createLinePhotos({
  api: {
    list: listLignePhotos,
    upload: uploadLignePhoto,
    remove: deleteLignePhoto,
    signedUrls: signedUrlsLignePhotos,
  },
  getContext: () => ({ lv: state.lv, email: state.profil ? state.profil.email : null }),
  demo: isDemoMode(),
  onCountChange: (tourId) => {
    const card = document.querySelector(`#tours-list [data-tour-id="${tourId}"]`);
    if (card && card.classList.contains("is-collapsed") && typeof card._buildSummary === "function") card._buildSummary();
  },
  onError: (msg) => showToast(msg),
});
let linePhotosStarted = false;

/* beta.36 : « Mes documents » (documents personnels : propriétaire + admin). */
const myDocs = createMyDocuments({
  api: {
    list: listDocumentsChauffeur,
    send: sendDocumentOp,
    signedUrls: signedUrlsDocuments,
    account: rpcDocumentsCompteChauffeur,
  },
  getContext: () => ({
    email: state.profil ? state.profil.email : null,
    userId: state.profil ? state.profil.id : null,
    isAdmin: hasRole("admin"),
  }),
  demo: isDemoMode(),
  onError: (msg) => showToast(msg),
});

const ROUTES = [
  "dashboard", "today", "mes-lv", "reglages",
  "lv", "planning", "projets", "clients", "sites", "camions",
  "chauffeurs", "articles", "prestations", "utilisateurs",
  "mes-documents",
];
// Routes communes aux deux modes (ne basculent pas Chauffeur <-> Bureau).
const SHARED_ROUTES = ["reglages", "mes-documents"];

function hasRole(role) {
  return state.roles.includes(role);
}

/* ------------------------------------------------- Vue Chauffeur | Bureau (d) ==
 * Le mode pilote la navigation (barre d'onglets, menu latéral, tiroir « Plus »).
 * Défaut « chauffeur » pour TOUS les utilisateurs au premier lancement ; dernier
 * mode mémorisé sur l'appareil (localStorage). Le sélecteur n'est visible que
 * pour les rôles bureau et ne donne AUCUN droit (la RLS reste la seule autorité).
 */
const VIEW_MODE_KEY = "bon_view_mode";
const CHAUFFEUR_ROUTES = ["today", "mes-lv"]; // reglages est commun aux deux modes

function canSwitchMode() {
  return hasRole("bureau");
}
function getStoredMode() {
  try {
    const m = localStorage.getItem(VIEW_MODE_KEY);
    if (m === "bureau" || m === "chauffeur") return m;
  } catch (e) { /* localStorage indisponible : on retombe sur le défaut */ }
  return "chauffeur";
}
function persistMode(mode) {
  try {
    localStorage.setItem(VIEW_MODE_KEY, mode);
  } catch (e) { /* noop */ }
}
function defaultRouteForMode(mode = state.mode) {
  // Accueil chauffeur (f) = liste des lettres non signées ; bureau = tableau.
  return mode === "bureau" ? "dashboard" : "mes-lv";
}
function applyModeUi() {
  const mode = state.mode;
  document.body.classList.toggle("mode-chauffeur", mode === "chauffeur");
  document.body.classList.toggle("mode-bureau", mode === "bureau");
  document.querySelectorAll(".mode-seg").forEach((b) => {
    b.setAttribute("aria-pressed", b.dataset.mode === mode ? "true" : "false");
  });
}
function setMode(mode, { navigateDefault = true } = {}) {
  if (!canSwitchMode()) mode = "chauffeur";
  if (mode !== "chauffeur" && mode !== "bureau") mode = "chauffeur";
  const changed = state.mode !== mode;
  state.mode = mode;
  persistMode(mode);
  applyModeUi();
  if (changed) resetUndo(); // pile d'annulation remise à zéro au changement de mode
  if (navigateDefault) navigate(defaultRouteForMode(mode));
}
function initModeForUser() {
  const canSwitch = canSwitchMode();
  document.body.classList.toggle("can-switch-mode", canSwitch);
  const switchHeader = document.getElementById("mode-switch-header");
  const switchDrawer = document.getElementById("mode-switch-drawer");
  if (switchHeader) switchHeader.hidden = !canSwitch;
  if (switchDrawer) switchDrawer.hidden = !canSwitch;
  state.mode = canSwitch ? getStoredMode() : "chauffeur";
  applyModeUi();
}
// Bascule le mode pour qu'il corresponde à la route demandée (cohérence nav).
function maybeSwitchModeForRoute(route) {
  if (!canSwitchMode() || SHARED_ROUTES.includes(route)) return;
  const wanted = CHAUFFEUR_ROUTES.includes(route) ? "chauffeur" : "bureau";
  if (state.mode !== wanted) setMode(wanted, { navigateDefault: false });
}

/* --------------------------------------------------------- Helpers d'affichage */
function formatDateFr(iso) {
  if (!iso) return "—";
  const [y, m, d] = String(iso).slice(0, 10).split("-");
  if (!y || !m || !d) return "—";
  return `${d}/${m}/${y}`;
}

function daysUntil(iso) {
  if (!iso) return null;
  const target = new Date(String(iso).slice(0, 10) + "T00:00:00");
  if (isNaN(target.getTime())) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((target - today) / 86400000);
}

// Puce de statut d'échéance : vert si lointaine, orange (surface, texte anthracite)
// si <= alerteJours, rouge si dépassée. Jamais de texte orange nu (cf. styles.css).
function statusPillHtml(iso, alerteJours = 60) {
  if (!iso) return "";
  const j = daysUntil(iso);
  if (j == null) return "";
  if (j < 0) return `<span class="status-pill status-expired">Expiré (${escapeHtml(formatDateFr(iso))})</span>`;
  if (j <= alerteJours) return `<span class="status-pill status-soon">Dans ${j} j (${escapeHtml(formatDateFr(iso))})</span>`;
  return `<span class="status-pill status-ok">${escapeHtml(formatDateFr(iso))}</span>`;
}

function getAlerteJours() {
  const v = state.reglages.alerte_jours;
  const n = v != null ? parseInt(v, 10) : NaN;
  return isNaN(n) ? 60 : n;
}

// Accordéon générique utilisé par tous les écrans bureau (Projets, Clients, Sites,
// Camions, Chauffeurs, Articles, Utilisateurs) : une carte repliée affiche
// titre + sous-titre + statut ; cliquer déplie le corps (formulaire autosave).
function createAccordionCard({ title, subtitle = "", metaHtml = "", bodyBuilder, startOpen = false }) {
  const card = document.createElement("article");
  card.className = "entity-card" + (startOpen ? " is-open" : "");

  const head = document.createElement("button");
  head.type = "button";
  head.className = "entity-card-head";
  head.innerHTML = `
    <span class="entity-card-title"><strong></strong><span></span></span>
    <span class="entity-card-meta">${metaHtml}<span class="entity-card-chevron" aria-hidden="true">▾</span></span>
  `;
  head.querySelector(".entity-card-title strong").textContent = title;
  head.querySelector(".entity-card-title span").textContent = subtitle;

  const body = document.createElement("div");
  body.className = "entity-card-body";

  head.addEventListener("click", () => {
    card.classList.toggle("is-open");
  });

  card.appendChild(head);
  card.appendChild(body);
  if (bodyBuilder) bodyBuilder(body, card);
  return card;
}

function wireFilterInput(inputEl, onFilter) {
  let t = null;
  inputEl.addEventListener("input", () => {
    clearTimeout(t);
    t = setTimeout(() => onFilter(inputEl.value.trim().toLowerCase()), 200);
  });
}

// Filtre « À compléter » des écrans bureau (beta.20) : état de la case + re-rendu.
function incompleteChecked(checkboxId) {
  const el = document.getElementById(checkboxId);
  return !!(el && el.checked);
}
function wireIncompleteToggle(checkboxId, filterInputId, render) {
  const box = document.getElementById(checkboxId);
  if (!box || box._wired) return;
  box._wired = true;
  box.addEventListener("change", () => {
    const input = document.getElementById(filterInputId);
    render(input ? input.value.trim().toLowerCase() : "");
  });
}
// Pastille rouge « À compléter » sur une fiche aux champs obligatoires manquants.
function incompletePill(kind, row) {
  const miss = entityMissingFields(kind, row);
  return miss.length
    ? `<span class="status-pill status-expired" title="Manque : ${escapeHtml(miss.join(", "))}">À compléter</span>`
    : "";
}

function fieldBlock(labelText, inputEl, ttKey) {
  const wrap = document.createElement("div");
  wrap.className = "field";
  const label = document.createElement("label");
  label.textContent = labelText;
  if (ttKey) label.dataset.tt = ttKey;
  wrap.appendChild(label);
  wrap.appendChild(inputEl);
  return wrap;
}

function makeTextInput(type, value, attrs = {}) {
  const el = document.createElement("input");
  el.type = type;
  if (value != null) el.value = value;
  // Attributs clavier / autofill iOS (e-mail, tél, nom…) passés par la fiche rapide.
  if (attrs.inputmode) el.setAttribute("inputmode", attrs.inputmode);
  if (attrs.autocomplete) el.setAttribute("autocomplete", attrs.autocomplete);
  if (attrs.autocapitalize) el.setAttribute("autocapitalize", attrs.autocapitalize);
  if (attrs.name) el.setAttribute("name", attrs.name);
  if (attrs.placeholder) el.setAttribute("placeholder", attrs.placeholder);
  return el;
}

function makeSelectInput(options, value, placeholder = "Choisir…") {
  const el = document.createElement("select");
  el.innerHTML = `<option value="">${escapeHtml(placeholder)}</option>`;
  for (const opt of options) {
    const o = document.createElement("option");
    o.value = String(opt.value);
    o.textContent = opt.label;
    el.appendChild(o);
  }
  if (value != null) el.value = String(value);
  return el;
}

/* -------------------------------------------------------------------- Utils == */
function plur(n, singulier, pluriel) {
  return `${n} ${Number(n) > 1 ? pluriel : singulier}`;
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (c) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
  ));
}

function populateSelect(selectEl, items, getValue, getLabel, placeholder = "Choisir…", getAlias = null) {
  const current = selectEl.value;
  selectEl.innerHTML = `<option value="">${escapeHtml(placeholder)}</option>`;
  for (const item of items) {
    const opt = document.createElement("option");
    opt.value = String(getValue(item));
    opt.textContent = getLabel(item);
    if (getAlias) {
      const a = getAlias(item);
      if (a) opt.dataset.alias = a;
    }
    selectEl.appendChild(opt);
  }
  if (current) selectEl.value = current;
  refreshCombobox(selectEl);
}

function findSiteById(id) {
  if (id == null || id === "") return null;
  return state.refs.sites.find((s) => String(s.id) === String(id)) || null;
}

// beta.22.2 : nom AFFICHÉ d'un client. Une société fusionnée (plusieurs adresses)
// affiche son nom de GROUPE (alias, ex. « Veolia »), pas le nom d'un de ses
// établissements (« Veolia Eau Épinay »). La raison sociale légale reste en base
// et sur le PDF (inchangée). Un client ordinaire garde sa raison sociale.
function clientDisplayName(c) {
  if (!c) return "";
  if ((c.nb_adresses || 0) > 1 && c.alias && String(c.alias).trim()) return String(c.alias).trim();
  return c.raison_sociale || "";
}
// Texte de recherche : garde la raison sociale et tous les alias trouvables même
// quand l'affichage est le nom de groupe.
function clientSearchText(c) {
  const parts = [c.raison_sociale, c.alias];
  if (Array.isArray(c.aliases)) parts.push(...c.aliases);
  return parts.filter(Boolean).join(" ");
}

async function getSiteOptionsList() {
  const clientId = document.getElementById("f-client").value;
  if (state.chauffeur && clientId) {
    try {
      const ranked = await rpcSitesPour(state.chauffeur.id, parseInt(clientId, 10));
      if (ranked && ranked.length) return ranked;
    } catch (e) {
      /* on retombe sur la liste plate */
    }
  }
  return state.refs.sites;
}

/* ============================================================ Référentiels == */
async function loadRefs() {
  const [camions, clients, projets, contacts, articles, sites, chauffeurs, prestations, materiels, reglages, siteSocietes] = await Promise.all([
    listCamions().catch((e) => { reportIfVersionMismatch(e); return []; }),
    listClients().catch((e) => { reportIfVersionMismatch(e); return []; }),
    listProjets().catch((e) => { reportIfVersionMismatch(e); return []; }),
    listContacts().catch((e) => { reportIfVersionMismatch(e); return []; }),
    listArticles().catch((e) => { reportIfVersionMismatch(e); return []; }),
    listSites().catch((e) => { reportIfVersionMismatch(e); return []; }),
    listChauffeurs().catch(() => []),
    listPrestations().catch(() => []),
    listMateriels().catch(() => []),
    listReglages().catch(() => []),
    listSiteSocietes().catch(() => []),
  ]);
  state.refs = { camions, clients, projets, contacts, articles, sites, chauffeurs, prestations, materiels, siteSocietes };
  state.reglages = Object.fromEntries(reglages.map((r) => [r.cle, r.valeur]));
  populateSelect(document.getElementById("f-camion"), camions, (c) => c.id, (c) => c.immatriculation);
  populateSelect(document.getElementById("f-client"), clients, (c) => c.id, clientDisplayName, "Choisir ou taper…", clientSearchText);
  populateSelect(document.getElementById("f-dest-client"), clients, (c) => c.id, clientDisplayName, "Choisir ou taper…", clientSearchText);
  refreshProjetContactOptions();
  enhanceHeaderComboboxes();
}

/* ======================================================= Comboboxes (beta.17) ==
 * Champs de recherche (façon Odoo) greffés sur les <select> de l'en-tête. Le
 * <select> reste la source de vérité (value + change + autosave). La dernière
 * ligne « + Créer » ouvre la fiche rapide (bottom sheet). Récents par chauffeur.
 */
let headerComboboxesReady = false;
function driverIdForRecents() {
  return state.chauffeur ? state.chauffeur.id : (state.profil ? state.profil.email : null);
}
function enhanceHeaderComboboxes() {
  if (headerComboboxesReady) {
    ["f-camion", "f-client", "f-projet", "f-contact", "f-dest-client"].forEach((idf) =>
      refreshCombobox(document.getElementById(idf))
    );
    return;
  }
  headerComboboxesReady = true;
  const di = driverIdForRecents;
  enhanceSelect(document.getElementById("f-camion"), {
    entity: "camion", driverId: di, placeholder: "Choisir ou taper…",
  });
  enhanceSelect(document.getElementById("f-client"), {
    entity: "client", driverId: di, placeholder: "Choisir ou taper…",
    createLabel: "un client",
    onCreate: (text) => openQuickCreate("client", text),
    onEdit: (value) => openQuickCreate("client", "", value),
    canEdit: () => true,
  });
  // beta.30 : l'ancien combobox mono-projet est remplacé par les puces « Projets »
  // (sélection multiple via la feuille plein écran). #f-projet reste caché, non câblé.
  enhanceSelect(document.getElementById("f-contact"), {
    entity: "contact", driverId: di, placeholder: "Choisir ou taper…",
    createLabel: "un contact signataire",
    onCreate: (text) => openQuickCreate("contact", text),
    onEdit: (value) => openQuickCreate("contact", "", value),
    canEdit: () => true,
  });
  // Destinataire (D) : même combobox que Client (recherche sociétés + alias,
  // création avec adresse, crayon d'édition). L'adresse du destinataire est une
  // mention obligatoire (arrêté du 9/11/1999 art. 5) -> imprimée sur le PDF.
  enhanceSelect(document.getElementById("f-dest-client"), {
    entity: "client", driverId: di, placeholder: "Choisir ou taper…",
    createLabel: "un destinataire",
    onCreate: (text) => openQuickCreate("client", text),
    onEdit: (value) => openQuickCreate("client", "", value),
    canEdit: () => true,
  });
}

/* ------------------------------------------------- Fiche rapide (bottom sheet) ==
 * Création / modification express d'un référentiel, par-dessus le formulaire.
 * Appelée par la dernière ligne « + Créer » d'un combobox, ou par le crayon.
 * Renvoie une promesse résolue avec { value, label, alias } après création (pour
 * que le combobox sélectionne la fiche), ou null si annulée. */
const QC_SPECS = {
  client: {
    title: "client",
    fields: [
      { key: "raison_sociale", label: "Nom / raison sociale", required: true, fromText: true, reqMsg: "Nom manquant",
        autocomplete: "organization", autocapitalize: "words" },
      { key: "adresse", label: "Adresse, CP et ville (imprimée sur la lettre)", required: true, reqMsg: "Adresse manquante",
        autocomplete: "street-address", autocapitalize: "words" },
      { key: "siren", label: "SIREN (facultatif)", inputmode: "numeric", autocomplete: "off", tt: "qc_siren" },
    ],
    create: (v) => createClient({ raison_sociale: v.raison_sociale, adresse: v.adresse || null, siren: v.siren || null, actif: true }),
    update: (id, v) => updateClient(id, { raison_sociale: v.raison_sociale, adresse: v.adresse || null, siren: v.siren || null }),
    store: "clients",
    toItem: (r) => ({ value: r.id, label: r.raison_sociale, alias: r.alias || "" }),
    fill: (r) => ({ raison_sociale: r.raison_sociale, adresse: r.adresse, siren: r.siren }),
  },
  projet: {
    title: "projet",
    needsClient: true,
    // beta.30 : nom ET/OU adresse (au moins l'un des deux). atLeastOne liste les
    // clés dont une au moins doit être renseignée.
    atLeastOne: ["nom", "adresse"],
    fields: [
      { key: "nom", label: "Nom du projet (facultatif si adresse)", fromText: true },
      { key: "adresse", label: "Adresse, CP et ville (facultatif si nom)", autocomplete: "street-address", autocapitalize: "words" },
    ],
    create: (v) => createProjet({ client_id: v._client_id, nom: v.nom || null, adresse: v.adresse || null }),
    update: (id, v) => updateProjet(id, { nom: v.nom || null, adresse: v.adresse || null }),
    store: "projets",
    toItem: (r) => ({ value: r.id, label: r.nom || r.adresse || `Projet #${r.id}`, alias: r.adresse || "" }),
    fill: (r) => ({ nom: r.nom, adresse: r.adresse }),
  },
  contact: {
    title: "contact signataire",
    needsClient: true,
    fields: [
      { key: "nom", label: "Nom", required: true, fromText: true, reqMsg: "Nom manquant",
        autocomplete: "name", autocapitalize: "words" },
      { key: "email", label: "E-mail (obligatoire)", type: "email", required: true, email: true, reqMsg: "E-mail manquant",
        inputmode: "email", autocomplete: "email", autocapitalize: "off", tt: "qc_contact_email" },
      { key: "tel", label: "Téléphone (facultatif)", type: "tel",
        inputmode: "tel", autocomplete: "tel" },
    ],
    create: (v) => createContact({ client_id: v._client_id, nom: v.nom, email: v.email, tel: v.tel || null, signataire: false }),
    update: (id, v) => updateContact(id, { nom: v.nom, email: v.email, tel: v.tel || null }),
    store: "contacts",
    toItem: (r) => ({ value: r.id, label: r.nom, alias: "" }),
    fill: (r) => ({ nom: r.nom, email: r.email, tel: r.tel }),
  },
  site: {
    title: "site",
    fields: [
      { key: "nom", label: "Nom du site", required: true, fromText: true, autocapitalize: "words", reqMsg: "Nom manquant" },
      { key: "adresse", label: "Adresse, CP et ville", required: true, reqMsg: "Adresse manquante",
        autocomplete: "street-address", autocapitalize: "words" },
    ],
    create: (v) => {
      const clientId = toIntOrNull(document.getElementById("f-client").value);
      // Un chauffeur ne peut créer qu'un chantier (rattaché au client). Avec un
      // client choisi -> chantier ; sinon site commun (réservé au bureau côté RLS).
      const chantier = clientId != null;
      return createSite({
        nom: v.nom, adresse: v.adresse || null, statut: "actif",
        portee: chantier ? "chantier" : "commun",
        client_id: chantier ? clientId : null,
      });
    },
    update: (id, v) => updateSite(id, { nom: v.nom, adresse: v.adresse || null }),
    store: "sites",
    toItem: (r) => ({ value: r.id, label: r.nom, alias: "" }),
    fill: (r) => ({ nom: r.nom, adresse: r.adresse }),
  },
  article: {
    title: "article",
    fields: [{ key: "nom", label: "Nom de l'article", required: true, fromText: true, reqMsg: "Nom manquant" }],
    create: (v) => createArticle({ nom: v.nom, actif: true }),
    update: (id, v) => updateArticle(id, { nom: v.nom }),
    store: "articles",
    toItem: (r) => ({ value: r.id, label: r.nom, alias: "" }),
    fill: (r) => ({ nom: r.nom }),
  },
};

// Fiche rapide SANS bouton « Enregistrer » (beta.20) : enregistrement en temps réel.
// La fiche est créée dès que le champ primaire (1er, obligatoire) reçoit une saisie,
// puis chaque champ s'enregistre en direct (indicateur « Enregistré »). Les champs
// obligatoires manquants passent en rouge (message court sous le champ), sans jamais
// bloquer : on peut fermer une fiche incomplète (elle reste enregistrée telle quelle).
let qcResolve = null;
let qcState = null;         // { entity, spec, id, created, inputs, needsClient, lastItem, saving }
let qcSaveChain = Promise.resolve();
const qcDebounce = { t: null };

function qcSetStatus(txt) {
  const el = document.getElementById("quick-create-status");
  if (!el) return;
  if (!txt) { el.hidden = true; el.textContent = ""; return; }
  el.textContent = txt;
  el.hidden = false;
}

function qcFieldErrorEl(input) {
  let p = input.parentElement.querySelector(".field-error-inline");
  if (!p) {
    p = document.createElement("p");
    p.className = "field-error-inline";
    p.setAttribute("aria-live", "polite");
    input.parentElement.appendChild(p);
  }
  return p;
}

function qcValidateField(f, input) {
  const val = (input.value || "").trim();
  let msg = "";
  if (f.required && !val) msg = f.reqMsg || `${f.label} manquant`;
  else if (f.email && val && !isValidEmail(val)) msg = "E-mail invalide";
  const p = qcFieldErrorEl(input);
  if (msg) { input.classList.add("field-invalid"); p.textContent = msg; p.hidden = false; } else { input.classList.remove("field-invalid"); p.textContent = ""; p.hidden = true; }
  return !msg;
}

function qcGatherValues(st) {
  const values = {};
  for (const f of st.spec.fields) values[f.key] = (st.inputs[f.key].value || "").trim();
  if (st.needsClient) values._client_id = toIntOrNull(document.getElementById("f-client").value);
  return values;
}

async function qcDoSave(st) {
  if (!st || qcState !== st) return;
  const values = qcGatherValues(st);
  // Création impossible tant que le champ primaire (NOT NULL) est vide — ou, pour
  // une fiche « au moins l'un de » (beta.30 : projet nom OU adresse), tant qu'aucun
  // de ces champs n'est renseigné. Idem si un client requis est absent.
  const hasPrimary = st.spec.atLeastOne
    ? st.spec.atLeastOne.some((k) => values[k])
    : !!values[st.spec.fields[0].key];
  if (!st.created && !hasPrimary) { qcSetStatus(""); return; }
  if (st.needsClient && values._client_id == null) { qcSetStatus(""); return; }
  qcSetStatus("Enregistrement…");
  try {
    let row;
    if (!st.created) {
      row = await st.spec.create(values);
      st.id = row.id;
      st.created = true;
      (state.refs[st.spec.store] = state.refs[st.spec.store] || []).push(row);
      if (st.entity === "projet" || st.entity === "contact") refreshProjetContactOptions();
    } else {
      row = await st.spec.update(st.id, values);
      if (!row) row = Object.assign({ id: st.id }, values);
      const arr = state.refs[st.spec.store] || [];
      const i = arr.findIndex((r) => String(r.id) === String(st.id));
      if (i >= 0) arr[i] = Object.assign({}, arr[i], row); else arr.push(row);
    }
    st.lastItem = st.spec.toItem(row);
    qcSetStatus("Enregistré");
  } catch (err) {
    console.error("[app] fiche rapide : enregistrement en échec", err);
    qcSetStatus("Non enregistré");
  }
}

// Enfile un enregistrement (sérialisé : jamais deux create/update en parallèle).
function qcQueueSave() {
  const st = qcState;
  if (!st) return qcSaveChain;
  qcSaveChain = qcSaveChain.then(() => qcDoSave(st)).catch(() => {});
  return qcSaveChain;
}

function qcOnInput(f) {
  const st = qcState;
  if (!st) return;
  const input = st.inputs[f.key];
  if (!input || input.disabled) return;
  qcValidateField(f, input);
  clearTimeout(qcDebounce.t);
  qcSetStatus("Enregistrement…");
  qcDebounce.t = setTimeout(() => qcQueueSave(), 450);
}

function openQuickCreate(entity, prefillText = "", editValue = null) {
  const spec = QC_SPECS[entity];
  if (!spec) return Promise.resolve(null);
  const sheet = document.getElementById("quick-create-sheet");
  const body = document.getElementById("quick-create-body");
  const titleEl = document.getElementById("quick-create-title");
  const editing = editValue != null;

  // projet/contact : besoin d'un client choisi. Non bloquant par une alerte :
  // on l'indique dans la fiche et on désactive la saisie tant qu'il manque.
  const clientMissing = spec.needsClient && !editing && !document.getElementById("f-client").value;

  const existing = editing
    ? (state.refs[spec.store] || []).find((r) => String(r.id) === String(editValue))
    : null;
  const preset = existing ? spec.fill(existing) : {};

  titleEl.textContent = (editing ? "Modifier le " : "Nouveau ") + spec.title;
  body.innerHTML = "";
  qcSetStatus("");

  const inputs = {};
  qcState = {
    entity, spec, id: existing ? existing.id : null, created: !!existing,
    inputs, needsClient: !!spec.needsClient, lastItem: existing ? spec.toItem(existing) : null,
  };

  for (const f of spec.fields) {
    const input = makeTextInput(
      f.type || "text",
      preset[f.key] != null ? preset[f.key] : (f.fromText ? prefillText : ""),
      { inputmode: f.inputmode, autocomplete: f.autocomplete, autocapitalize: f.autocapitalize, name: f.key },
    );
    input.required = !!f.required;
    if (clientMissing) input.disabled = true;
    inputs[f.key] = input;
    body.appendChild(fieldBlock(f.label, input, f.tt));
    input.addEventListener("input", () => qcOnInput(f));
    input.addEventListener("change", () => qcOnInput(f));
    input.addEventListener("blur", () => qcValidateField(f, input));
  }

  if (clientMissing) {
    const warn = document.createElement("p");
    warn.className = "field-error-inline qc-banner-warn";
    warn.hidden = false;
    warn.textContent = "Choisissez d'abord un client sur la lettre.";
    body.prepend(warn);
  }

  sheet.hidden = false;
  initTooltips(body);
  // Ajuste la fiche plein écran à visualViewport (clavier iOS) + verrou de défilement.
  attachQuickCreateViewport(sheet);
  // Garder le champ actif visible quand le clavier le pousse hors écran.
  if (!body._qcFocusWired) {
    body._qcFocusWired = true;
    body.addEventListener("focusin", (e) => {
      if (e.target && e.target.scrollIntoView) {
        setTimeout(() => { try { e.target.scrollIntoView({ block: "nearest", behavior: "smooth" }); } catch (err) { /* noop */ } }, 120);
      }
    });
  }
  // Si prérempli (texte tapé dans le combobox) : enregistre d'emblée la fiche.
  if (!editing && !clientMissing && (preset[spec.fields[0].key] || prefillText)) qcQueueSave();
  // Édition d'une fiche incomplète : marque les obligatoires manquants en rouge.
  if (editing) for (const f of spec.fields) qcValidateField(f, inputs[f.key]);

  const first = inputs[spec.fields[0].key];
  setTimeout(() => { try { first.focus(); } catch (e) { /* noop */ } }, 50);

  return new Promise((resolve) => {
    qcResolve = resolve;
    sheet._qcCleanup = () => { detachQuickCreateViewport(sheet); };
  });
}

async function closeQuickCreate() {
  const sheet = document.getElementById("quick-create-sheet");
  if (!sheet || sheet.hidden) return;
  const st = qcState;
  // Vide toute saisie en attente (debounce) puis attend la fin des enregistrements :
  // une fiche incomplète reste enregistrée telle quelle, aucun dialogue « Abandonner ? ».
  clearTimeout(qcDebounce.t);
  qcQueueSave();
  try { await qcSaveChain; } catch (e) { /* noop */ }
  sheet.hidden = true;
  if (sheet._qcCleanup) sheet._qcCleanup();
  detachQuickCreateViewport(sheet);
  const item = st && st.lastItem ? st.lastItem : null;
  qcState = null;
  if (qcResolve) { qcResolve(item); qcResolve = null; }
}

// Format e-mail (validation légère côté client ; GoTrue/API restent la vérité).
function isValidEmail(s) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(s || "").trim());
}

/* Ajuste la feuille fiche rapide au visualViewport : quand le clavier iOS s'ouvre,
 * visualViewport rétrécit. On borne l'overlay à la zone VISIBLE (hauteur + offset)
 * pour que le panneau (ancré en bas) et son bouton « Enregistrer » restent au-dessus
 * du clavier et de la barre d'accessoires. Sans visualViewport : no-op (la feuille
 * garde son max-height 85vh). */
let _qcScrollY = 0;

// beta.29.1 : generic — une feuille plein écran qui occupe EXACTEMENT la fenêtre
// visuelle (visualViewport), au-dessus du clavier iOS, avec verrou de défilement de
// la page. Réutilisé par la fiche rapide ET la feuille de choix d'adresse/site.
function attachViewportSheet(sheet) {
  if (!sheet || sheet._vvApply) return;
  _qcScrollY = window.scrollY || window.pageYOffset || 0;
  document.body.style.top = `-${_qcScrollY}px`;
  document.body.classList.add("qc-lock");
  const vv = window.visualViewport;
  const apply = () => {
    sheet.style.position = "fixed";
    sheet.style.left = "0";
    sheet.style.width = "100%";
    sheet.style.bottom = "auto";
    if (vv) {
      sheet.style.top = vv.offsetTop + "px";
      sheet.style.height = vv.height + "px";
    } else {
      sheet.style.top = "0";
      sheet.style.height = "100%";
    }
  };
  apply();
  sheet._vvApply = apply;
  if (vv) {
    vv.addEventListener("resize", apply);
    vv.addEventListener("scroll", apply);
  }
}

function detachViewportSheet(sheet) {
  if (!sheet) return;
  const vv = window.visualViewport;
  if (vv && sheet._vvApply) {
    vv.removeEventListener("resize", sheet._vvApply);
    vv.removeEventListener("scroll", sheet._vvApply);
  }
  sheet._vvApply = null;
  for (const p of ["position", "left", "width", "top", "height", "bottom"]) sheet.style[p] = "";
  if (document.body.classList.contains("qc-lock")) {
    document.body.classList.remove("qc-lock");
    document.body.style.top = "";
    window.scrollTo(0, _qcScrollY);
  }
}

// La fiche rapide délègue au helper générique.
function attachQuickCreateViewport(sheet) { attachViewportSheet(sheet); }
function detachQuickCreateViewport(sheet) { detachViewportSheet(sheet); }

// beta.29.1 (règle générale mobile) : au focus d'un champ de la lettre, on l'amène
// EN HAUT de la zone visible (au-dessus du clavier) via visualViewport. Les feuilles
// plein écran (choix de lieu, fiche rapide) gèrent elles-mêmes leur disposition.
function wireActiveFieldIntoView() {
  if (!window.visualViewport) return;
  const bring = (el) => setTimeout(() => {
    try {
      const vv = window.visualViewport;
      const dy = el.getBoundingClientRect().top - (vv.offsetTop + 8);
      if (Math.abs(dy) > 24) window.scrollBy({ top: dy, behavior: "smooth" });
    } catch (e) { /* ignore */ }
  }, 280);
  document.addEventListener("focusin", (e) => {
    const el = e.target;
    if (!el || (el.closest && el.closest(".sheet-overlay-fs, #quick-create-sheet"))) return;
    const tag = el.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || (el.classList && el.classList.contains("cb-input"))) bring(el);
  });
}

function refreshProjetContactOptions() {
  const clientId = document.getElementById("f-client").value;
  const contacts = clientId ? state.refs.contacts.filter((c) => String(c.client_id) === clientId) : state.refs.contacts;
  populateSelect(document.getElementById("f-contact"), contacts, (c) => c.id, (c) => c.nom, "Choisir ou taper…");
}

/* ===================== beta.30 : projets MULTIPLES par lettre ===================== */
// Libellé d'un projet : nom, ou adresse si « adresse seule ».
function projetLabel(p) { return (p && (p.nom || p.adresse)) || `Projet #${(p || {}).id}`; }
function headerClientId() { return toIntOrNull(document.getElementById("f-client").value); }
function projetById(id) { return (state.refs.projets || []).find((p) => String(p.id) === String(id)) || null; }
// Projets DURABLES du client (ayant un nom) pour la liste de sélection.
function clientProjetsDurables(clientId) {
  return (state.refs.projets || []).filter((p) => p.nom && (!clientId || String(p.client_id) === String(clientId)));
}
// Projets de la lettre (objets), triés par libellé.
function lvProjetsObjects() {
  return (state.lvProjetIds || []).map(projetById).filter(Boolean)
    .sort((a, b) => projetLabel(a).localeCompare(projetLabel(b), "fr"));
}

async function loadLvProjets() {
  state.lvProjetIds = [];
  const lvId = state.lv && state.lv.id;
  if (!lvId) return;
  try { state.lvProjetIds = await listLvProjets(lvId); } catch (e) { state.lvProjetIds = []; }
}

// Récap en puces dans l'en-tête de la lettre.
function renderLvProjetsHeader() {
  const box = document.getElementById("lv-projets-chips");
  if (!box) return;
  box.innerHTML = "";
  const objs = lvProjetsObjects();
  if (!objs.length) {
    const empty = document.createElement("span");
    empty.className = "muted lv-projets-empty";
    empty.textContent = "Aucun projet (facultatif)";
    box.appendChild(empty);
    return;
  }
  for (const p of objs) {
    const chip = document.createElement("span");
    chip.className = "lv-projet-chip";
    chip.textContent = projetLabel(p);
    box.appendChild(chip);
  }
}

// Lie/délie un projet à la lettre (persisté). Un bon sans projet reste complet.
async function toggleLvProjet(projetId, on) {
  const lvId = await ensureLv();
  state.lvProjetIds = state.lvProjetIds || [];
  try {
    if (on) { await linkLvProjet(lvId, projetId); if (!state.lvProjetIds.includes(projetId)) state.lvProjetIds.push(projetId); }
    else { await unlinkLvProjet(lvId, projetId); state.lvProjetIds = state.lvProjetIds.filter((x) => String(x) !== String(projetId)); }
  } catch (err) {
    const msg = err.message || String(err);
    if (/\b40[39]\b/.test(msg)) { alert("Lettre signée : projets non modifiables."); await loadLvProjets(); }
    else alert("Modification impossible : " + msg);
  }
  renderLvProjetsHeader();
}

// S'assure qu'un projet (choisi dans un tour) est bien rattaché à la lettre (le récap
// inclut automatiquement les projets choisis dans les tours).
async function ensureLvProjetLinked(projetId) {
  state.lvProjetIds = state.lvProjetIds || [];
  if (state.lvProjetIds.some((x) => String(x) === String(projetId))) return;
  await toggleLvProjet(projetId, true);
}

function openProjetsSheet() {
  const clientId = headerClientId();
  if (!clientId) { alert("Choisissez d'abord un client."); return; }
  const sheet = document.getElementById("projets-sheet");
  sheet.hidden = false;
  attachViewportSheet(sheet.querySelector(".sheet-panel") || sheet);
  const search = document.getElementById("projets-search");
  search.value = "";
  document.getElementById("btn-projets-clear").hidden = true;
  renderProjetsSheet("");
  try { search.focus(); } catch (e) { /* ignore */ }
}
function closeProjetsSheet() {
  const sheet = document.getElementById("projets-sheet");
  const s = document.getElementById("projets-search");
  if (s) { try { s.blur(); } catch (e) { /* ignore */ } }
  detachViewportSheet(sheet.querySelector(".sheet-panel") || sheet);
  sheet.hidden = true;
}
function renderProjetsSheet(query) {
  const listEl = document.getElementById("projets-list");
  const needle = normalizeTextSafe(query);
  const clientId = headerClientId();
  listEl.innerHTML = "";
  // Création rapide (nom et/ou adresse) — même fiche plein écran.
  const add = document.createElement("button");
  add.type = "button";
  add.className = "sheet-item sheet-item-add";
  add.textContent = needle ? `+ Nouveau projet « ${query.trim()} »` : "+ Nouveau projet";
  add.addEventListener("click", async () => {
    closeProjetsSheet();
    const created = await openQuickCreate("projet", needle ? query.trim() : "");
    if (created && created.value) { await ensureLvProjetLinked(created.value); }
  });
  listEl.appendChild(add);
  const projets = clientProjetsDurables(clientId)
    .filter((p) => !needle || normalizeTextSafe(`${p.nom || ""} ${p.adresse || ""}`).includes(needle));
  if (!projets.length) { const e = document.createElement("p"); e.className = "entity-empty"; e.textContent = "Aucun projet pour ce client."; listEl.appendChild(e); return; }
  for (const p of projets) {
    const row = document.createElement("button");
    row.type = "button";
    row.className = "sheet-item";
    const on = (state.lvProjetIds || []).some((x) => String(x) === String(p.id));
    row.setAttribute("aria-pressed", on ? "true" : "false");
    if (on) row.classList.add("is-selected");
    const check = on ? '<svg class="sheet-check" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>' : "";
    row.innerHTML = `<span>${check}${escapeHtml(projetLabel(p))}</span>${p.adresse && p.nom ? `<span class="muted">${escapeHtml(p.adresse)}</span>` : ""}`;
    row.addEventListener("click", async () => { await toggleLvProjet(p.id, !on); renderProjetsSheet(document.getElementById("projets-search").value); });
    listEl.appendChild(row);
  }
}

// normalizeText du combobox (accents/casse) — repli simple si indisponible.
function normalizeTextSafe(s) {
  try { return cbNormalizeText(String(s || "")); } catch (e) { return String(s || "").trim().toLowerCase(); }
}

// Changement de client : on refiltre Projet/Contact et on purge les valeurs qui
// n'appartiennent plus au client choisi (sinon on enverrait un projet d'un autre
// client). Les purges sont persistées via l'événement change du <select>.
function onClientChange() {
  const clientId = document.getElementById("f-client").value;
  const projetSel = document.getElementById("f-projet");
  const contactSel = document.getElementById("f-contact");
  const prevProjet = projetSel.value;
  const prevContact = contactSel.value;
  if (clientId) {
    const projet = state.refs.projets.find((p) => String(p.id) === projetSel.value);
    if (projet && String(projet.client_id) !== clientId) projetSel.value = "";
    const contact = state.refs.contacts.find((c) => String(c.id) === contactSel.value);
    if (contact && String(contact.client_id) !== clientId) contactSel.value = "";
  }
  refreshProjetContactOptions();
  if (contactSel.value !== prevContact) contactSel.dispatchEvent(new Event("change", { bubbles: true }));
  renderLvProjetsHeader(); // beta.30 : re-rend les puces (les projets dispo changent)
  refreshAdressePicker({ selectId: "f-client-adresse", wrapId: "field-client-adresse-wrap",
    clientId: toIntOrNull(clientId), saveField: "client_adresse_id" });
}

// beta.22 : libellé d'une adresse de société (sans tiret cadratin).
function adresseLabel(a) {
  const lib = (a.libelle || "").trim();
  const adr = (a.adresse || "").trim();
  if (lib && adr) return `${lib} · ${adr}`;
  return adr || lib || `Adresse #${a.id}`;
}

// Affiche le sélecteur d'adresse si la société a plusieurs adresses ; sinon
// l'unique adresse est prise d'office (décision A). Persiste le choix sur la LV.
async function refreshAdressePicker({ selectId, wrapId, clientId, saveField, selectedId = null }) {
  const sel = document.getElementById(selectId);
  const wrap = document.getElementById(wrapId);
  if (!sel || !wrap) return;
  if (!clientId) {
    wrap.hidden = true;
    sel.innerHTML = '<option value="">Choisir…</option>';
    return;
  }
  let adresses = [];
  try { adresses = await listClientAdresses(clientId); } catch (err) { adresses = []; }
  if (adresses.length <= 1) {
    wrap.hidden = true;
    const only = adresses[0] ? adresses[0].id : null;
    if (state.lv) { try { await updateLv(state.lv.id, { [saveField]: only }); } catch (err) { /* ignore */ } }
    return;
  }
  populateSelect(sel, adresses, (a) => a.id, (a) => adresseLabel(a), "Choisir…");
  let val = selectedId != null ? String(selectedId) : "";
  if (!val) {
    const p = adresses.find((a) => a.is_principale) || adresses[0];
    val = p ? String(p.id) : "";
  }
  sel.value = val;
  // beta.22.4 : l'Adresse est un sélecteur comme les autres (flèche + fondu + même
  // hauteur). On l'enrichit en combobox (sans création) et on resynchronise.
  if (!sel.classList.contains("cb-native")) {
    enhanceSelect(sel, { entity: "adresse", placeholder: "Choisir…", canEdit: () => false });
  }
  refreshCombobox(sel);
  wrap.hidden = false;
}

/* ========================================================== Tableau de bord == */
async function loadDashboard() {
  const welcomeEl = document.getElementById("dashboard-welcome");
  const nom = (state.profil && (state.profil.nom || state.profil.email)) || "";
  welcomeEl.textContent = nom ? `Bonjour ${nom}.` : "";

  document.getElementById("dashboard-driver-cards").hidden = !hasRole("chauffeur");
  const bureauEl = document.getElementById("dashboard-bureau");
  bureauEl.hidden = !hasRole("bureau");
  if (!hasRole("bureau")) return;

  const tilesEl = document.getElementById("dashboard-tiles");
  const alertsEl = document.getElementById("dashboard-alerts");

  const today = todayIso();
  let lvToday = [];
  try {
    lvToday = await listLettresVoiture({ date: today });
  } catch (e) {
    reportIfVersionMismatch(e);
  }
  tilesEl.innerHTML = `
    <div class="dash-tile"><strong>${lvToday.length}</strong><span>Lettres de voiture aujourd'hui</span></div>
    <div class="dash-tile"><strong>${state.refs.camions.length}</strong><span>Camions actifs</span></div>
    <div class="dash-tile"><strong>${state.refs.chauffeurs.filter((c) => c.actif).length}</strong><span>Chauffeurs actifs</span></div>
  `;

  const alerteJours = getAlerteJours();
  const rows = [];
  for (const c of state.refs.camions) {
    if (!c.actif) continue;
    for (const [label, date] of [["Contrôle technique", c.ct_echeance], ["Chronotachygraphe", c.chrono_echeance]]) {
      const j = daysUntil(date);
      if (j != null && j <= alerteJours) rows.push({ sujet: `Camion ${c.immatriculation}`, detail: label, date, j });
    }
  }
  // Échéances « rapides » des fiches chauffeur (fco_echeance / carte_echeance).
  // beta.36.1 : les tables détaillées bureau de 0011 (jamais utilisées) sont retirées.
  for (const c of state.refs.chauffeurs) {
    if (c.date_sortie) continue;
    for (const [label, date] of [["FCO / code 95", c.fco_echeance], ["Carte conducteur", c.carte_echeance]]) {
      const j = daysUntil(date);
      if (j != null && j <= alerteJours) rows.push({ sujet: c.nom, detail: label, date, j });
    }
  }

  if (!rows.length) {
    alertsEl.innerHTML = '<p class="muted">Aucune échéance proche.</p>';
    return;
  }
  rows.sort((a, b) => (a.j ?? 0) - (b.j ?? 0));
  alertsEl.innerHTML = rows
    .map((r) => {
      const expired = r.j != null && r.j < 0;
      return `
      <div class="dash-alert-row ${expired ? "is-expired" : "is-soon"}">
        <span class="dash-alert-main">${escapeHtml(r.sujet)}<span>${escapeHtml(r.detail)}</span></span>
        <span class="dash-alert-status">${escapeHtml(formatDateFr(r.date))}${r.j != null ? ` (${r.j} j)` : ""}</span>
      </div>`;
    })
    .join("");
}

/* ===================================================== Formulaire d'en-tête == */
function fillHeaderForm(data) {
  const d = data || {};
  document.getElementById("f-date").value = d.date_etablissement || todayIso();
  document.getElementById("f-camion").value = d.camion_id != null ? String(d.camion_id) : "";

  // Client référencé directement sur la lettre (beta.17). Repli : client du
  // projet pour les lettres antérieures qui n'ont pas de client_id.
  let clientId = d.client_id != null ? d.client_id : null;
  if (clientId == null && d.projet_id != null) {
    const projet = state.refs.projets.find((p) => p.id === d.projet_id);
    clientId = projet ? projet.client_id : null;
  }
  document.getElementById("f-client").value = clientId != null ? String(clientId) : "";
  refreshProjetContactOptions();

  // beta.30 : projets gérés en puces (lv_projets), plus via #f-projet.
  document.getElementById("f-contact").value = d.contact_id != null ? String(d.contact_id) : "";
  ["f-client", "f-contact", "f-camion"].forEach((idf) => refreshCombobox(document.getElementById(idf)));
  refreshAdressePicker({ selectId: "f-client-adresse", wrapId: "field-client-adresse-wrap",
    clientId, saveField: "client_adresse_id", selectedId: d.client_adresse_id });

  fillDestinataireControls(d);
  renderCreneaux(Array.isArray(d.heures) ? d.heures : []);

  // Quantité estimée de la journée (beta.20) : nombre + unité.
  const qEl = document.getElementById("f-qte-estimee");
  const qUEl = document.getElementById("f-qte-estimee-unite");
  if (qEl) qEl.value = d.quantite_estimee != null ? String(d.quantite_estimee) : "";
  if (qUEl) qUEl.value = d.quantite_estimee_unite || "";
}

/* -------------------------------------------------- Heures en créneaux (beta.15) ==
 * Liste de créneaux (début + fin, sélecteur d'heure natif 24 h). « + Ajouter un
 * créneau » ajoute une ligne, la croix la supprime. Si fin < début, c'est une
 * astreinte (passage au lendemain) acceptée sans message. Les créneaux sont
 * stockés en jsonb sur la lettre (colonne heures, cf. migration 0017). Une
 * nouvelle lettre reprend les créneaux de la dernière lettre du chauffeur. */
// beta.22 (E3) : <input type="time"> n'accepte que HH:MM. Postgres peut renvoyer
// « 08:00:00 » (type time avec secondes) : on tronque pour un affichage HH:MM.
function hhmm(v) {
  const s = String(v == null ? "" : v).trim();
  return s ? s.slice(0, 5) : "";
}

function makeCreneauRow(cr) {
  const tpl = document.getElementById("tpl-creneau");
  const node = tpl.content.firstElementChild.cloneNode(true);
  node.querySelector(".f-creneau-debut").value = hhmm(cr && cr.debut);
  node.querySelector(".f-creneau-fin").value = hhmm(cr && cr.fin);
  node.querySelectorAll("input").forEach((inp) => {
    inp.addEventListener("change", saveCreneaux);
  });
  node.querySelector(".btn-delete-creneau").addEventListener("click", () => {
    node.remove();
    saveCreneaux();
  });
  return node;
}

function renderCreneaux(creneaux) {
  const listEl = document.getElementById("creneaux-list");
  if (!listEl) return;
  listEl.innerHTML = "";
  const rows = (creneaux && creneaux.length) ? creneaux : [{ debut: "", fin: "" }];
  for (const cr of rows) listEl.appendChild(makeCreneauRow(cr));
}

// Lit les créneaux saisis (une ligne retenue dès qu'une heure de début est posée).
function collectCreneaux() {
  const out = [];
  document.querySelectorAll("#creneaux-list .creneau-row").forEach((row) => {
    const debut = row.querySelector(".f-creneau-debut").value || "";
    const fin = row.querySelector(".f-creneau-fin").value || "";
    if (debut || fin) out.push({ debut, fin });
  });
  return out;
}

let creneauxSaveTimer = null;
function saveCreneaux() {
  if (creneauxSaveTimer) clearTimeout(creneauxSaveTimer);
  setSyncState("sending");
  creneauxSaveTimer = setTimeout(async () => {
    creneauxSaveTimer = null;
    const heures = collectCreneaux();
    try {
      // Pas de lettre et aucun créneau saisi : rien à persister (pas de brouillon vide).
      if (!state.lv && !heures.length) {
        setSyncState(window.bonSync.queueLength > 0 ? "offline" : "saved");
        return;
      }
      const lvId = await ensureLv();
      await patchRemote("lettres_voiture", lvId, { heures: heures.length ? heures : null });
      if (state.lv) state.lv.heures = heures.length ? heures : null;
      setSyncState(window.bonSync.queueLength > 0 ? "offline" : "saved");
    } catch (err) {
      console.error("[app] saveCreneaux en échec", err);
      setSyncState(window.bonSync.queueLength > 0 ? "offline" : "saved");
    }
  }, 600);
}

function addCreneau() {
  const listEl = document.getElementById("creneaux-list");
  if (listEl) listEl.appendChild(makeCreneauRow({ debut: "", fin: "" }));
}

// Destinataire (D) : « Identique au client » (défaut) OU un destinataire distinct
// choisi dans le même combobox que Client (sociétés + alias, création avec adresse,
// crayon d'édition). Si un destinataire est choisi, son nom ET son adresse sont
// imprimés sur le PDF (mention obligatoire — arrêté du 9/11/1999 art. 5), via la
// clé destinataire_client_id. Les lettres anciennes (destinataire en texte libre,
// sans adresse) sont conservées EN LECTURE seule (migration douce) et ne sont
// jamais réécrites tant que l'utilisateur ne change rien.
function fillDestinataireControls(d) {
  const mode = document.getElementById("f-dest-mode");
  const destClient = document.getElementById("f-dest-client");
  const legacy = document.getElementById("f-dest-legacy");
  legacy.value = "";
  if (d.dest_identique !== false) {
    mode.value = "identique"; destClient.value = "";
  } else {
    mode.value = "autre_client";
    // 1) clé explicite ; 2) repli : texte destinataire correspondant à un client ;
    // 3) ancienne saisie libre sans correspondance -> affichée en lecture seule.
    const byId = d.destinataire_client_id != null
      ? (state.refs.clients || []).find((c) => String(c.id) === String(d.destinataire_client_id))
      : null;
    const byName = !byId
      ? (state.refs.clients || []).find((c) => c.raison_sociale === d.destinataire)
      : null;
    const match = byId || byName;
    if (match) { destClient.value = String(match.id); }
    else { destClient.value = ""; legacy.value = d.destinataire || ""; }
  }
  refreshCombobox(destClient);
  updateDestVisibility();
  refreshAdressePicker({ selectId: "f-dest-adresse", wrapId: "field-dest-adresse-wrap",
    clientId: d.dest_identique !== false ? null : toIntOrNull(destClient.value),
    saveField: "dest_adresse_id", selectedId: d.dest_adresse_id });
}

function updateDestVisibility() {
  const mode = document.getElementById("f-dest-mode").value;
  const destClient = document.getElementById("f-dest-client");
  const legacy = document.getElementById("f-dest-legacy");
  document.getElementById("field-dest-client-wrap").hidden = mode !== "autre_client";
  // Ancienne saisie libre : visible seulement si présente et sans client choisi.
  const showLegacy = mode === "autre_client" && !destClient.value && !!legacy.value;
  document.getElementById("field-dest-legacy-wrap").hidden = !showLegacy;
  if (mode !== "autre_client") document.getElementById("field-dest-adresse-wrap").hidden = true;
}

async function saveDestinataire() {
  updateDestVisibility();
  const mode = document.getElementById("f-dest-mode").value;
  const destIdentique = mode === "identique";
  const legacy = document.getElementById("f-dest-legacy");
  let destinataire = null;
  let destinataire_client_id = null;
  if (mode === "autre_client") {
    const c = (state.refs.clients || []).find((x) => String(x.id) === document.getElementById("f-dest-client").value);
    if (c) {
      destinataire_client_id = c.id;
      destinataire = c.raison_sociale; // conservé pour la recherche / compat lecture
    } else if (legacy.value) {
      // Lettre ancienne non convertie : on ne détruit pas la saisie libre.
      destinataire = legacy.value;
    }
  }
  setSyncState("sending");
  try {
    const lvId = await ensureLv();
    await patchRemote("lettres_voiture", lvId, { dest_identique: destIdentique, destinataire, destinataire_client_id });
    if (state.lv) {
      state.lv.dest_identique = destIdentique;
      state.lv.destinataire = destinataire;
      state.lv.destinataire_client_id = destinataire_client_id;
    }
    refreshAdressePicker({ selectId: "f-dest-adresse", wrapId: "field-dest-adresse-wrap",
      clientId: destinataire_client_id, saveField: "dest_adresse_id" });
    setSyncState(window.bonSync.queueLength > 0 ? "offline" : "saved");
  } catch (err) {
    console.error(err);
    setSyncState(window.bonSync.queueLength > 0 ? "offline" : "saved");
  }
}

function renderLvNumero() {
  const el = document.getElementById("lv-numero");
  const numero = state.lv && state.lv.numero;
  if (numero) {
    el.textContent = numero;             // KER-xxxxx, police système
    el.classList.remove("is-brouillon");
  } else {
    // Pas de numéro tant qu'aucun tour : discret « Brouillon » (jamais « — »).
    el.textContent = "Brouillon";
    el.classList.add("is-brouillon");
  }
  refreshDeleteButton();
  refreshSignButton();
}

/* ============================================= Suppression / annulation (beta.15) ==
 * Lettre NON signée uniquement. Brouillon sans numéro -> corbeille (restaurable
 * 30 jours). Lettre numérotée -> statut « Annulée » + motif court, numéro
 * conservé, masquée des listes. Lettre signée -> jamais supprimable (bouton
 * caché, refus serveur). La RLS limite déjà le chauffeur à ses propres lettres. */
function refreshDeleteButton() {
  const btn = document.getElementById("btn-delete-lv");
  if (!btn) return;
  const lv = state.lv;
  btn.hidden = !(lv && lv.id != null && lv.statut !== "signee");
}

// beta.33.1 : bouton « Signer » sur l'écran lettre. Visible seulement si la lettre
// est enregistrée et non signée (brouillon sans id -> caché).
function refreshSignButton() {
  const btn = document.getElementById("btn-sign-lv");
  if (!btn) return;
  const lv = state.lv;
  btn.hidden = !(lv && lv.id != null && lv.statut !== "signee");
}

// Signer la lettre courante : même choix (sur place / par mail) que depuis la liste.
async function signerCurrentLv() {
  const lv = state.lv;
  if (!lv || lv.id == null || lv.statut === "signee") return;
  // Signature déjà en cours -> feuille dédiée (beta.33).
  if (signatureManageState(lv)) { openSignatureProgressSheet(lv); return; }
  // Complétude : même comportement que la liste (bandeau « à compléter »).
  const { lv: domLv, tours } = readLvFromDom();
  const missing = lvCompleteness(domLv, tours, state.refs);
  if (missing.length) {
    refreshLvCompleteness();
    const box = document.getElementById("lv-completeness");
    if (box) box.scrollIntoView({ block: "center", behavior: "smooth" });
    return;
  }
  // On signe CETTE lettre : la sélection devient la lettre courante.
  signSelection.clear();
  signSelection.set(lv.id, lv);
  openSignerChoice();
}

// Feuille « Signature déjà en cours » : propose d'annuler/recommencer (et renvoyer
// le lien en mode mail).
function openSignatureProgressSheet(lv) {
  const sheet = document.getElementById("signature-progress-sheet");
  if (!sheet) return;
  const state2 = signatureManageState(lv);
  const msg = document.getElementById("signature-progress-msg");
  if (msg) msg.textContent = state2 === "mail"
    ? "Cette lettre est en attente de signature du client (par mail)."
    : "La signature de cette lettre est en cours d'enregistrement.";
  const resendBtn = document.getElementById("btn-sigprog-resend");
  if (resendBtn) resendBtn.hidden = state2 !== "mail";
  signatureProgressLv = lv;
  sheet.hidden = false;
}
let signatureProgressLv = null;
function closeSignatureProgressSheet() {
  const sheet = document.getElementById("signature-progress-sheet");
  if (sheet) sheet.hidden = true;
}

function openDeleteSheet() {
  const lv = state.lv;
  if (!lv || lv.id == null || lv.statut === "signee") return;
  const isBrouillon = !lv.numero;
  document.getElementById("delete-brouillon").hidden = !isBrouillon;
  document.getElementById("delete-annulation").hidden = isBrouillon;
  document.getElementById("delete-title").textContent = isBrouillon ? "Supprimer le brouillon" : "Annuler la lettre";
  if (!isBrouillon) {
    document.getElementById("f-annul-categorie").value = "doublon";
    document.getElementById("f-annul-motif").value = "";
  }
  document.getElementById("delete-sheet").hidden = false;
}

function closeDeleteSheet() {
  const sheet = document.getElementById("delete-sheet");
  if (sheet) sheet.hidden = true;
}

async function confirmDeleteLv() {
  const lv = state.lv;
  if (!lv || lv.id == null) return;
  const isBrouillon = !lv.numero;
  let categorie = null;
  let motif = null;
  if (!isBrouillon) {
    categorie = document.getElementById("f-annul-categorie").value || null;
    motif = document.getElementById("f-annul-motif").value.trim() || null;
  }
  try {
    await rpcLvSupprimer(lv.id, categorie, motif);
    closeDeleteSheet();
    state.lv = null;
    resetUndo();
    await navigate("mes-lv");
  } catch (err) {
    alert("Suppression impossible : " + (err.message || err));
  }
}

async function ensureLv() {
  if (state.lv && state.lv.id) return state.lv.id;
  const prefill = state.prefillData || {};
  const fields = {
    date_etablissement: document.getElementById("f-date").value || todayIso(),
    chauffeur_id: state.chauffeur ? state.chauffeur.id : null,
    owner_email: state.profil ? state.profil.email : null,
    camion_id: toIntOrNull(document.getElementById("f-camion").value) || prefill.camion_id || null,
    client_id: toIntOrNull(document.getElementById("f-client").value) || prefill.client_id || null,
    projet_id: toIntOrNull(document.getElementById("f-projet").value) || prefill.projet_id || null,
    contact_id: toIntOrNull(document.getElementById("f-contact").value) || prefill.contact_id || null,
    statut: "en_cours",
  };
  // Créneaux horaires déjà saisis / repris de la dernière lettre : persistés dès
  // la création pour que la mémoire fonctionne même sans nouvelle interaction.
  const creneaux = collectCreneaux();
  if (creneaux.length) fields.heures = creneaux;
  const lv = await createLv(fields);
  state.lv = lv;
  renderLvNumero();
  // Report automatique (H) : dès que la lettre existe réellement, on persiste la
  // prestation reprise de la dernière lettre du chauffeur (le cas échéant).
  await promotePendingPrestation();
  return lv.id;
}

function wireHeaderAutosave() {
  wireAutosaveField(document.getElementById("f-date"), { table: "lettres_voiture", ensureId: ensureLv, field: "date_etablissement" });
  wireAutosaveField(document.getElementById("f-camion"), { table: "lettres_voiture", ensureId: ensureLv, field: "camion_id", transform: toIntOrNull });
  // beta.30 : projet_id (mono) remplacé par la liaison N-N lv_projets (puces).
  wireAutosaveField(document.getElementById("f-contact"), { table: "lettres_voiture", ensureId: ensureLv, field: "contact_id", transform: toIntOrNull });
  // beta.22 : adresse choisie de la société (expéditeur + destinataire).
  wireAutosaveField(document.getElementById("f-client-adresse"), { table: "lettres_voiture", ensureId: ensureLv, field: "client_adresse_id", transform: toIntOrNull });
  wireAutosaveField(document.getElementById("f-dest-adresse"), { table: "lettres_voiture", ensureId: ensureLv, field: "dest_adresse_id", transform: toIntOrNull });

  const btnAddCreneau = document.getElementById("btn-add-creneau");
  if (btnAddCreneau) btnAddCreneau.addEventListener("click", addCreneau);

  // Client référencé directement sur la lettre (beta.17) : autosave de client_id
  // + refiltrage Projet/Contact (et purge des valeurs devenues incohérentes).
  wireAutosaveField(document.getElementById("f-client"), { table: "lettres_voiture", ensureId: ensureLv, field: "client_id", transform: toIntOrNull });
  document.getElementById("f-client").addEventListener("change", onClientChange);

  // Destinataire (D) : mode + combobox client -> dest_identique + destinataire_client_id.
  document.getElementById("f-dest-mode").addEventListener("change", saveDestinataire);
  document.getElementById("f-dest-client").addEventListener("change", saveDestinataire);

  // beta.22 (E6) : le champ « Quantité estimée de la journée » a été retiré de
  // l'interface et du PDF (colonne conservée en base, plus saisie ni affichée).
}

function toNumberOrNull(v) {
  const n = parseFloat(String(v == null ? "" : v).replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

// Pré-remplit la quantité estimée depuis la dernière lettre de ce chauffeur pour
// ce client (mémoire par chauffeur + client), uniquement si le champ est vide.
async function prefillQuantiteEstimee(clientId) {
  const qEl = document.getElementById("f-qte-estimee");
  const qUEl = document.getElementById("f-qte-estimee-unite");
  if (!qEl || !clientId || qEl.value.trim()) return;
  const chauffeurId = state.chauffeur ? state.chauffeur.id : null;
  if (!chauffeurId) return;
  try {
    const last = await rpcDerniereQuantiteEstimee(chauffeurId, toIntOrNull(clientId));
    if (last && last.quantite != null && !qEl.value.trim()) {
      qEl.value = String(last.quantite);
      if (qUEl && !qUEl.value) qUEl.value = last.unite || "";
      qEl.dispatchEvent(new Event("change", { bubbles: true }));
      if (qUEl) qUEl.dispatchEvent(new Event("change", { bubbles: true }));
    }
  } catch (err) {
    reportIfVersionMismatch(err);
  }
}

/* ---------------------------------------- Complétude de la lettre (beta.20, B+C) ==
 * Lit l'état EN DIRECT depuis le DOM (les autosaves ne rafraîchissent pas state.lv),
 * puis la fonction pure lvCompleteness() liste les mentions obligatoires manquantes.
 * Bandeau « N éléments à compléter avant signature » + champs manquants en rouge. */
function readLvFromDom() {
  const val = (id) => { const e = document.getElementById(id); return e ? e.value : ""; };
  const mode = val("f-dest-mode");
  const lv = {
    client_id: val("f-client") || null,
    date_etablissement: val("f-date") || "",
    contact_id: val("f-contact") || null,
    dest_identique: mode !== "autre_client",
    destinataire_client_id: val("f-dest-client") || null,
  };
  const tours = Array.from(document.querySelectorAll("#tours-list .tour-card")).map((card) => {
    const ch = card.querySelector(".f-site-chargement");
    const de = card.querySelector(".f-site-dechargement");
    const lignes = Array.from(card.querySelectorAll(".f-ligne-article"))
      .map((sel) => ({ article_id: sel.value || null }));
    return {
      site_chargement_id: ch && ch.value ? ch.value : null,
      site_dechargement_id: de && de.value ? de.value : null,
      lignes,
    };
  });
  return { lv, tours };
}

function applyLvRedMarks(missing) {
  document.querySelectorAll("#view-today .field-missing").forEach((el) => el.classList.remove("field-missing"));
  document.querySelectorAll("#view-today .f-ligne-article.field-invalid, #view-today .f-site-chargement.field-invalid, #view-today .f-site-dechargement.field-invalid")
    .forEach((el) => el.classList.remove("field-invalid"));
  for (const m of missing) {
    let el;
    try { el = document.querySelector(m.anchor); } catch (e) { el = null; }
    if (!el) continue;
    const field = el.closest(".field");
    if (field) field.classList.add("field-missing"); else el.classList.add("field-invalid");
  }
}

function jumpToAnchor(sel) {
  let el;
  try { el = document.querySelector(sel); } catch (e) { el = null; }
  if (!el) return;
  const target = el.closest(".field") || el;
  try { target.scrollIntoView({ block: "center", behavior: "smooth" }); } catch (e) { /* noop */ }
  const cb = target.querySelector ? target.querySelector(".cb-input") : null;
  const focusable = cb || (el.matches && el.matches("input,select,textarea") ? el
    : (el.querySelector && el.querySelector("input,select,textarea")) || el);
  setTimeout(() => { try { focusable.focus({ preventScroll: true }); } catch (e) { /* noop */ } }, 250);
  target.classList.add("lvc-flash");
  setTimeout(() => target.classList.remove("lvc-flash"), 1100);
}

function refreshLvCompleteness() {
  const box = document.getElementById("lv-completeness");
  if (!box) return;
  const todayView = document.getElementById("view-today");
  if (!state.lv || (todayView && todayView.hidden)) { box.hidden = true; applyLvRedMarks([]); return; }
  const { lv, tours } = readLvFromDom();
  const missing = lvCompleteness(lv, tours, state.refs);
  if (missing.length === 0) { box.hidden = true; applyLvRedMarks([]); return; }
  box.hidden = false;
  const n = missing.length;
  document.getElementById("lvc-summary").textContent =
    `${n} élément${n > 1 ? "s" : ""} à compléter avant signature`;
  const list = document.getElementById("lvc-list");
  list.innerHTML = "";
  for (const m of missing) {
    const li = document.createElement("li");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "lvc-item";
    btn.textContent = m.label;
    btn.addEventListener("click", () => jumpToAnchor(m.anchor));
    li.appendChild(btn);
    list.appendChild(li);
  }
  applyLvRedMarks(missing);
}

let _lvcTimer = null;
function scheduleLvCompleteness() {
  clearTimeout(_lvcTimer);
  _lvcTimer = setTimeout(refreshLvCompleteness, 150);
}

function wireLvCompleteness() {
  const toggle = document.getElementById("lvc-toggle");
  if (toggle) {
    toggle.addEventListener("click", () => {
      const open = toggle.getAttribute("aria-expanded") === "true";
      toggle.setAttribute("aria-expanded", open ? "false" : "true");
      document.getElementById("lvc-list").hidden = open;
    });
  }
  const todayView = document.getElementById("view-today");
  if (todayView) todayView.addEventListener("change", scheduleLvCompleteness);
  const toursList = document.getElementById("tours-list");
  if (toursList && typeof MutationObserver !== "undefined") {
    new MutationObserver(scheduleLvCompleteness).observe(toursList, { childList: true, subtree: true });
  }
}

/* ===================================== Barre d'onglets du bas & clavier (beta.21.1)
 * Norme iOS/Android : la barre d'onglets du bas (et la barre de sélection
 * « Signer (N) ») se masque dès que le clavier logiciel s'ouvre — sinon elle
 * chevauche le champ actif et la barre d'accessoires — puis réapparaît à la
 * fermeture. Le masquage est purement CSS (body.keyboard-open) ; les barres
 * étant en position:fixed, les masquer ne décale pas le contenu (aucun saut de
 * mise en page).
 *
 * Signal PRINCIPAL : focusin/focusout sur un champ éditable. C'est le signal
 * fiable en PWA standalone sur iOS, où visualViewport est bogué (WebKit #218983 :
 * la hauteur ne suit pas toujours le clavier). visualViewport sert de COMPLÉMENT
 * (clavier matériel, cas où focusout n'arrive pas). */
function isKeyboardField(el) {
  if (!el) return false;
  if (el.isContentEditable) return true;
  const tag = el.tagName;
  if (tag === "TEXTAREA" || tag === "SELECT") return true;
  if (tag === "INPUT") {
    const t = (el.type || "text").toLowerCase();
    // Les types sans clavier logiciel (boutons, cases, curseurs…) n'y comptent pas.
    return !["button", "submit", "reset", "checkbox", "radio", "range", "color", "file", "image"].includes(t);
  }
  return false;
}

function wireKeyboardAwareBars() {
  const body = document.body;
  const setOpen = (open) => body.classList.toggle("keyboard-open", !!open);
  const fieldFocused = () => isKeyboardField(document.activeElement);

  const vv = window.visualViewport;
  const vvShrunk = () => {
    if (!vv) return false;
    // Clavier présumé ouvert si la fenêtre visuelle perd plus de 25 % de hauteur.
    return window.innerHeight - vv.height > window.innerHeight * 0.25;
  };

  document.addEventListener("focusin", (e) => {
    if (isKeyboardField(e.target)) setOpen(true);
  });
  document.addEventListener("focusout", () => {
    // On laisse le focus se déplacer (champ -> champ) avant de décider de réafficher.
    setTimeout(() => { if (!fieldFocused() && !vvShrunk()) setOpen(false); }, 60);
  });

  if (vv) {
    const onVv = () => {
      if (vvShrunk()) setOpen(true);
      else if (!fieldFocused()) setOpen(false);
    };
    vv.addEventListener("resize", onVv);
    vv.addEventListener("scroll", onVv);
  }
}

/* ============================== Fermeture du clavier façon iOS (beta.22.6)
 * Manu (vrai iPhone, PWA) : le clavier se masque bien mais rien ne permettait d'en
 * sortir. On ajoute les trois gestes standards iOS, qui COEXISTENT :
 *   1. Tap sur une zone non interactive (fond, titre, espace) -> blur du champ.
 *   2. Défilement tactile VOLONTAIRE (> ~10 px, doigt) -> blur. On ignore le
 *      recentrage automatique d'iOS (scroll programmatique : aucun touchmove) et
 *      le scroll DANS une liste ouverte (combobox .cb-list, feuille .sheet-list).
 *   3. Entrée sur un champ d'une ligne -> blur (enterkeyhint="done"). Dans la
 *      recherche d'une feuille : Entrée choisit l'unique résultat, sinon blur.
 * L'autosave étant câblé sur blur/change (cf. autosaveField), aucune saisie n'est
 * perdue : fermer le clavier revient à toucher ailleurs. */

// Champ à clavier TEXTE logiciel (hors date/heure/select : pickers natifs iOS,
// fermés nativement au tap extérieur, et hors boutons/cases).
function isTextKeyboardField(el) {
  if (!el) return false;
  if (el.isContentEditable) return true;
  if (el.tagName === "TEXTAREA") return true;
  if (el.tagName === "INPUT") {
    const t = (el.type || "text").toLowerCase();
    return ["text", "search", "email", "tel", "url", "password", "number"].includes(t);
  }
  return false;
}

// Cibles interactives : un tap dessus garde/déplace le focus ou déclenche une
// action -> on ne le traite PAS comme un tap hors champ.
const DISMISS_INTERACTIVE_SEL =
  'input, textarea, select, button, a, label, summary, [role="button"],'
  + ' [role="option"], [contenteditable=""], [contenteditable="true"],'
  + ' .cb-input, .cb-option, .sheet-item';
// Conteneurs scrollables où un défilement ne doit PAS fermer le clavier.
const DISMISS_KEEP_SCROLL_SEL = ".cb-list, .sheet-list";

// Champ texte d'une ligne (INPUT, pas TEXTAREA) qui mérite enterkeyhint="done"
// et la touche Entrée = Terminé. Le combobox (.cb-input) gère son propre Entrée.
function isSingleLineTextInput(el) {
  if (!(el instanceof HTMLInputElement)) return false;
  if (el.classList.contains("cb-input")) return false;
  const t = (el.type || "text").toLowerCase();
  return ["text", "search", "email", "tel", "url", "number"].includes(t);
}

// Entrée dans un champ de recherche de feuille (« Choisir un site »…) : sélectionne
// l'unique résultat s'il n'y en a qu'un, sinon ferme le clavier. Renvoie true si
// le cas a été traité (l'appelant a déjà fait preventDefault).
function sheetSearchSubmit(el) {
  const sheet = el.closest(".sheet-overlay");
  if (!sheet || !el.classList.contains("filter-input")) return false;
  const list = sheet.querySelector(".sheet-list");
  const items = list
    ? list.querySelectorAll(".sheet-item:not(.sheet-back):not(.sheet-create)")
    : [];
  if (items.length === 1) items[0].click();
  else el.blur();
  return true;
}

function wireKeyboardDismiss() {
  const doc = document;
  const activeTextField = () => {
    const el = doc.activeElement;
    return isTextKeyboardField(el) ? el : null;
  };

  // enterkeyhint="done" sur les champs d'une ligne (sauf si déjà fixé). Posé au
  // focus pour couvrir les champs rendus dynamiquement (tours, fiches, feuilles).
  doc.addEventListener("focusin", (e) => {
    const el = e.target;
    if (isSingleLineTextInput(el) && !el.getAttribute("enterkeyhint")) {
      const isSheetSearch = el.classList.contains("filter-input") && el.closest(".sheet-overlay");
      el.setAttribute("enterkeyhint", isSheetSearch ? "go" : "done");
    }
  });

  // 1. Tap hors champ : blur. touchend passif, aucun preventDefault -> on ne casse
  // ni l'ouverture des listes ni les boutons (eux gardent leur comportement).
  doc.addEventListener("touchend", (e) => {
    const ed = activeTextField();
    if (!ed) return;
    const target = e.target;
    if (target && target.closest && target.closest(DISMISS_INTERACTIVE_SEL)) return;
    ed.blur();
  }, { passive: true });

  // 2. Défilement tactile volontaire : blur. On mémorise le point de départ et si
  // le geste a démarré dans une liste défilante à préserver.
  let startY = null;
  let keepScroll = false;
  doc.addEventListener("touchstart", (e) => {
    const t = e.touches && e.touches[0];
    startY = t ? t.clientY : null;
    keepScroll = !!(e.target && e.target.closest && e.target.closest(DISMISS_KEEP_SCROLL_SEL));
  }, { passive: true });
  doc.addEventListener("touchmove", (e) => {
    if (startY == null || keepScroll) return;
    const ed = activeTextField();
    if (!ed) return;
    const t = e.touches && e.touches[0];
    if (!t) return;
    if (Math.abs(t.clientY - startY) > 10) {
      ed.blur();
      startY = null;
    }
  }, { passive: true });

  // 3. Entrée sur un champ d'une ligne : Terminé (blur) ou, en recherche de feuille,
  // sélection de l'unique résultat. Les champs d'un <form> à bouton submit (login
  // OTP) gardent leur soumission native. Le combobox gère son propre Entrée.
  doc.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || e.isComposing) return;
    const el = e.target;
    if (!isSingleLineTextInput(el)) return;
    if (el.form && el.form.querySelector('button[type="submit"], input[type="submit"]')) return;
    e.preventDefault();
    if (sheetSearchSubmit(el)) return;
    el.blur();
  });
}

/* ============================================================= Vue "Aujourd'hui" */
async function loadToday() {
  const chauffeurId = state.chauffeur ? state.chauffeur.id : null;
  let lv = null;
  state.prefillData = {};
  if (chauffeurId) {
    try {
      state.prefillData = (await rpcPrefill(chauffeurId)) || {};
    } catch (err) {
      reportIfVersionMismatch(err);
    }
    if (state.prefillData.lv_id) {
      try {
        lv = await getLv(state.prefillData.lv_id);
      } catch (err) {
        /* ignore */
      }
    }
    if (!lv) {
      try {
        lv = await getLvDuJour(chauffeurId);
      } catch (err) {
        /* ignore */
      }
    }
    // Nouvelle lettre : reprise des créneaux horaires de la dernière lettre
    // (mémoire). À défaut d'historique (premier bon du chauffeur), on pré-remplit
    // un créneau de journée 07:00–16:00 plutôt qu'une ligne vide (retour beta.15).
    if (!lv) {
      let heures = null;
      try {
        heures = await rpcDernieresHeures(chauffeurId);
      } catch (err) {
        /* pas bloquant : on retombe sur le créneau par défaut */
      }
      state.prefillData.heures = (Array.isArray(heures) && heures.length)
        ? heures
        : [{ debut: "07:00", fin: "16:00" }];
    }
  }
  state.lv = lv;
  fillHeaderForm(lv || state.prefillData);
  renderLvNumero();
  refreshDeleteButton();
  refreshSignButton();
  await loadLvProjets();
  renderLvProjetsHeader();
  await loadPrestationsFor(lv);
  await loadToursFor(lv);
  scheduleLvCompleteness();
}

async function loadToursFor(lv) {
  const listEl = document.getElementById("tours-list");
  listEl.innerHTML = "";
  state.tours = [];
  // beta.35 : métadonnées des photos (1 requête par lettre, en parallèle des tours).
  const photosReady = linePhotos.loadLv(lv).catch(() => {});
  if (!lv) {
    await renderDraftTour(); // E5 : tour vide dès l'ouverture d'une nouvelle lettre
    await refreshWeightGauge();
    return;
  }
  let tours = [];
  try {
    tours = await getTours(lv.id);
  } catch (err) {
    reportIfVersionMismatch(err);
  }
  await photosReady;
  for (const tour of tours) {
    let lignes = [];
    try {
      lignes = await getLignes(tour.id);
    } catch (err) {
      /* ignore */
    }
    const entry = { tour, lignes };
    state.tours.push(entry);
    await renderTourCard(entry);
  }
  if (state.tours.length === 0) {
    await renderDraftTour(); // E5 : lettre existante sans tour -> un tour vide proposé
  }
  await refreshWeightGauge();
}

// beta.37 : `reuse` = carte du tour brouillon à promouvoir SUR PLACE en tour réel
// (pas de re-rendu : la saisie en cours dans sa ligne brouillon est conservée).
async function renderTourCard(entry, { reuse = null } = {}) {
  const { tour, lignes } = entry;
  const tpl = document.getElementById("tpl-tour");
  const node = reuse || tpl.content.firstElementChild.cloneNode(true);
  if (reuse) delete node.dataset.draft;
  node.dataset.tourId = tour.id;
  node._entry = entry;
  node.querySelector(".tour-card-title").textContent = `Tour n°${tour.ordre}`;

  const chargementSel = node.querySelector(".f-site-chargement");
  const dechargementSel = node.querySelector(".f-site-dechargement");
  const siteOptions = state.refs.sites || [];
  populateSelect(chargementSel, siteOptions, (s) => s.id, (s) => s.nom, "Choisir un site…");
  populateSelect(dechargementSel, siteOptions, (s) => s.id, (s) => s.nom, "Choisir un site…");

  // beta.28 : extrémités = site permanent OU adresse de chantier libre ; inversion.
  wireTourEndpoints(node, { tour });

  node.querySelector(".btn-delete-tour").onclick = () => handleDeleteTour(entry, node);
  node.querySelector(".btn-add-ligne").onclick = () => handleAddLigne(entry, node, "aller");
  // beta.38 : Aller / Retour.
  node.querySelector(".btn-add-retour").onclick = () => handleAddRetour(entry, node);
  node.querySelector(".btn-delete-retour").onclick = () => handleDeleteRetour(entry, node);
  node.querySelector(".btn-add-ligne-retour").onclick = () => handleAddLigne(entry, node, "retour");
  refreshRetourSection(node, tour);

  // beta.22.3 : repli MANUEL (tous ouverts par défaut) + ligne de résumé quand replié.
  const collapseBtn = node.querySelector(".tour-collapse");
  const summaryEl = node.querySelector(".tour-summary");
  const buildSummary = () => {
    const chg = endpointLabel(tour, "chargement", siteLabelById, "");
    const dch = endpointLabel(tour, "dechargement", siteLabelById, "");
    const etapes = [chg || null, dch || null];
    if (tour.avec_retour && chg) etapes.push(chg); // beta.38 : A → B → A
    const trajet = etapes.filter(Boolean).join(" → ") || "Tour vide";
    const q = (entry.lignes || []).reduce((s, l) => s + (parseFloat(String(l.quantite).replace(",", ".")) || 0), 0);
    const unite = (entry.lignes && entry.lignes[0] && entry.lignes[0].unite) || "t";
    const nPhotos = linePhotos.countForTour(tour.id);
    const photosTxt = nPhotos ? ` · ${nPhotos} photo${nPhotos > 1 ? "s" : ""}` : "";
    summaryEl.textContent = (q > 0 ? `${trajet} · ${frQty(q)} ${uniteLabel(unite, q)}` : trajet) + photosTxt;
  };
  node._buildSummary = buildSummary;
  collapseBtn.onclick = () => {
    const collapsed = node.classList.toggle("is-collapsed");
    collapseBtn.setAttribute("aria-expanded", String(!collapsed));
    if (collapsed) { buildSummary(); summaryEl.hidden = false; } else { summaryEl.hidden = true; }
  };

  if (reuse) return node; // lignes (brouillon comprise) déjà rendues, déjà en place

  // beta.37 : un tour (aller / retour) sans ligne affiche d'office une 1re ligne
  // d'article vide. beta.38 : chaque sens a sa liste.
  for (const sens of ["aller", "retour"]) {
    if (sens === "retour" && !tour.avec_retour) continue;
    const list = lignesListFor(node, sens);
    const ls = lignesDuSens(lignes, sens);
    for (const ligne of ls) renderLigneRow(list, entry, ligne);
    if (!ls.length) renderDraftLigneRow(node, () => entry, sens);
  }

  // Affichage du plus RÉCENT en haut : on insère en tête (la numérotation `ordre`
  // reste chronologique ; le PDF ordonne 1 -> N).
  document.getElementById("tours-list").prepend(node);
  initTooltips(node);
  return node;
}

// beta.37 : ligne d'article vide affichée d'office (tour ajouté, tour vide
// d'ouverture, tour sans ligne). Non enregistrée tant qu'elle est vide : absente du
// PDF / récap, aucun champ rouge. Saisie d'une nature / quantité ou photo -> la
// ligne (et au besoin le tour) s'enregistre. `getEntry` renvoie (ou crée) l'entrée
// { tour, lignes } du tour. Jamais sur une lettre signée (immuable).
function renderDraftLigneRow(cardNode, getEntry, sens = "aller") {
  if (state.lv && state.lv.statut === "signee") return null;
  const lignesList = lignesListFor(cardNode, sens);
  if (!lignesList || lignesList.querySelector('.ligne-row[data-draft-ligne="1"]')) return null;
  return renderLigneRow(lignesList, null, newDraftLigne(sens), { getEntry });
}

// beta.38 : liste des lignes d'un sens dans une carte de tour.
function lignesListFor(cardNode, sens = "aller") {
  return sens === "retour"
    ? cardNode.querySelector(".lignes-list-retour")
    : cardNode.querySelector(".lignes-list:not(.lignes-list-retour)");
}

// beta.38.2 : nom COURT d'un lieu (site « Société · lieu » ; adresse : avant la 1re virgule).
function lieuCourt(tour, which) {
  if (!tour) return "";
  const adr = which === "chargement" ? tour.chargement_adresse : tour.dechargement_adresse;
  if (adr) return String(adr).split(",")[0].trim();
  const sid = which === "chargement" ? tour.site_chargement_id : tour.site_dechargement_id;
  return sid != null ? (siteLabelById(sid) || "") : "";
}
function trajetHtml(from, to) {
  return `${escapeHtml(from)}<span class="arrow" aria-hidden="true">→</span>${escapeHtml(to)}`;
}

// beta.38.2 : retour lisible. Bouton pleine largeur « + Retour chargé : B → A » sous
// les lignes de l'aller (grisé tant que les deux lieux ne sont pas remplis) ; avec un
// retour, deux blocs titrés « Aller : A → B » et « Retour : B → A » (le retour suit
// l'aller : modification d'une extrémité, « Inverser »). Rien sur une lettre signée.
function refreshRetourSection(node, tour) {
  const section = node.querySelector(".tour-retour");
  const addWrap = node.querySelector(".tour-retour-add");
  const addBtn = node.querySelector(".btn-add-retour");
  if (!section || !addBtn || !addWrap) return;
  const signee = !!(state.lv && state.lv.statut === "signee");
  const avec = !!(tour && tour.avec_retour);
  const a = lieuCourt(tour, "chargement");
  const b = lieuCourt(tour, "dechargement");
  section.hidden = !avec;
  addWrap.classList.toggle("is-hidden", avec || signee);
  addBtn.disabled = !(a && b);
  // Un seul élément enfant : le bouton est en flex, le libellé doit couler d'un bloc.
  addBtn.innerHTML = `<span class="btn-add-retour-label">${a && b ? `+ Retour chargé : ${trajetHtml(b, a)}` : "+ Retour chargé (vers le lieu de départ)"}</span>`;
  addBtn.setAttribute("aria-label", a && b ? `Ajouter un retour chargé de ${b} vers ${a}` : "Retour chargé : remplir d'abord le chargement et le déchargement");
  const delBtn = section.querySelector(".btn-delete-retour");
  if (delBtn) delBtn.hidden = signee;
  const addLigne = section.querySelector(".btn-add-ligne-retour");
  if (addLigne) addLigne.hidden = signee;
  const allerTitle = node.querySelector(".tour-aller-title");
  if (allerTitle) {
    allerTitle.hidden = !avec;
    allerTitle.innerHTML = `Aller : ${trajetHtml(a || "—", b || "—")}`;
  }
  const retourTitle = section.querySelector(".tour-retour-title");
  if (retourTitle) retourTitle.innerHTML = `Retour : ${trajetHtml(b || "—", a || "—")}`;
}

// beta.38 : « + Retour » -> avec_retour, 1re ligne vide d'office au retour, puis
// reprise des lignes du dernier chargement fait au lieu B (si elles sont vides).
async function handleAddRetour(entry, node) {
  const tour = entry.tour;
  if (tour.avec_retour) return;
  try { await patchRemote("tours", tour.id, { avec_retour: true }); }
  catch (err) { alert("Enregistrement impossible : " + (err.message || err)); return; }
  tour.avec_retour = true;
  pushServerUndo();
  refreshRetourSection(node, tour);
  renderDraftLigneRow(node, () => entry, "retour");
  const first = node.querySelector(".tour-retour .ligne-row");
  if (first) { try { first.scrollIntoView({ block: "nearest" }); } catch (e) { /* ignore */ } }
  maybeReprendreChargement(node, tour, "retour").catch(() => {});
  await refreshWeightGauge();
}

// beta.38 : suppression du retour (ses lignes et leurs photos). Confirmation simple
// seulement si une ligne du retour est remplie ou porte une photo.
async function handleDeleteRetour(entry, node) {
  const tour = entry.tour;
  const list = lignesListFor(node, "retour");
  const retour = lignesDuSens(entry.lignes, "retour");
  const remplie = retour.some((l) => !isLigneVide(l) || linePhotos.countForLine(l.id) > 0)
    || Array.from(list.querySelectorAll('.ligne-row[data-draft-ligne="1"]')).some((r) => !isLigneVide(ligneRowValues(r)));
  if (remplie && !confirm("Supprimer le retour et ses lignes ?")) return;
  for (const l of retour) {
    try { await deleteLigne(l.id); } catch (e) { /* déjà supprimée */ }
  }
  entry.lignes = entry.lignes.filter((l) => sensOf(l) !== "retour");
  try { await patchRemote("tours", tour.id, { avec_retour: false }); }
  catch (err) { alert("Enregistrement impossible : " + (err.message || err)); return; }
  tour.avec_retour = false;
  list.querySelectorAll(".ligne-row").forEach((r) => r.remove());
  const hint = node.querySelector(".tour-retour .lignes-reprise-hint");
  if (hint) hint.hidden = true;
  pushServerUndo();
  refreshRetourSection(node, tour);
  await refreshWeightGauge();
}

// Valeurs saisies dans une ligne (brouillon ou non), au format isLigneVide.
function ligneRowValues(row) {
  const art = row.querySelector(".f-ligne-article");
  const qte = row.querySelector(".f-ligne-quantite");
  return { article_id: art && art.value ? art.value : null, quantite: qte ? qte.value : null };
}

function renderLigneRow(lignesList, entry, ligne, { getEntry = null } = {}) {
  const tpl = document.getElementById("tpl-ligne");
  const node = tpl.content.firstElementChild.cloneNode(true);
  if (ligne.id != null) node.dataset.ligneId = ligne.id;
  else node.dataset.draftLigne = "1";

  const articleSel = node.querySelector(".f-ligne-article");
  populateSelect(articleSel, state.refs.articles, (a) => a.id, (a) => a.nom, "Article…");
  articleSel.value = ligne.article_id != null ? String(ligne.article_id) : "";
  enhanceSelect(articleSel, {
    entity: "article", driverId: driverIdForRecents, placeholder: "Article…", wrapClass: "cb-area-article",
    createLabel: "un article",
    onCreate: (text) => openQuickCreate("article", text),
    onEdit: (value) => openQuickCreate("article", "", value), canEdit: () => true,
  });

  const qteInput = node.querySelector(".f-ligne-quantite");
  qteInput.value = frQty(ligne.quantite);

  const uniteSel = node.querySelector(".f-ligne-unite");
  uniteSel.value = ligne.unite || UNITE_PAR_DEFAUT;

  // beta.37 : une ligne brouillon (id null) est créée en base à la 1re valeur utile
  // (nature ou quantité) ou à la 1re photo ; une seule création même si plusieurs
  // champs s'enregistrent en même temps.
  const resolveEntry = getEntry || (async () => entry);
  let creating = null;
  const ensureLigne = () => {
    if (ligne.id != null) return Promise.resolve(ligne.id);
    if (!creating) {
      creating = (async () => {
        const e = await resolveEntry();
        if (!e || !e.tour || e.tour.id == null) throw new Error("tour non enregistré");
        const row = await createLigne({ tour_id: e.tour.id, unite: uniteSel.value || UNITE_PAR_DEFAUT, sens: sensOf(ligne) });
        delete ligne._draft;
        Object.assign(ligne, row);
        entry = e;
        if (!e.lignes.includes(ligne)) e.lignes.push(ligne);
        node.dataset.ligneId = ligne.id;
        delete node.dataset.draftLigne;
        pushServerUndo();
        return ligne.id;
      })().catch((err) => {
        creating = null;
        showToast("Ligne non enregistrée pour le moment (hors ligne ?).");
        throw err;
      });
    }
    return creating;
  };
  const ensureIfFilled = async () => {
    if (ligne.id != null) return ligne.id;
    if (!draftLigneDoitEtreEnregistree(ligneRowValues(node))) return null; // reste brouillon
    return ensureLigne();
  };
  wireAutosaveField(articleSel, { table: "tour_lignes", ensureId: ensureIfFilled, field: "article_id", transform: toIntOrNull });
  wireAutosaveField(qteInput, { table: "tour_lignes", ensureId: ensureIfFilled, field: "quantite", transform: parseFrFloat });
  wireAutosaveField(uniteSel, { table: "tour_lignes", ensureId: ensureIfFilled, field: "unite" });

  // Ces 3 champs déclenchent une remise en cache hors-ligne (autosave 600ms).
  // beta.34 : toute édition manuelle « verrouille » la ligne (plus jamais écrasée
  // par une reprise automatique au changement de lieu de chargement).
  [articleSel, qteInput, uniteSel].forEach((el) => {
    el.addEventListener("change", () => {
      ligne._userTouched = true;
      ligne._reprise = false;
      setTimeout(refreshWeightGauge, 750);
    });
  });
  uniteSel.addEventListener("change", () => {
    if (state.chauffeur && articleSel.value) {
      rpcSetDerniereUnite(state.chauffeur.id, parseInt(articleSel.value, 10), uniteSel.value).catch(() => {});
    }
  });

  node.querySelector(".btn-delete-ligne").addEventListener("click", async () => {
    if (ligne.id == null && creating) { try { await creating; } catch (e) { /* reste brouillon */ } }
    if (ligne.id == null) { node.remove(); return; } // brouillon : rien en base
    handleDeleteLigne(entry, ligne, node);
  });

  lignesList.appendChild(node);
  // beta.35 : photos ; beta.37 : sur une ligne brouillon, la photo enregistre
  // d'abord la ligne (et le tour) pour pouvoir la rattacher.
  linePhotos.mountLine(node, {
    tour: entry ? entry.tour : null,
    ligne,
    ensure: async () => {
      await ensureLigne();
      ligne._userTouched = true; // ligne porteuse de photo : jamais remplacée
      return { tour: entry.tour, ligne };
    },
  });
  return node;
}

async function handleAddLigne(entry, cardNode, sens = "aller") {
  const list = lignesListFor(cardNode, sens);
  // beta.37 : une ligne vide est déjà affichée -> on la cible (pas de 2e ligne vide).
  const draftRow = list.querySelector('.ligne-row[data-draft-ligne="1"]');
  if (draftRow) { focusLigneRow(draftRow); return; }
  try {
    // beta.38 : unité par défaut « benne » ; ligne rattachée à son sens.
    const ligne = await createLigne({ tour_id: entry.tour.id, unite: UNITE_PAR_DEFAUT, sens });
    entry.lignes.push(ligne);
    renderLigneRow(list, entry, ligne);
    pushServerUndo();
    await refreshWeightGauge();
  } catch (err) {
    console.error(err);
    alert("Impossible d'ajouter la ligne pour le moment (hors ligne ?). La création d'une ligne nécessite un aller-retour réseau.");
  }
}

function focusLigneRow(row) {
  const target = row.querySelector(".cb-input") || row.querySelector(".f-ligne-quantite");
  try { row.scrollIntoView({ block: "nearest" }); if (target) target.focus(); } catch (e) { /* ignore */ }
}

async function handleDeleteLigne(entry, ligne, node) {
  try {
    await deleteLigne(ligne.id);
    entry.lignes = entry.lignes.filter((l) => l.id !== ligne.id);
    node.remove();
    pushServerUndo();
    await refreshWeightGauge();
  } catch (err) {
    console.error(err);
  }
}

async function handleDeleteTour(entry, node) {
  try {
    await deleteTour(entry.tour.id);
    state.tours = state.tours.filter((t) => t.tour.id !== entry.tour.id);
    node.remove();
    pushServerUndo();
    await refreshWeightGauge();
  } catch (err) {
    console.error(err);
  }
}

// Crée réellement un tour en base (crée la LV au besoin ; le 1er tour attribue le
// numéro KER-##### via trigger) et renvoie l'entrée { tour, lignes }.
async function createTourEntry() {
  const lvId = await ensureLv();
  const ordre = state.tours.length + 1;
  // beta.37 : tour n°N (N >= 2) -> chargement = déchargement du tour N-1 (site ou
  // adresse de chantier), s'il est renseigné. Le trigger serveur (beta.28) fait la
  // même chose quand le chargement n'est pas fourni et garde la main sur la
  // livraison (dernière adresse de chantier) : aucun conflit.
  const prefill = chargementDepuisPrecedent(tourPrecedent(state.tours)) || {};
  const tour = await createTour({ lv_id: lvId, ordre, ...prefill });
  const entry = { tour, lignes: [] };
  state.tours.push(entry);
  try {
    state.lv = await getLv(lvId);
  } catch (err) {
    /* ignore */
  }
  renderLvNumero();
  pushServerUndo();
  return entry;
}

function removeDraftTour() {
  const d = document.querySelector('#tours-list [data-draft="1"]');
  if (d) d.remove();
}

async function addTour() {
  try {
    removeDraftTour(); // le « + » remplace l'éventuel tour vide d'ouverture
    const entry = await createTourEntry();
    const node = await renderTourCard(entry);
    // beta.22.3 : nouveau tour EN HAUT (déjà via prepend) ; focus sur son 1er champ.
    const first = node && node.querySelector(".site-display");
    if (first) { try { first.scrollIntoView({ block: "nearest" }); first.focus(); } catch (e) { /* ignore */ } }
    await refreshWeightGauge();
    // beta.37 : chargement pré-rempli -> reprise des lignes du dernier chargement à
    // ce lieu (beta.34), la ligne vide d'office étant remplacée.
    if (entry.tour.site_chargement_id != null || entry.tour.chargement_adresse) {
      maybeReprendreChargement(node, entry.tour).catch(() => {});
    }
  } catch (err) {
    console.error(err);
    alert("Impossible de créer le tour pour le moment (hors ligne ?). La création nécessite un aller-retour réseau.");
  }
}

// beta.22 (E5) : un tour VIDE affiché dès l'ouverture d'une nouvelle lettre. Il
// n'est PAS enregistré tant qu'il est vide (aucune LV créée, aucun numéro, absent
// du PDF) ; il ne bloque rien. Il se « matérialise » en tour réel au 1er choix.
async function renderDraftTour() {
  const tpl = document.getElementById("tpl-tour");
  const node = tpl.content.firstElementChild.cloneNode(true);
  node.dataset.draft = "1";
  node.querySelector(".tour-card-title").textContent = `Tour n°${state.tours.length + 1}`;

  const chargementSel = node.querySelector(".f-site-chargement");
  const dechargementSel = node.querySelector(".f-site-dechargement");
  const siteOptions = state.refs.sites || [];
  populateSelect(chargementSel, siteOptions, (s) => s.id, (s) => s.nom, "Choisir un site…");
  populateSelect(dechargementSel, siteOptions, (s) => s.id, (s) => s.nom, "Choisir un site…");

  // beta.37 : le tour est promu SUR PLACE (même carte) ; une seule création même
  // si plusieurs actions la déclenchent (saisie de la ligne + choix d'un lieu).
  let materializing = null;
  const ensureTour = () => {
    if (!materializing) {
      materializing = (async () => {
        const entry = await createTourEntry();
        await renderTourCard(entry, { reuse: node });
        return entry;
      })().catch((err) => { materializing = null; throw err; });
    }
    return materializing;
  };
  const materialize = async (apply) => {
    let entry;
    try {
      entry = await ensureTour();
    } catch (err) {
      console.error(err);
      alert("Impossible de créer le tour pour le moment (hors ligne ?).");
      return null;
    }
    if (apply) await apply(entry, node);
    await refreshWeightGauge();
    return entry;
  };

  // beta.28 : la saisie (site ou adresse de chantier) matérialise le tour au 1er
  // choix (le brouillon n'est pas persisté tant qu'on n'a rien choisi).
  wireTourEndpoints(node, { tour: null, materialize });

  node.querySelector(".btn-delete-tour").onclick = () => node.remove();
  node.querySelector(".btn-add-ligne").onclick = () => {
    const draftRow = lignesListFor(node, "aller").querySelector('.ligne-row[data-draft-ligne="1"]');
    if (draftRow) { focusLigneRow(draftRow); return; } // rien à créer pour l'instant
    materialize(async (entry, realNode) => handleAddLigne(entry, realNode, "aller"));
  };
  // beta.38 : « + Retour » sur le tour vide -> le tour est enregistré puis le retour ajouté.
  node.querySelector(".btn-add-retour").onclick = () =>
    materialize(async (entry, realNode) => handleAddRetour(entry, realNode));
  refreshRetourSection(node, null);
  // le brouillon n'a pas de repli (toujours ouvert) : on neutralise le chevron.
  const col = node.querySelector(".tour-collapse");
  if (col) col.onclick = (e) => e.preventDefault();

  // beta.37 : 1re ligne d'article vide affichée d'office (non enregistrée).
  renderDraftLigneRow(node, ensureTour);

  document.getElementById("tours-list").prepend(node);
  initTooltips(node);
}

/* ========================================================= Prestations (H) == */
// Bloc « Prestations » à part, AVANT les tours. Une ligne = prestation + quantité
// + unité + matériel (déduit du camion de la lettre, modifiable). À chaque
// nouvelle lettre, la PREMIÈRE prestation de la dernière lettre du chauffeur est
// reprise (modifiable / supprimable) — cf. promotePendingPrestation().

function defaultMaterielForLv() {
  const camId = state.lv ? state.lv.camion_id : (state.prefillData && state.prefillData.camion_id);
  if (camId == null) return null;
  const cam = (state.refs.camions || []).find((c) => String(c.id) === String(camId));
  return cam && cam.materiel_id != null ? cam.materiel_id : null;
}

async function loadPrestationsFor(lv) {
  const listEl = document.getElementById("prestations-list");
  if (!listEl) return;
  listEl.innerHTML = "";
  state.prestations = [];
  state.pendingPrestation = null;
  if (lv) {
    let lignes = [];
    try {
      lignes = await getPrestationsLv(lv.id);
    } catch (err) {
      reportIfVersionMismatch(err);
    }
    for (const ligne of lignes) {
      state.prestations.push(ligne);
      renderPrestationRow(ligne, false);
    }
    return;
  }
  // Nouvelle lettre : report automatique de la première prestation du chauffeur.
  const chauffeurId = state.chauffeur ? state.chauffeur.id : null;
  if (!chauffeurId) return;
  let prefill = null;
  try {
    prefill = await rpcDernierePrestation(chauffeurId);
  } catch (err) {
    /* pas bloquant */
  }
  if (prefill && (prefill.prestation_id != null || prefill.unite)) {
    state.pendingPrestation = {
      prestation_id: prefill.prestation_id != null ? prefill.prestation_id : null,
      quantite: prefill.quantite != null ? prefill.quantite : null,
      unite: prefill.unite || null,
      materiel_id: prefill.materiel_id != null ? prefill.materiel_id : defaultMaterielForLv(),
    };
    renderPrestationRow(state.pendingPrestation, true);
  }
}

function renderPrestationRow(ligne, pending) {
  const listEl = document.getElementById("prestations-list");
  const tpl = document.getElementById("tpl-prestation");
  const node = tpl.content.firstElementChild.cloneNode(true);
  if (!pending) node.dataset.prestationId = ligne.id;

  const prestSel = node.querySelector(".f-prestation-prestation");
  populateSelect(prestSel, state.refs.prestations, (p) => p.id, (p) => p.libelle, "Prestation…");
  prestSel.value = ligne.prestation_id != null ? String(ligne.prestation_id) : "";
  enhanceSelect(prestSel, { entity: "prestation", driverId: driverIdForRecents, placeholder: "Prestation…", wrapClass: "cb-area-prestation" });

  const qteInput = node.querySelector(".f-prestation-quantite");
  qteInput.value = frQty(ligne.quantite);

  const uniteSel = node.querySelector(".f-prestation-unite");
  uniteSel.value = ligne.unite || "jour";

  const materielSel = node.querySelector(".f-prestation-materiel");
  populateSelect(materielSel, state.refs.materiels, (m) => m.id, (m) => m.libelle, "Matériel…");
  materielSel.value = ligne.materiel_id != null ? String(ligne.materiel_id) : "";
  enhanceSelect(materielSel, { entity: "materiel", driverId: driverIdForRecents, placeholder: "Matériel…", wrapClass: "cb-area-materiel" });

  // Choisir une prestation applique son unité par défaut (catalogue).
  prestSel.addEventListener("change", () => {
    const p = (state.refs.prestations || []).find((x) => String(x.id) === prestSel.value);
    if (p && p.unite_defaut && uniteSel.value !== p.unite_defaut) {
      uniteSel.value = p.unite_defaut;
      uniteSel.dispatchEvent(new Event("change"));
    }
  });

  if (pending) {
    const promote = async () => {
      state.pendingPrestation = {
        prestation_id: toIntOrNull(prestSel.value),
        quantite: parseFrFloat(qteInput.value),
        unite: uniteSel.value || null,
        materiel_id: toIntOrNull(materielSel.value),
      };
      try {
        await ensureLv(); // crée la lettre puis persiste la prestation reprise
      } catch (err) {
        console.error(err);
      }
    };
    [prestSel, qteInput, uniteSel, materielSel].forEach((el) => el.addEventListener("change", promote));
    node.querySelector(".btn-delete-prestation").addEventListener("click", () => {
      state.pendingPrestation = null;
      node.remove();
    });
  } else {
    wireAutosaveField(prestSel, { table: "lv_prestations", id: ligne.id, field: "prestation_id", transform: toIntOrNull });
    wireAutosaveField(qteInput, { table: "lv_prestations", id: ligne.id, field: "quantite", transform: parseFrFloat });
    wireAutosaveField(uniteSel, { table: "lv_prestations", id: ligne.id, field: "unite" });
    wireAutosaveField(materielSel, { table: "lv_prestations", id: ligne.id, field: "materiel_id", transform: toIntOrNull });
    node.querySelector(".btn-delete-prestation").addEventListener("click", () => handleDeletePrestation(ligne, node));
  }
  listEl.appendChild(node);
  return node;
}

// Persiste la prestation reportée dès que la lettre existe (appelé par ensureLv).
async function promotePendingPrestation() {
  if (!state.pendingPrestation || !state.lv) return;
  const p = state.pendingPrestation;
  state.pendingPrestation = null;
  try {
    await createPrestationLigne({
      lv_id: state.lv.id,
      prestation_id: p.prestation_id,
      quantite: p.quantite,
      unite: p.unite,
      materiel_id: p.materiel_id,
      ordre: 1,
    });
    await loadPrestationsFor(state.lv); // remplace la ligne « en attente » par la persistée
    pushServerUndo();
  } catch (err) {
    console.error(err);
    state.pendingPrestation = p; // on ne perd pas la saisie en cas d'échec
  }
}

async function handleAddPrestation() {
  try {
    const lvId = await ensureLv();
    const ligne = await createPrestationLigne({
      lv_id: lvId,
      unite: "jour",
      materiel_id: defaultMaterielForLv(),
      ordre: state.prestations.length + 1,
    });
    state.prestations.push(ligne);
    renderPrestationRow(ligne, false);
    renderLvNumero();
    pushServerUndo();
  } catch (err) {
    console.error(err);
    alert("Impossible d'ajouter la prestation pour le moment (hors ligne ?). La création nécessite un aller-retour réseau.");
  }
}

async function handleDeletePrestation(ligne, node) {
  try {
    await deletePrestationLigne(ligne.id);
    state.prestations = state.prestations.filter((p) => p.id !== ligne.id);
    node.remove();
    pushServerUndo();
  } catch (err) {
    console.error(err);
  }
}

/* ---------------------------------------------- Mise en cache hors-ligne (e/g) */
// Charge estimée / % PTAC supprimés en beta.11 : ce hook ne fait plus que
// entretenir l'instantané hors-ligne et le PDF local (appelé après modification).
async function refreshWeightGauge() {
  await cacheTodaySnapshot();
}

async function cacheTodaySnapshot() {
  if (!state.lv) return;
  const snapshot = {
    savedAt: new Date().toISOString(),
    lv: state.lv,
    tours: state.tours.map(({ tour, lignes }) => ({ tour, lignes })),
    articlesById: Object.fromEntries((state.refs.articles || []).map((a) => [a.id, a.nom])),
    sitesById: Object.fromEntries((state.refs.sites || []).map((s) => [s.id, s.nom])),
  };
  await idbSet("cache", "today-snapshot", snapshot).catch(() => {});
  // Entretien du PDF hors-ligne de la lettre du jour (debounce, chauffeur connecté).
  schedulePdfCacheRefresh(state.lv);
}

/* ============================================= Export PDF de la lettre (g) == */
const PDF_ICON_SVG =
  '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M12 18v-6"/><path d="m9 15 3 3 3-3"/></svg>';

function connectedChauffeurId() {
  return state.chauffeur && state.chauffeur.id != null ? state.chauffeur.id : null;
}

// Nom du client d'une lettre : via le projet rattaché, sinon l'expéditeur saisi.
function lvClientName(lv) {
  const projet = (state.refs.projets || []).find((p) => p.id === lv.projet_id);
  if (projet) {
    const client = (state.refs.clients || []).find((c) => c.id === projet.client_id);
    if (client && client.raison_sociale) return clientDisplayName(client);
  }
  return lv.expediteur || "";
}

// Titre d'une ligne : le numéro KER-xxxxx, ou pour un brouillon sans numéro
// « Brouillon du JJ/MM » + client si connu.
function lvRowTitle(lv) {
  if (lv.numero) return lv.numero;
  const d = formatDateFr(lv.date_etablissement);
  const jjmm = d && d !== "—" ? d.slice(0, 5) : "";
  const client = lvClientName(lv);
  const base = jjmm ? `Brouillon du ${jjmm}` : "Brouillon";
  return client ? `${base} — ${client}` : base;
}

// Construit une ligne de lettre de voiture : zone cliquable (ouvre la lettre) +
// bouton icône PDF (export). Partagé par « Mes lettres de voiture » et la liste
// bureau pour ne pas dupliquer le balisage.
function buildLvRow(lv, { dateText } = {}) {
  const row = document.createElement("div");
  row.className = "lv-row";
  const open = document.createElement("button");
  open.type = "button";
  open.className = "lv-row-open";
  const badge = lvBadge(lv);
  open.innerHTML = `
    <span class="lv-row-main">
      <span class="lv-row-numero">${escapeHtml(lvRowTitle(lv))}</span>
      <span class="lv-row-date">${escapeHtml(dateText != null ? dateText : formatDateFr(lv.date_etablissement))}</span>
    </span>
    <span class="badge badge-${escapeHtml(badge.cls)}">${escapeHtml(badge.label)}</span>`;
  open.addEventListener("click", () => openLvInToday(lv));
  const pdf = document.createElement("button");
  pdf.type = "button";
  pdf.className = "icon-btn lv-row-pdf";
  pdf.title = "Exporter en PDF";
  pdf.setAttribute("aria-label", "Exporter en PDF");
  pdf.innerHTML = PDF_ICON_SVG;
  pdf.addEventListener("click", (e) => { e.stopPropagation(); exportLvPdf(lv); });
  row.append(open, pdf);
  // beta.33 : actions anti-blocage (Annuler / Renvoyer) pour une lettre en signature.
  const actions = buildSignatureActions(lv);
  if (actions) {
    const wrap = document.createElement("div");
    wrap.className = "lv-row-wrap";
    wrap.append(row, actions);
    return wrap;
  }
  return row;
}

async function sharePdf(blob, filename, generatedNote) {
  const file = new File([blob], filename, { type: "application/pdf" });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename, text: generatedNote || undefined });
      return;
    } catch (e) {
      if (e && e.name === "AbortError") return; // l'utilisateur a annulé le partage
      // sinon : on bascule sur le téléchargement ci-dessous
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  if (generatedNote) alert(`PDF ${generatedNote}.`);
}

// Récupère le PDF (worker ou cache hors-ligne) puis l'ouvre dans la visionneuse
// INTÉGRÉE (beta.21) — jamais de nouvel onglet/téléchargement bridé par iOS.
async function exportLvPdf(lv) {
  if (!lv || lv.id == null) {
    alert("Enregistrez d'abord la lettre de voiture (aucun numéro).");
    return;
  }
  const filename = `lettre-de-voiture-${lv.numero || lv.id}.pdf`;
  let blob = null;
  let note = null;
  if (navigator.onLine) {
    try {
      blob = await workerLvPdf(lv.id);
      if (shouldCachePdf(lv, connectedChauffeurId())) {
        await pdfCache.put(lv.id, blob, Date.now()).catch(() => {});
      }
    } catch (err) {
      reportIfVersionMismatch(err); // on tentera le cache local
    }
  }
  if (!blob) {
    const cached = await pdfCache.get(lv.id).catch(() => null);
    if (cached && cached.blob) {
      blob = cached.blob;
      note = formatGeneratedAt(cached.generatedAt);
    }
  }
  if (!blob) {
    alert("PDF indisponible hors ligne (aucune version en cache pour cette lettre).");
    return;
  }
  openPdfViewer(blob, filename, note);
}

/* ---- Visionneuse PDF intégrée (beta.21) ------------------------------------ */
let pdfViewerCurrent = null; // { blob, filename, note }

function openPdfViewer(blob, filename, note) {
  pdfViewerCurrent = { blob, filename, note };
  const overlay = document.getElementById("pdf-viewer");
  const pages = document.getElementById("pdf-viewer-pages");
  const title = document.getElementById("pdf-viewer-title");
  if (!overlay || !pages) { sharePdf(blob, filename, note); return; } // repli sûr
  if (title) title.textContent = filename.replace(/\.pdf$/i, "");
  overlay.hidden = false;
  document.body.classList.add("pdf-viewer-open");
  pages.innerHTML = '<p class="pdf-viewer-loading">Chargement du PDF…</p>';
  // Import DYNAMIQUE : pdf.js (~400 Ko) n'est chargé qu'à la 1re ouverture.
  import("./pdf-viewer.js?v=382")
    .then((m) => m.renderPdfInto(blob, pages))
    .catch(() => { pages.innerHTML = '<p class="pdf-viewer-error">Aperçu indisponible. Utilisez « Télécharger ».</p>'; });
}

function closePdfViewer() {
  const overlay = document.getElementById("pdf-viewer");
  const pages = document.getElementById("pdf-viewer-pages");
  if (overlay) overlay.hidden = true;
  if (pages) pages.innerHTML = "";
  document.body.classList.remove("pdf-viewer-open");
  pdfViewerCurrent = null;
}

async function downloadFromPdfViewer() {
  if (!pdfViewerCurrent) return;
  const { blob, filename, note } = pdfViewerCurrent;
  await sharePdf(blob, filename, note);
}

// Régénération debounce du PDF hors-ligne après chaque modification de la lettre
// du jour (chauffeur connecté, lettre non signée).
let pdfRefreshTimer = null;
function schedulePdfCacheRefresh(lv) {
  if (!lv || lv.id == null || lv.statut === "signee" || !hasRole("chauffeur")) return;
  if (!navigator.onLine) return;
  if (pdfRefreshTimer) clearTimeout(pdfRefreshTimer);
  pdfRefreshTimer = setTimeout(async () => {
    pdfRefreshTimer = null;
    try {
      const blob = await workerLvPdf(lv.id);
      await pdfCache.put(lv.id, blob, Date.now());
    } catch (e) { /* best-effort : silencieux */ }
  }, 2500);
}

// beta.36 : dernier profil connu (démarrage hors ligne). Purgé à la déconnexion.
const PROFIL_CACHE_KEY = "bon_profil_cache";
function rememberProfil(p) {
  try {
    if (!p) { localStorage.removeItem(PROFIL_CACHE_KEY); return; }
    const { id, email, nom, role, roles, actif } = p;
    localStorage.setItem(PROFIL_CACHE_KEY, JSON.stringify({ id, email, nom, role, roles, actif }));
  } catch (e) { /* stockage indisponible */ }
}
function cachedProfil(email) {
  try {
    const p = JSON.parse(localStorage.getItem(PROFIL_CACHE_KEY) || "null");
    if (p && email && String(p.email).toLowerCase() === String(email).toLowerCase()) return p;
  } catch (e) { /* ignore */ }
  return null;
}

// Déconnexion : on purge le cache PDF local (documents non signés du chauffeur)
// AVANT de clôturer la session, puis on déconnecte.
async function logout() {
  // beta.32 : ferme proprement une signature en cours, vide l'état utilisateur et
  // le cache des PDF locaux (PAS le cache des assets du Service Worker), puis revient
  // à l'écran de connexion. Les passkeys Face ID sont conservées (scope local).
  try { closeSignaturePad(); } catch (e) { /* aucune signature ouverte */ }
  if (pdfRefreshTimer) { clearTimeout(pdfRefreshTimer); pdfRefreshTimer = null; }
  await pdfCache.purge().catch(() => {});
  // beta.36 : documents personnels (cache hors ligne + file d'envoi) purgés.
  await myDocs.purgeLocal().catch(() => {});
  try { await signOut(); } catch (e) { /* best-effort : on continue le nettoyage */ }
  try { localStorage.removeItem(VIEW_MODE_KEY); } catch (e) { /* ignore */ }
  try { localStorage.removeItem(PROFIL_CACHE_KEY); } catch (e) { /* ignore */ }
  // Rechargement : slate propre (session, état, données en cache vidées) tout en
  // gardant le cache d'assets du SW. L'absence de session affiche l'écran de connexion.
  location.reload();
}

function openLogoutConfirm() {
  const sheet = document.getElementById("logout-confirm-sheet");
  if (sheet) sheet.hidden = false;
}
function closeLogoutConfirm() {
  const sheet = document.getElementById("logout-confirm-sheet");
  if (sheet) sheet.hidden = true;
}

/* ======================================= Accueil chauffeur (non signées) (f) == */
// Sélection courante : map id -> lv (pour le groupage et la signature).
const signSelection = new Map();

function isSignable(lv) {
  // beta.33 : jamais re-sélectionner une lettre signée, ni en cours d'enregistrement
  // (sur place), ni en attente du client (mail actif). Une signature ÉCHOUÉE est
  // re-signable (on la reprend). Brouillon / en cours / à signer (sans job) : OK.
  if (lv.statut === "signee") return false;
  if (lv.signature_job_state === "recording") return false;
  if (lv.statut === "envoyee" && lv.signature_mode === "par_mail") return false;
  return true;
}

// État de signature « gérable » d'une lettre (barre d'actions) : null si rien.
function signatureManageState(lv) {
  if (!lv || lv.statut === "signee") return null;
  if (lv.signature_job_state === "recording") return "recording";
  if (lv.statut === "envoyee" && lv.signature_mode === "par_mail") return "mail";
  return null;
}

// Barre d'actions inline pour une lettre en signature (anti-blocage beta.33).
function buildSignatureActions(lv) {
  const state = signatureManageState(lv);
  if (!state) return null;
  const bar = document.createElement("div");
  bar.className = "lv-sign-actions";
  const addBtn = (label, danger, fn) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "lv-sign-action" + (danger ? " is-danger" : "");
    b.textContent = label;
    b.addEventListener("click", async (e) => {
      e.stopPropagation();
      b.disabled = true;
      try {
        await fn();
        await loadMesLv();
      } catch (err) {
        const msg = (err && err.message) || "";
        if (msg) alert(msg);  // msg vide = annulation de la confirmation : silencieux
        b.disabled = false;
      }
    });
    bar.appendChild(b);
  };
  if (state === "mail") addBtn("Renvoyer le lien", false, () => workerSignatureResend([lv.id]));
  const cancelLabel = state === "recording" ? "Annuler et recommencer" : "Annuler la signature";
  addBtn(cancelLabel, true, async () => {
    if (!confirm(cancelLabel + " ?")) throw new Error("");
    await workerSignatureCancel([lv.id]);
  });
  return bar;
}

function refreshSelectionBar() {
  const countEl = document.getElementById("signer-count");
  const n = signSelection.size;
  if (countEl) countEl.textContent = String(n);
  // La barre de sélection REMPLACE la barre d'onglets dès qu'une lettre est
  // cochée (body.has-selection pilote l'affichage en CSS).
  const active = n > 0 && state.route === "mes-lv";
  document.body.classList.toggle("has-selection", active);
  // Icône PDF : utile seulement quand une SEULE lettre est cochée.
  const pdfBtn = document.getElementById("btn-selection-pdf");
  if (pdfBtn) pdfBtn.hidden = n !== 1;
}

function clearSignSelection() {
  signSelection.clear();
  refreshSelectionBar();
}

async function loadMesLv() {
  const listEl = document.getElementById("mes-lv-list");
  const showSignees = !!(document.getElementById("mes-lv-show-signees") || {}).checked;
  const showCorbeille = !!(document.getElementById("mes-lv-show-corbeille") || {}).checked;
  const selectAll = document.getElementById("mes-lv-select-all");
  if (selectAll) selectAll.checked = false;
  clearSignSelection();
  listEl.innerHTML = '<p class="muted">Chargement…</p>';
  if (showCorbeille) {
    await loadCorbeille(listEl);
    return;
  }
  try {
    // Vue chauffeur : chacun ne voit que SES lettres (owner_email), même les
    // comptes bureau basculés en vue chauffeur (beta.26). Vue bureau : inchangée.
    const data = filterLettresForView(await listLettresVoiture(), {
      mode: state.mode,
      email: state.profil ? state.profil.email : null,
    });
    // Non signées en haut (la plus récente d'abord, déjà trié par la requête) ;
    // les signées n'apparaissent que sous le filtre « Signées ».
    const rows = (data || []).filter((lv) => (showSignees ? lv.statut === "signee" : lv.statut !== "signee"));
    if (!rows.length) {
      listEl.innerHTML = `<p class="entity-empty">${showSignees ? "Aucune lettre signée." : "Aucune lettre de voiture à signer."}</p>`;
      return;
    }
    listEl.innerHTML = "";
    for (const lv of rows.slice(0, 60)) {
      listEl.appendChild(buildSignableRow(lv, showSignees));
    }
  } catch (err) {
    reportIfVersionMismatch(err);
    listEl.innerHTML = `<p class="muted">Impossible de charger (hors ligne ?) : ${escapeHtml(err.message || String(err))}</p>`;
  }
}

// Corbeille : brouillons mis au rebut (restaurables 30 jours).
async function loadCorbeille(listEl) {
  try {
    // Vue chauffeur : corbeille restreinte aux lettres de l'utilisateur (beta.26).
    const rows = filterLettresForView(await listCorbeille(), {
      mode: state.mode,
      email: state.profil ? state.profil.email : null,
    });
    if (!rows.length) {
      listEl.innerHTML = '<p class="entity-empty">Corbeille vide.</p>';
      return;
    }
    listEl.innerHTML = "";
    for (const lv of rows) {
      const row = document.createElement("div");
      row.className = "lv-row";
      const info = document.createElement("span");
      info.className = "lv-row-open corbeille-row-info";
      info.innerHTML = `<span class="lv-row-main"><span class="lv-row-numero">${escapeHtml(lvRowTitle(lv))}</span>
        <span class="lv-row-date">${escapeHtml(formatDateFr(lv.date_etablissement))}</span></span>`;
      const restore = document.createElement("button");
      restore.type = "button";
      restore.className = "btn btn-secondary btn-sm";
      restore.textContent = "Restaurer";
      restore.addEventListener("click", async () => {
        try {
          await rpcLvRestaurer(lv.id);
          await loadMesLv();
        } catch (err) {
          alert("Restauration impossible : " + (err.message || err));
        }
      });
      row.append(info, restore);
      listEl.appendChild(row);
    }
  } catch (err) {
    reportIfVersionMismatch(err);
    listEl.innerHTML = `<p class="muted">Impossible de charger la corbeille : ${escapeHtml(err.message || String(err))}</p>`;
  }
}

// Icônes des actions de swipe (Lucide, jamais d'emoji — cf. check-no-emoji).
const SWIPE_ICON = {
  signer: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
  pdf: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M12 18v-6"/><path d="m9 15 3 3 3-3"/></svg>',
  corbeille: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/></svg>',
};

// Déclenche l'action choisie dans le panneau de swipe pour UNE lettre.
function onSwipeAction(key, lv) {
  if (key === "pdf") { exportLvPdf(lv); return; }
  if (key === "signer") {
    signSelection.clear();
    signSelection.set(lv.id, lv);
    refreshSelectionBar();
    syncSelectAllCheckbox();
    openSignerChoice();
    return;
  }
  if (key === "corbeille") { openDeleteSelectionSheet([lv]); return; }
}

// Ligne de l'accueil chauffeur : case à cocher (si signable) + ligne lettre,
// le tout enveloppé pour le geste de swipe (actions révélées à droite).
function buildSignableRow(lv, isSigned) {
  const row = buildLvRow(lv);
  const signable = !isSigned && isSignable(lv);
  if (signable) {
    const check = document.createElement("label");
    check.className = "lv-row-check";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.setAttribute("aria-label", `Sélectionner ${lv.numero || "la lettre"}`);
    input.checked = signSelection.has(lv.id);
    input.addEventListener("change", () => {
      if (input.checked) signSelection.set(lv.id, lv);
      else signSelection.delete(lv.id);
      row.classList.toggle("is-selected", input.checked);
      refreshSelectionBar();
      syncSelectAllCheckbox();
    });
    check.appendChild(input);
    row.insertBefore(check, row.firstChild);
  }
  return wrapRowForSwipe(row, lv, signable);
}

// Enveloppe une .lv-row dans un conteneur de swipe + panneau d'actions à droite.
function wrapRowForSwipe(row, lv, signable) {
  const actions = swipeActionsFor(lv, { signable });
  const clip = document.createElement("div");
  clip.className = "lv-swipe";
  row.classList.add("lv-swipe-content");
  const panel = document.createElement("div");
  panel.className = "lv-row-actions";
  for (const act of actions) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "lv-row-action lv-row-action-" + act.key + (act.danger ? " is-danger" : "");
    btn.setAttribute("aria-label", act.label);
    btn.innerHTML = (SWIPE_ICON[act.key] || "") + `<span>${escapeHtml(act.label)}</span>`;
    btn.addEventListener("click", (e) => { e.stopPropagation(); closeOpenSwipe(); onSwipeAction(act.key, lv); });
    panel.appendChild(btn);
  }
  clip.append(row, panel);
  clip.style.setProperty("--actions-w", actions.length * 84 + "px");
  const coarse = (window.matchMedia && window.matchMedia("(hover: none)").matches) || ("ontouchstart" in window);
  attachSwipe(clip, row, panel, {
    panelWidth: () => panel.offsetWidth || actions.length * 84,
    pointerCoarse: !!coarse,
  });
  return clip;
}

function syncSelectAllCheckbox() {
  const selectAll = document.getElementById("mes-lv-select-all");
  if (!selectAll) return;
  const boxes = [...document.querySelectorAll("#mes-lv-list .lv-row-check input")];
  selectAll.checked = boxes.length > 0 && boxes.every((b) => b.checked);
}

function onSelectAllChange(checked) {
  document.querySelectorAll("#mes-lv-list .lv-row-check input").forEach((b) => {
    if (b.checked !== checked) { b.checked = checked; b.dispatchEvent(new Event("change")); }
  });
}

// « Signer (N) » : regroupe la sélection PAR SIGNATAIRE (beta.23.2) et propose le
// mode (en présentiel = un seul signataire ; par mail = un lot par signataire).
// prepared : document de signature PRÉPARÉ en anticipation (présentiel) pour le
// signataire sélectionné. { contactId, lvIds, promise, result, documentId }.
const signerState = { mode: "sur_place", groups: [], sansContact: [], warmed: new Set() };

function contactsById() {
  const map = new Map();
  for (const c of state.refs.contacts || []) map.set(c.id, c);
  return map;
}

function openSignerChoice() {
  const lvs = [...signSelection.values()];
  if (!lvs.length) return;
  const { groups, sansContact } = groupBySignataire(lvs, contactsById());
  signerState.groups = groups;
  signerState.sansContact = sansContact;
  signerState.mode = "sur_place";
  signerState.warmed = new Set();
  renderSignerChoice();
  const sheet = document.getElementById("signer-choice-sheet");
  if (sheet) sheet.hidden = false;
}

function setSignerMode(mode) {
  signerState.mode = mode;
  renderSignerChoice();
}

// Sélection d'un signataire (présentiel) : PRÉCHAUFFE LOCALE du cache PDF en
// arrière-plan (beta.25 : AUCUN document Documenso, AUCUN mail). Au toucher sur
// « Signer », la création du document combiné est alors quasi instantanée.
function onSignerPick() {
  if (signerState.mode !== "sur_place") return;
  const contactId = checkedContactIds()[0];
  const group = signerState.groups.find((g) => g.contactId === contactId);
  if (!group || !group.hasEmail) return;
  const key = String(contactId);
  if (signerState.warmed.has(key)) return; // déjà préchauffé
  signerState.warmed.add(key);
  workerSignatureWarm(group.lvIds).catch(() => { signerState.warmed.delete(key); });
}

function renderSignerChoice() {
  const mode = signerState.mode;
  const singleMode = mode === "sur_place";
  document.getElementById("mode-sur-place").classList.toggle("is-active", singleMode);
  document.getElementById("mode-par-mail").classList.toggle("is-active", !singleMode);
  const msgEl = document.getElementById("signer-choice-msg");
  if (msgEl) {
    msgEl.textContent = singleMode
      ? "Choisissez UN signataire : signature sur ce téléphone."
      : "Choisissez un ou plusieurs signataires : un envoi par signataire.";
  }
  const list = document.getElementById("signer-group-list");
  list.innerHTML = "";
  const inputType = singleMode ? "radio" : "checkbox";
  for (const g of signerState.groups) {
    const row = document.createElement("label");
    row.className = "signer-row";
    const input = document.createElement("input");
    input.type = inputType;
    input.name = "signer-group";
    input.className = "signer-check";
    input.dataset.contactId = String(g.contactId);
    input.disabled = !g.hasEmail;
    input.addEventListener("change", onSignerPick);
    const info = document.createElement("span");
    info.className = "signer-info";
    const nb = plur(g.count, "lettre", "lettres");
    const mail = g.hasEmail
      ? `<span class="signer-mail">${escapeHtml(g.email)}</span>`
      : `<span class="signer-mail signer-warn">e-mail manquant</span>`;
    info.innerHTML = `<span class="signer-nom">${escapeHtml(g.nom)}</span> ${mail} <span class="signer-count">${nb}</span>`;
    row.appendChild(input);
    row.appendChild(info);
    list.appendChild(row);
  }
  if (signerState.sansContact.length) {
    const warn = document.createElement("p");
    warn.className = "signer-warn muted";
    warn.textContent = `${plur(signerState.sansContact.length, "lettre sans contact signataire", "lettres sans contact signataire")} : ne partira pas.`;
    list.appendChild(warn);
  }
  const btn = document.getElementById("btn-signer-confirm");
  if (btn) btn.textContent = singleMode ? "Signer sur ce téléphone" : "Envoyer par mail";
}

function closeSignerChoice() {
  const sheet = document.getElementById("signer-choice-sheet");
  if (sheet) sheet.hidden = true;
}

// Fermeture SANS signer (bouton fermer ou fond) : masque simplement. Plus aucun
// document Documenso n'a été créé en anticipation, donc rien à annuler.
function dismissSignerChoice() {
  closeSignerChoice();
}

function checkedContactIds() {
  return [...document.querySelectorAll("#signer-group-list .signer-check:checked")]
    .map((el) => Number(el.dataset.contactId));
}

async function confirmSigner() {
  const plan = signatureBatches(signerState.groups, signerState.mode, checkedContactIds());
  if (!plan.ok) {
    alert(plan.reason);
    return;
  }
  closeSignerChoice();
  if (signerState.mode === "sur_place") {
    const batch = plan.batches[0];
    // beta.33 : ORDRE INVERSÉ. On n'appelle RIEN côté Documenso ici : on ouvre notre
    // propre cadre de signature. Le document n'est créé qu'après que le client a
    // validé son dessin (envoyé au worker, qui fait tout le reste en tâche de fond).
    const group = (signerState.groups || []).find((g) => g.contactId === batch.contactId);
    const numeros = batch.lvIds.map((id) => {
      const lv = signSelection.get(id);
      return (lv && lv.numero) || "#" + id;
    });
    openSignaturePad({ ...batch, numeros, signerName: group ? group.nom : "" });
    return;
  }
  // Par mail : un envoi (un lot) par signataire.
  const done = [];
  for (const batch of plan.batches) {
    try {
      await workerSignatureParMail(batch.lvIds);
      for (const id of batch.lvIds) signSelection.delete(id);
      done.push(`${batch.email} (${plur(batch.lvIds.length, "lettre", "lettres")})`);
    } catch (err) {
      const msg = err.message || String(err);
      if (/\b409\b/.test(msg)) {
        alert(msg.replace(/^bon-worker 409 — ?/, "") || "Lettre déjà signée.");
        await loadMesLv();
      } else {
        alert(`Échec de l'envoi à ${batch.email} : ${msg}`);
      }
    }
  }
  refreshSelectionBar();
  await loadMesLv();
  if (done.length) {
    alert(`${plur(done.length, "lot envoyé", "lots envoyés")} : ${done.join(" · ")}.`);
  }
}

/* ===================== Signature SUR PLACE au doigt (beta.33) =================
 * Le client dessine sa signature DANS l'appli (canvas haute résolution), puis
 * « Valider » envoie le PNG au worker. RIEN n'est créé côté Documenso avant la
 * validation. Plus d'iframe embed Documenso. */

function showSignPreparing(on) {
  const el = document.getElementById("sign-preparing");
  if (el) el.hidden = !on;
}

// beta.33.2 : on STOCKE les points de chaque tracé (strokes). Rendu à l'écran = couleur
// du thème ; export = rejeu des mêmes points en NOIR, recadré + ratio 2:1.
const signPad = { batch: null, canvas: null, ctx: null, drawing: false, dirty: false,
  strokes: [], lastMid: null };

function _signPadInkColor() {
  return getComputedStyle(document.documentElement).getPropertyValue("--text").trim() || "#111";
}

function _signPadResize() {
  const canvas = signPad.canvas;
  if (!canvas) return;
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  canvas.width = Math.max(1, Math.round(rect.width * dpr));
  canvas.height = Math.max(1, Math.round(rect.height * dpr));
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.setLineDash([]);                 // jamais de pointillés
  ctx.lineWidth = 2.6; ctx.lineCap = "round"; ctx.lineJoin = "round";
  ctx.strokeStyle = _signPadInkColor(); // couleur du thème À L'ÉCRAN
  signPad.ctx = ctx;
  _signPadRedraw();                    // re-dessine les tracés déjà saisis (après resize)
}

function _signPadPoint(ev) {
  const r = signPad.canvas.getBoundingClientRect();
  return { x: ev.clientX - r.left, y: ev.clientY - r.top };
}

// Dessine un tracé (liste de points) avec lissage CONTINU (courbes quadratiques entre
// les milieux successifs) -> aucun trou, aucun pointillé.
function _drawSmoothStroke(ctx, pts, tx, ty) {
  if (!pts.length) return;
  const X = tx || ((x) => x), Y = ty || ((y) => y);
  if (pts.length === 1) {
    const r = ctx.lineWidth / 2;
    ctx.beginPath(); ctx.arc(X(pts[0].x), Y(pts[0].y), r, 0, Math.PI * 2);
    ctx.fillStyle = ctx.strokeStyle; ctx.fill();
    return;
  }
  ctx.beginPath();
  ctx.moveTo(X(pts[0].x), Y(pts[0].y));
  for (let i = 1; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    ctx.quadraticCurveTo(X(a.x), Y(a.y), X((a.x + b.x) / 2), Y((a.y + b.y) / 2));
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(X(last.x), Y(last.y));
  ctx.stroke();
}

function _signPadRedraw() {
  const ctx = signPad.ctx, c = signPad.canvas;
  if (!ctx || !c) return;
  ctx.clearRect(0, 0, c.width, c.height);
  for (const s of signPad.strokes) _drawSmoothStroke(ctx, s);
}

function _signPadStart(ev) {
  ev.preventDefault();
  signPad.canvas.setPointerCapture && signPad.canvas.setPointerCapture(ev.pointerId);
  signPad.drawing = true;
  signPad.strokes.push([_signPadPoint(ev)]);
  if (!signPad.dirty) {
    signPad.dirty = true;
    const ph = document.getElementById("sign-pad-placeholder");
    if (ph) ph.hidden = true;
  }
}

function _signPadMove(ev) {
  if (!signPad.drawing) return;
  ev.preventDefault();
  const p = _signPadPoint(ev);
  const stroke = signPad.strokes[signPad.strokes.length - 1];
  stroke.push(p);
  // Rendu incrémental continu : du milieu précédent au nouveau milieu (contrôle = avant-dernier point).
  const ctx = signPad.ctx, n = stroke.length;
  const a = stroke[n - 2], b = stroke[n - 1];
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const from = signPad.lastMid || a;
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.quadraticCurveTo(a.x, a.y, mid.x, mid.y);
  ctx.stroke();
  signPad.lastMid = mid;
}

function _signPadEnd() {
  if (signPad.drawing) {
    // Relie proprement jusqu'au dernier point.
    const stroke = signPad.strokes[signPad.strokes.length - 1];
    if (stroke && stroke.length > 1 && signPad.lastMid) {
      const last = stroke[stroke.length - 1];
      const ctx = signPad.ctx;
      ctx.beginPath(); ctx.moveTo(signPad.lastMid.x, signPad.lastMid.y); ctx.lineTo(last.x, last.y); ctx.stroke();
    }
  }
  signPad.drawing = false;
  signPad.lastMid = null;
}

// Export : rejoue les tracés en NOIR dans un canevas hors écran, recadré sur le dessin
// (+ marge) puis remis au ratio 2:1 exact (centré), fond transparent. Indépendant du thème.
function _signPadExportPng() {
  const bbox = strokesBBox(signPad.strokes);
  if (!bbox) return null;
  const lay = exportLayout(bbox, { margin: 28, outW: 1200, ratio: 2 });
  const cnv = document.createElement("canvas");
  cnv.width = lay.outW; cnv.height = lay.outH;
  const ctx = cnv.getContext("2d");
  ctx.setLineDash([]);
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  ctx.strokeStyle = "#000"; ctx.fillStyle = "#000";
  ctx.lineWidth = Math.max(4, 2.6 * lay.scale); // épaisseur proportionnelle à l'échelle
  for (const s of signPad.strokes) _drawSmoothStroke(ctx, s, lay.tx, lay.ty);
  return cnv.toDataURL("image/png");
}

function clearSignaturePad() {
  signPad.strokes = [];
  signPad.lastMid = null;
  const c = signPad.canvas;
  if (c && signPad.ctx) signPad.ctx.clearRect(0, 0, c.width, c.height);
  signPad.dirty = false;
  const ph = document.getElementById("sign-pad-placeholder");
  if (ph) ph.hidden = false;
}

function openSignaturePad(batch) {
  signPad.batch = batch;
  const sheet = document.getElementById("signature-pad-sheet");
  const signer = document.getElementById("sign-pad-signer");
  if (signer) signer.textContent = batch.signerName ? "Signataire : " + batch.signerName : "";
  sheet.hidden = false;
  attachViewportSheet(sheet.querySelector(".sheet-panel") || sheet);
  signPad.canvas = document.getElementById("sign-pad-canvas");
  const c = signPad.canvas;
  c.addEventListener("pointerdown", _signPadStart);
  c.addEventListener("pointermove", _signPadMove);
  c.addEventListener("pointerup", _signPadEnd);
  c.addEventListener("pointercancel", _signPadEnd);
  requestAnimationFrame(() => { _signPadResize(); clearSignaturePad(); });
  renderSignatureRecap(batch.lvIds || []);
}

// beta.33.2 : récap vérifiable par le client, TOUT DÉPLIÉ (plus de cartes repliables),
// une lettre sous l'autre, « Voir le PDF » conservé.
async function renderSignatureRecap(lvIds) {
  const box = document.getElementById("sign-pad-recap-cards");
  if (!box) return;
  box.innerHTML = '<p class="muted">Chargement du récapitulatif…</p>';
  try {
    const recaps = await Promise.all(lvIds.map((id) => workerLvRecap(id).then((r) => ({ id, r })).catch(() => ({ id, r: null }))));
    box.innerHTML = "";
    recaps.forEach(({ id, r }) => box.appendChild(buildRecapCard(id, r)));
  } catch (e) {
    box.innerHTML = '<p class="muted">Récapitulatif indisponible.</p>';
  }
}

function buildRecapCard(lvId, ctx) {
  const card = document.createElement("div");
  card.className = "recap-card";
  const lv = (ctx && ctx.lv) || {};
  const tours = (ctx && ctx.tours) || [];
  const prestations = (ctx && ctx.prestations) || [];
  const num = lv.numero || "#" + lvId;
  const head = document.createElement("button");
  head.type = "button";
  head.className = "recap-card-head";
  head.innerHTML = `<span class="recap-card-title">${escapeHtml(num)}${lv.date ? " — " + escapeHtml(lv.date) : ""}</span>`;
  const body = document.createElement("div");
  body.className = "recap-card-body";
  const line = (label, val) => val ? `<div class="recap-line"><span class="recap-k">${escapeHtml(label)}</span><span class="recap-v">${escapeHtml(val)}</span></div>` : "";
  let html = "";
  html += line("Client", lv.expediteur);
  html += line("Destinataire", lv.destinataire);
  html += line(lv.projets_aff && lv.projets_aff.includes(",") ? "Projets" : "Projet", lv.projets_aff);
  html += line("Heures", lv.heures_aff);
  for (const p of prestations) {
    const q = [p.quantite_aff, p.unite_aff].filter(Boolean).join(" ");
    const extra = p.materiel ? " — " + p.materiel : "";
    html += line("Prestation", `${p.libelle || ""}${extra}${q ? " · " + q : ""}`);
  }
  tours.forEach((t, idx) => {
    const ch = [t.chargement_nom, t.chargement_adresse].filter(Boolean).join(" · ");
    const de = [t.dechargement_nom, t.dechargement_adresse].filter(Boolean).join(" · ");
    // beta.38 : libellé discret « Aller » / « Retour » (tour avec retour seulement).
    const sens = t.sens_aff ? `<div class="recap-tour-sens">${escapeHtml(t.sens_aff)}</div>` : "";
    html += `<div class="recap-tour${t.sens_aff === "Retour" ? " is-retour" : ""}">${sens}<div class="recap-tour-route">${escapeHtml(ch || "—")} <span class="recap-arrow">→</span> ${escapeHtml(de || "—")}</div>`;
    for (const li of (t.lignes || [])) {
      const q = [li.quantite_aff, li.unite_aff].filter(Boolean).join(" ");
      html += `<div class="recap-goods">${escapeHtml(li.nom || "")}${q ? " · " + escapeHtml(q) : ""}</div>`;
    }
    html += "</div>";
  });
  body.innerHTML = html || '<p class="muted">Aucun détail.</p>';
  const pdfBtn = document.createElement("button");
  pdfBtn.type = "button";
  pdfBtn.className = "recap-pdf-btn";
  pdfBtn.textContent = "Voir le PDF";
  pdfBtn.addEventListener("click", (e) => { e.stopPropagation(); exportLvPdf({ id: lvId, numero: num }); });
  body.appendChild(pdfBtn);
  card.append(head, body);
  // beta.33.2 : toujours déplié, sans possibilité de replier.
  card.classList.add("is-open", "not-collapsible");
  return card;
}

function closeSignaturePad() {
  const sheet = document.getElementById("signature-pad-sheet");
  if (!sheet || sheet.hidden) return;
  const c = signPad.canvas;
  if (c) {
    c.removeEventListener("pointerdown", _signPadStart);
    c.removeEventListener("pointermove", _signPadMove);
    c.removeEventListener("pointerup", _signPadEnd);
    c.removeEventListener("pointercancel", _signPadEnd);
  }
  detachViewportSheet(sheet.querySelector(".sheet-panel") || sheet);
  sheet.hidden = true;
  signPad.batch = null; signPad.canvas = null; signPad.ctx = null; signPad.drawing = false;
}

async function validateSignature() {
  const batch = signPad.batch;
  if (!batch) return;
  if (!signPad.dirty) { alert("Merci de signer dans le cadre avant de valider."); return; }
  const png = _signPadExportPng();  // beta.33.2 : NOIR, continu, recadré, ratio 2:1
  if (!png) { alert("Merci de signer dans le cadre avant de valider."); return; }
  if (typeof window !== "undefined" && window.__DEV_SIGN) window.__lastSignPng = png; // test e2e uniquement
  showSignPreparing(true);
  try {
    await workerSignatureSurPlace(batch.lvIds, png);
  } catch (err) {
    showSignPreparing(false);
    alert("Signature non enregistrée : " + (err && err.message ? err.message : String(err)));
    return;
  }
  showSignPreparing(false);
  for (const id of batch.lvIds) signSelection.delete(id);
  refreshSelectionBar();
  closeSignaturePad();
  showToast("Signature enregistrée.");
  loadMesLv();
}

/* ---- Actions de la sélection : corbeille groupée + PDF (beta.21) ------------ */
// Répartit la sélection selon la règle existante (lv_supprimer) : brouillon sans
// numéro -> corbeille ; numérotée non signée -> annulée ; signée -> ignorée.
function describeSelectionDeletion(lvs) {
  const corbeille = lvs.filter((lv) => !lv.numero && lv.statut !== "signee");
  const annulee = lvs.filter((lv) => lv.numero && lv.statut !== "signee" && lv.statut !== "annulee");
  const signee = lvs.filter((lv) => lv.statut === "signee");
  const parts = [];
  if (corbeille.length) parts.push(`${plur(corbeille.length, "brouillon", "brouillons")} → corbeille`);
  if (annulee.length) parts.push(`${plur(annulee.length, "lettre", "lettres")} → annulée${annulee.length > 1 ? "s" : ""}`);
  let text = parts.join(", ") || "Aucune lettre supprimable dans la sélection.";
  if (signee.length) text += ` (${plur(signee.length, "lettre signée non modifiée", "lettres signées non modifiées")})`;
  return { corbeille, annulee, signee, text, needsMotif: annulee.length > 0, actionable: corbeille.length + annulee.length > 0 };
}

// Lettres ciblées par la feuille de suppression groupée (sélection, ou une seule
// lettre via le swipe « Corbeille »).
let deletionLvs = [];

function openDeleteSelectionSheet(lvs) {
  deletionLvs = lvs || [...signSelection.values()];
  if (!deletionLvs.length) return;
  const plan = describeSelectionDeletion(deletionLvs);
  document.getElementById("delete-selection-summary").textContent = plan.text;
  const motifBlock = document.getElementById("delete-selection-motif");
  if (motifBlock) motifBlock.hidden = !plan.needsMotif;
  if (plan.needsMotif) document.getElementById("f-annul-lot-categorie").value = "doublon";
  const confirmBtn = document.getElementById("btn-delete-selection-confirm");
  if (confirmBtn) confirmBtn.disabled = !plan.actionable;
  document.getElementById("delete-selection-sheet").hidden = false;
}

function closeDeleteSelectionSheet() {
  const sheet = document.getElementById("delete-selection-sheet");
  if (sheet) sheet.hidden = true;
}

async function confirmDeleteSelection() {
  const lvs = deletionLvs;
  const plan = describeSelectionDeletion(lvs);
  if (!plan.actionable) { closeDeleteSelectionSheet(); return; }
  const ids = lvs.map((lv) => lv.id);
  const categorie = plan.needsMotif ? (document.getElementById("f-annul-lot-categorie").value || null) : null;
  try {
    const res = await rpcLvSupprimerLot(ids, categorie, null);
    closeDeleteSelectionSheet();
    clearSignSelection();
    await loadMesLv();
    const done = [];
    if (res && res.corbeille) done.push(`${plur(res.corbeille, "brouillon mis à la corbeille", "brouillons mis à la corbeille")}`);
    if (res && res.annulee) done.push(`${plur(res.annulee, "lettre annulée", "lettres annulées")}`);
    if (res && res.ignore_signee) done.push(`${plur(res.ignore_signee, "lettre signée non modifiée", "lettres signées non modifiées")}`);
    alert(done.length ? done.join(", ") + "." : "Rien à supprimer.");
  } catch (err) {
    alert("Suppression impossible : " + (err.message || err));
  }
}

// Icône PDF de la barre de sélection : active quand une SEULE lettre est cochée.
function exportSelectedPdf() {
  if (signSelection.size !== 1) return;
  const lv = [...signSelection.values()][0];
  exportLvPdf(lv);
}

// « Nouvelle lettre de voiture » : ouvre l'éditeur du jour (la lettre est créée
// à la première saisie, cf. ensureLv/autosave — modèle « une lettre par jour »).
async function createNewLvAndOpen() {
  state.lv = null;
  await navigate("today");
}

async function openLvInToday(lv) {
  state.lv = lv;
  fillHeaderForm(lv);
  renderLvNumero();            // -> refreshDeleteButton() + refreshSignButton()
  await loadLvProjets();
  renderLvProjetsHeader();
  await loadPrestationsFor(lv);
  await loadToursFor(lv);
  // skipLoader : la vue « today » vient d'être peuplée ci-dessus pour CETTE
  // lettre. On NE relance PAS loadToday (qui rechargerait la « lettre du jour »
  // et écraserait state.lv par un brouillon vide / une autre lettre, masquant le
  // bouton Signer — bug beta.33.6 « pas de bouton pour signer dans le bon »).
  await navigate("today", { skipLoader: true });
  scheduleLvCompleteness();
}

/* =============================================================== Réglages bureau == */
function wireReglageField(el, cle, transform) {
  autosaveField(el, {
    save: async (value) => {
      const v = transform ? transform(value) : value;
      await upsertReglage(cle, v == null ? null : String(v));
      state.reglages[cle] = v == null ? null : String(v);
    },
  });
}

function loadReglagesBureau() {
  const section = document.getElementById("reglages-bureau");
  section.hidden = !hasRole("bureau");
  if (!hasRole("bureau")) return;
  document.getElementById("r-signature-auto").checked = state.reglages.signature_envoi_auto === "true";
  document.getElementById("r-documenso-cc").value = state.reglages.documenso_cc_contact || "";
  document.getElementById("r-alerte-jours").value = state.reglages.alerte_jours || "";
}

function wireReglagesBureauFields() {
  // Case à cocher : pas de wireReglageField (qui lit .value, pas .checked) —
  // même traitement manuel que f-dest-identique ailleurs dans ce fichier.
  const autoEl = document.getElementById("r-signature-auto");
  autoEl.addEventListener("change", async () => {
    try {
      await upsertReglage("signature_envoi_auto", autoEl.checked ? "true" : "false");
      state.reglages.signature_envoi_auto = autoEl.checked ? "true" : "false";
    } catch (e) {
      alert("Échec : " + (e.message || e));
    }
  });
  wireReglageField(document.getElementById("r-documenso-cc"), "documenso_cc_contact");
  wireReglageField(document.getElementById("r-alerte-jours"), "alerte_jours", toIntOrNull);
}

/* =========================================================================== LV == */
async function loadLvScreen() {
  const listEl = document.getElementById("list-lv");
  listEl.innerHTML = '<p class="muted">Chargement…</p>';
  const render = async (query) => {
    let rows = [];
    try {
      rows = await listLettresVoiture({ query });
    } catch (e) {
      reportIfVersionMismatch(e);
    }
    if (!rows.length) {
      listEl.innerHTML = '<p class="entity-empty">Aucune lettre de voiture.</p>';
      return;
    }
    listEl.innerHTML = "";
    for (const lv of rows) {
      listEl.appendChild(buildLvRow(lv, { dateText: formatDateFr(lv.date_etablissement) }));
    }
  };
  wireFilterInput(document.getElementById("filter-lv"), render);
  await render("");
}

/* ===================================================================== Planning == */
async function loadPlanning() {
  const listEl = document.getElementById("list-planning");
  listEl.innerHTML = '<p class="muted">Chargement…</p>';
  state.planningSelection = new Set();
  refreshPlanningSelectionUi();
  let rows = [];
  try {
    rows = await listPlanningLv();
  } catch (e) {
    reportIfVersionMismatch(e);
  }
  if (!rows.length) {
    listEl.innerHTML = '<p class="entity-empty">Aucune lettre de voiture préparée.</p>';
    return;
  }
  listEl.innerHTML = "";
  for (const lv of rows) listEl.appendChild(wirePlanningCard(renderPlanningCard(lv), lv));
}

function refreshPlanningSelectionUi() {
  const n = state.planningSelection.size;
  document.getElementById("planning-selection-count").textContent = `${n} sélectionnée(s)`;
  document.getElementById("btn-envoi-groupe").disabled = n === 0;
}

function renderPlanningCard(lv) {
  const client = state.refs.projets.find((p) => p.id === lv.projet_id);
  const clientNom = client ? (state.refs.clients.find((c) => c.id === client.client_id) || {}).raison_sociale : "";
  return createAccordionCard({
    title: lv.numero || `Lettre de voiture préparée — ${formatDateFr(lv.date_etablissement)}`,
    subtitle: clientNom || "Client non défini",
    metaHtml: `<label class="field-checkbox planning-check">
      <input type="checkbox" class="planning-select" data-lv-id="${lv.id}"> Envoyer
    </label>`,
    bodyBuilder: (body) => {
      const grid = document.createElement("div");
      grid.className = "field-grid";

      const dateInput = makeTextInput("date", lv.date_etablissement);
      wireAutosaveField(dateInput, { table: "lettres_voiture", id: lv.id, field: "date_etablissement" });
      grid.appendChild(fieldBlock("Date", dateInput));

      const camionSel = makeSelectInput(state.refs.camions.map((c) => ({ value: c.id, label: c.immatriculation })), lv.camion_id, "Camion…");
      wireAutosaveField(camionSel, { table: "lettres_voiture", id: lv.id, field: "camion_id", transform: toIntOrNull });
      grid.appendChild(fieldBlock("Camion", camionSel));

      const chauffeurSel = makeSelectInput(state.refs.chauffeurs.map((c) => ({ value: c.id, label: c.nom })), lv.chauffeur_id, "Chauffeur…");
      wireAutosaveField(chauffeurSel, { table: "lettres_voiture", id: lv.id, field: "chauffeur_id", transform: toIntOrNull });
      grid.appendChild(fieldBlock("Chauffeur", chauffeurSel));

      const projetSel = makeSelectInput(state.refs.projets.map((p) => ({ value: p.id, label: p.nom || p.ref_contrat || `Projet #${p.id}` })), lv.projet_id, "Projet…");
      wireAutosaveField(projetSel, { table: "lettres_voiture", id: lv.id, field: "projet_id", transform: toIntOrNull });
      grid.appendChild(fieldBlock("Projet", projetSel));

      body.appendChild(grid);
    },
  });
}

function wirePlanningCard(card, lv) {
  const checkbox = card.querySelector(".planning-select");
  // La case et son libellé ne doivent pas replier/déplier l'accordéon parent.
  const label = card.querySelector(".planning-check");
  if (label) label.addEventListener("click", (e) => e.stopPropagation());
  checkbox.addEventListener("click", (e) => e.stopPropagation());
  checkbox.addEventListener("change", () => {
    if (checkbox.checked) state.planningSelection.add(String(lv.id));
    else state.planningSelection.delete(String(lv.id));
    refreshPlanningSelectionUi();
  });
  return card;
}

/* ===================================================================== Projets == */
async function loadProjetsScreen() {
  const listEl = document.getElementById("list-projets");
  listEl.innerHTML = '<p class="muted">Chargement…</p>';
  let rows = [];
  try {
    rows = await listProjets();
  } catch (e) {
    reportIfVersionMismatch(e);
  }
  const render = (query) => {
    let filtered = !query
      ? rows
      : rows.filter((p) => {
          const client = state.refs.clients.find((c) => c.id === p.client_id);
          return (
            (p.nom || "").toLowerCase().includes(query) ||
            (p.ref_contrat || "").toLowerCase().includes(query) ||
            (client && clientSearchText(client).toLowerCase().includes(query))
          );
        });
    if (incompleteChecked("filter-projets-incomplete")) {
      filtered = filtered.filter((p) => entityMissingFields("projets", p).length > 0);
    }
    listEl.innerHTML = "";
    if (!filtered.length) {
      listEl.innerHTML = '<p class="entity-empty">Aucun projet.</p>';
      return;
    }
    for (const p of filtered) listEl.appendChild(renderProjetCard(p));
  };
  wireFilterInput(document.getElementById("filter-projets"), render);
  wireIncompleteToggle("filter-projets-incomplete", "filter-projets", render);
  render("");

  document.getElementById("btn-new-projet").onclick = async () => {
    if (!state.refs.clients.length) {
      alert("Créez d'abord un client.");
      return;
    }
    try {
      const projet = await createProjet({ client_id: state.refs.clients[0].id, nom: "Nouveau projet", statut: "actif" });
      rows.unshift(projet);
      listEl.prepend(renderProjetCard(projet, true));
    } catch (e) {
      alert("Création impossible : " + (e.message || e));
    }
  };
}

function renderProjetCard(p, startOpen = false) {
  const client = state.refs.clients.find((c) => c.id === p.client_id);
  return createAccordionCard({
    title: p.nom || p.ref_contrat || `Projet #${p.id}`,
    subtitle: client ? clientDisplayName(client) : "—",
    metaHtml: incompletePill("projets", p) + `<span class="badge badge-${escapeHtml(p.statut || "actif")}">${escapeHtml(p.statut || "actif")}</span>`,
    startOpen,
    bodyBuilder: (body) => {
      const grid = document.createElement("div");
      grid.className = "field-grid";

      const nomInput = makeTextInput("text", p.nom);
      wireAutosaveField(nomInput, { table: "projets", id: p.id, field: "nom" });
      grid.appendChild(fieldBlock("Nom du projet", nomInput));

      // beta.30 : adresse du projet (facultative ; un projet « adresse seule » est permis).
      const adresseInput = makeTextInput("text", p.adresse);
      wireAutosaveField(adresseInput, { table: "projets", id: p.id, field: "adresse" });
      grid.appendChild(fieldBlock("Adresse", adresseInput));

      const clientSel = makeSelectInput(state.refs.clients.map((c) => ({ value: c.id, label: c.raison_sociale })), p.client_id, "Client…");
      wireAutosaveField(clientSel, { table: "projets", id: p.id, field: "client_id", transform: toIntOrNull });
      grid.appendChild(fieldBlock("Client", clientSel));

      const refContratInput = makeTextInput("text", p.ref_contrat);
      wireAutosaveField(refContratInput, { table: "projets", id: p.id, field: "ref_contrat" });
      grid.appendChild(fieldBlock("Référence contrat", refContratInput));

      const refOmInput = makeTextInput("text", p.ref_ordre_mission);
      wireAutosaveField(refOmInput, { table: "projets", id: p.id, field: "ref_ordre_mission" });
      grid.appendChild(fieldBlock("Référence ordre de mission", refOmInput));

      const ligneRegieInput = makeTextInput("text", p.ligne_regie);
      wireAutosaveField(ligneRegieInput, { table: "projets", id: p.id, field: "ligne_regie" });
      grid.appendChild(fieldBlock("Ligne de régie", ligneRegieInput));

      const tarifInput = makeTextInput("number", p.tarif);
      tarifInput.step = "0.01";
      wireAutosaveField(tarifInput, { table: "projets", id: p.id, field: "tarif", transform: toFloatOrNull });
      grid.appendChild(fieldBlock("Tarif", tarifInput));

      const contacts = state.refs.contacts.filter((c) => c.client_id === p.client_id);
      const contactSel = makeSelectInput(contacts.map((c) => ({ value: c.id, label: c.nom })), p.contact_id, "Contact…");
      wireAutosaveField(contactSel, { table: "projets", id: p.id, field: "contact_id", transform: toIntOrNull });
      grid.appendChild(fieldBlock("Contact par défaut", contactSel));

      const debutInput = makeTextInput("date", p.date_debut);
      wireAutosaveField(debutInput, { table: "projets", id: p.id, field: "date_debut" });
      grid.appendChild(fieldBlock("Date de début", debutInput));

      const finInput = makeTextInput("date", p.date_fin);
      wireAutosaveField(finInput, { table: "projets", id: p.id, field: "date_fin" });
      grid.appendChild(fieldBlock("Date de fin", finInput));

      const statutSel = makeSelectInput(
        [{ value: "actif", label: "Actif" }, { value: "termine", label: "Terminé" }, { value: "suspendu", label: "Suspendu" }],
        p.statut,
        "Statut…"
      );
      wireAutosaveField(statutSel, { table: "projets", id: p.id, field: "statut" });
      grid.appendChild(fieldBlock("Statut", statutSel));

      body.appendChild(grid);
    },
  });
}

/* ===================================================================== Clients == */
/* ===================================================================== *
 * beta.22 (C) : fusion de fiches (Bureau) + bandeau doublons + toast.    *
 * Sélection de 2+ fiches -> choix de la gardée -> fusion réversible.     *
 * ===================================================================== */
let toastTimer = null;
function showToast(message, actionLabel, actionFn) {
  const el = document.getElementById("toast");
  const msg = document.getElementById("toast-msg");
  const act = document.getElementById("toast-action");
  if (!el) return;
  msg.textContent = message;
  if (actionLabel && actionFn) {
    act.hidden = false;
    act.textContent = actionLabel;
    act.onclick = () => { hideToast(); actionFn(); };
  } else {
    act.hidden = true;
    act.onclick = null;
  }
  el.hidden = false;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, actionLabel ? 8000 : 4000);
}
function hideToast() {
  const el = document.getElementById("toast");
  if (el) el.hidden = true;
  if (toastTimer) { clearTimeout(toastTimer); toastTimer = null; }
}

const FUSION_SPECS = {
  clients: {
    titre: "Fusionner des clients", type: "client",
    listId: "list-clients", newBtnId: "btn-new-client",
    list: listClients, rpc: rpcFusionnerClients, doublons: listDoublonsClients,
    reload: loadClientsScreen,
    label: (r) => r.raison_sociale || `Client #${r.id}`,
    sub: (r) => r.adresse || (Array.isArray(r.aliases) ? r.aliases.join(", ") : (r.alias || "")),
  },
  sites: {
    titre: "Fusionner des sites", type: "site",
    listId: "list-sites", newBtnId: "btn-new-site",
    list: listSites, rpc: rpcFusionnerSites, doublons: listDoublonsSites,
    reload: loadSitesScreen,
    label: (r) => r.nom || `Site #${r.id}`,
    sub: (r) => r.adresse || "",
  },
};

let fusionState = null;

async function openFusionSheet(kind, preselectIds = []) {
  const spec = FUSION_SPECS[kind];
  if (!spec) return;
  const pre = preselectIds.map(String);
  fusionState = { spec, rows: [], checked: new Set(pre), garde: pre[0] || null };
  document.getElementById("fusion-title").textContent = spec.titre;
  const sheet = document.getElementById("fusion-sheet");
  const search = document.getElementById("fusion-search");
  search.value = "";
  let rows = [];
  try { rows = await spec.list(); } catch (err) { rows = []; }
  fusionState.rows = rows.filter((r) => !r.merged_into_id);
  renderFusionList("");
  search.oninput = () => renderFusionList(search.value.toLowerCase());
  document.getElementById("btn-fusion-close").onclick = closeFusionSheet;
  document.getElementById("btn-fusion-confirm").onclick = onFusionConfirm;
  sheet.onclick = (e) => { if (e.target === sheet) closeFusionSheet(); };
  sheet.hidden = false;
}
function closeFusionSheet() {
  const sheet = document.getElementById("fusion-sheet");
  if (sheet) sheet.hidden = true;
  fusionState = null;
}
function renderFusionList(query) {
  if (!fusionState) return;
  const { spec, rows, checked, garde } = fusionState;
  const listEl = document.getElementById("fusion-list");
  listEl.innerHTML = "";
  const filtered = !query ? rows : rows.filter((r) =>
    `${spec.label(r)} ${spec.sub(r)}`.toLowerCase().includes(query));
  for (const r of filtered) {
    const id = String(r.id);
    const item = document.createElement("label");
    item.className = "fusion-item";
    const check = document.createElement("input");
    check.type = "checkbox"; check.className = "fusion-check"; check.value = id;
    check.checked = checked.has(id);
    const main = document.createElement("span");
    main.className = "fusion-item-main";
    const b = document.createElement("b"); b.textContent = spec.label(r);
    const s = document.createElement("small"); s.textContent = spec.sub(r);
    main.append(b, s);
    const keepWrap = document.createElement("span");
    keepWrap.className = "fusion-keep";
    const radio = document.createElement("input");
    radio.type = "radio"; radio.name = "fusion-garde"; radio.value = id;
    radio.checked = garde === id; radio.disabled = !checked.has(id);
    radio.title = "Garder cette fiche";
    const kl = document.createElement("span"); kl.textContent = "Garder";
    keepWrap.append(kl, radio);
    check.addEventListener("change", () => {
      if (check.checked) { checked.add(id); if (!fusionState.garde) fusionState.garde = id; }
      else { checked.delete(id); if (fusionState.garde === id) fusionState.garde = [...checked][0] || null; }
      renderFusionList(query);
    });
    radio.addEventListener("change", () => { fusionState.garde = id; updateFusionConfirm(); });
    // le clic sur la ligne (hors radio) bascule la case
    item.addEventListener("click", (e) => {
      if (e.target === radio || e.target === check) return;
      check.checked = !check.checked;
      check.dispatchEvent(new Event("change"));
      e.preventDefault();
    });
    item.append(check, main, keepWrap);
    listEl.appendChild(item);
  }
  updateFusionConfirm();
}
function updateFusionConfirm() {
  if (!fusionState) return;
  const btn = document.getElementById("btn-fusion-confirm");
  const { checked, garde } = fusionState;
  const ok = checked.size >= 2 && garde && checked.has(garde);
  btn.disabled = !ok;
  btn.textContent = ok ? `Fusionner ${checked.size} fiches dans la gardée` : "Fusionner";
}
async function onFusionConfirm() {
  if (!fusionState) return;
  const { spec, checked, garde } = fusionState;
  if (checked.size < 2 || !garde) return;
  const others = [...checked].filter((id) => id !== garde).map((id) => Number(id));
  await performFusion(spec, Number(garde), others);
}
async function performFusion(spec, gardeId, otherIds) {
  try {
    await spec.rpc(gardeId, otherIds);
    let undoIds = [];
    try {
      const fusions = await listFusions({ type: spec.type, gardeId });
      undoIds = fusions.slice(0, otherIds.length).map((f) => f.id);
    } catch (err) { /* ignore */ }
    closeFusionSheet();
    await spec.reload();
    showToast(`Fusion effectuée (${otherIds.length + 1} fiches).`, "Annuler", async () => {
      for (const id of undoIds) { try { await rpcFusionAnnuler(id); } catch (err) { /* ignore */ } }
      await spec.reload();
      showToast("Fusion annulée.");
    });
  } catch (err) {
    alert("Fusion impossible : " + (err.message || err));
  }
}
function buildDoublonsBanner(kind, pairs) {
  const banner = document.createElement("div");
  banner.className = "doublons-banner";
  banner.id = `doublons-${kind}`;
  const h = document.createElement("h3");
  h.textContent = `Doublons possibles (${pairs.length})`;
  banner.appendChild(h);
  for (const p of pairs.slice(0, 8)) {
    const row = document.createElement("div");
    row.className = "doublons-pair";
    const txt = document.createElement("span");
    txt.textContent = `${p.nom_a} · ${p.nom_b}`;
    const btn = document.createElement("button");
    btn.type = "button"; btn.className = "btn btn-secondary btn-sm";
    btn.textContent = "Fusionner";
    btn.addEventListener("click", () => openFusionSheet(kind, [p.id_a, p.id_b]));
    row.append(txt, btn);
    banner.appendChild(row);
  }
  return banner;
}
async function initFusionUI(kind) {
  const spec = FUSION_SPECS[kind];
  const listEl = document.getElementById(spec.listId);
  const newBtn = document.getElementById(spec.newBtnId);
  if (newBtn && !document.getElementById(`btn-fusionner-${kind}`)) {
    const b = document.createElement("button");
    b.type = "button"; b.id = `btn-fusionner-${kind}`;
    b.className = "btn btn-secondary btn-fusionner-toolbar";
    b.textContent = "Fusionner";
    b.addEventListener("click", () => openFusionSheet(kind, []));
    newBtn.insertAdjacentElement("afterend", b);
  }
  const old = document.getElementById(`doublons-${kind}`);
  if (old) old.remove();
  let pairs = [];
  try { pairs = await spec.doublons(); } catch (err) { pairs = []; }
  if (pairs.length && listEl && listEl.parentNode) {
    listEl.parentNode.insertBefore(buildDoublonsBanner(kind, pairs), listEl);
  }
}

async function loadClientsScreen() {
  const listEl = document.getElementById("list-clients");
  listEl.innerHTML = '<p class="muted">Chargement…</p>';
  let rows = [];
  try {
    rows = await listClients();
  } catch (e) {
    reportIfVersionMismatch(e);
  }
  const render = (query) => {
    let filtered = !query ? rows : rows.filter((c) => clientSearchText(c).toLowerCase().includes(query));
    if (incompleteChecked("filter-clients-incomplete")) {
      filtered = filtered.filter((c) => entityMissingFields("clients", c).length > 0);
    }
    listEl.innerHTML = "";
    if (!filtered.length) {
      listEl.innerHTML = '<p class="entity-empty">Aucun client.</p>';
      return;
    }
    for (const c of filtered) listEl.appendChild(renderClientCard(c));
  };
  wireFilterInput(document.getElementById("filter-clients"), render);
  wireIncompleteToggle("filter-clients-incomplete", "filter-clients", render);
  render("");

  document.getElementById("btn-new-client").onclick = async () => {
    try {
      const client = await createClient({ raison_sociale: "Nouveau client", actif: true });
      state.refs.clients.push(client);
      rows.unshift(client);
      listEl.prepend(renderClientCard(client, true));
    } catch (e) {
      alert("Création impossible : " + (e.message || e));
    }
  };
  initFusionUI("clients");
}

function renderClientCard(c, startOpen = false) {
  return createAccordionCard({
    title: clientDisplayName(c),
    subtitle: c.siren || "",
    metaHtml: incompletePill("clients", c) + (c.actif ? "" : '<span class="status-pill status-expired">Inactif</span>'),
    startOpen,
    bodyBuilder: (body) => {
      const grid = document.createElement("div");
      grid.className = "field-grid";

      const nomInput = makeTextInput("text", c.raison_sociale);
      wireAutosaveField(nomInput, { table: "clients", id: c.id, field: "raison_sociale" });
      grid.appendChild(fieldBlock("Raison sociale", nomInput));

      const adresseInput = makeTextInput("text", c.adresse);
      wireAutosaveField(adresseInput, { table: "clients", id: c.id, field: "adresse" });
      grid.appendChild(fieldBlock("Adresse", adresseInput));

      const sirenInput = makeTextInput("text", c.siren);
      wireAutosaveField(sirenInput, { table: "clients", id: c.id, field: "siren" });
      grid.appendChild(fieldBlock("SIREN", sirenInput));

      const actifWrap = document.createElement("div");
      actifWrap.className = "field field-checkbox";
      const actifLabel = document.createElement("label");
      const actifInput = document.createElement("input");
      actifInput.type = "checkbox";
      actifInput.checked = c.actif !== false;
      actifLabel.appendChild(actifInput);
      actifLabel.append(" Client actif");
      actifWrap.appendChild(actifLabel);
      actifInput.addEventListener("change", async () => {
        try {
          await updateClient(c.id, { actif: actifInput.checked });
          c.actif = actifInput.checked;
        } catch (e) {
          alert("Échec : " + (e.message || e));
        }
      });
      grid.appendChild(actifWrap);

      body.appendChild(grid);

      // ---------------------------------------------------------------- Contacts
      const contactsTitle = document.createElement("div");
      contactsTitle.className = "sheet-section-title";
      contactsTitle.textContent = "Contacts signataires";
      body.appendChild(contactsTitle);
      const contactsHelp = document.createElement("p");
      contactsHelp.className = "field-help";
      contactsHelp.textContent = "Signe les lettres de voiture.";
      body.appendChild(contactsHelp);

      const contactsList = document.createElement("div");
      contactsList.className = "entity-list";
      body.appendChild(contactsList);

      const renderContacts = () => {
        contactsList.innerHTML = "";
        const contacts = state.refs.contacts.filter((ct) => ct.client_id === c.id);
        if (!contacts.length) {
          contactsList.innerHTML = '<p class="entity-empty">Aucun contact.</p>';
        }
        for (const contact of contacts) contactsList.appendChild(renderContactRow(contact, c, renderContacts));
      };
      renderContacts();

      const addContactBtn = document.createElement("button");
      addContactBtn.type = "button";
      addContactBtn.className = "btn btn-secondary btn-sm";
      addContactBtn.textContent = "+ Contact signataire";
      addContactBtn.style.marginTop = "8px";
      addContactBtn.addEventListener("click", async () => {
        try {
          const contact = await createContact({ client_id: c.id, nom: "Nouveau contact", email: "a-completer@kerlam.fr", signataire: false });
          state.refs.contacts.push(contact);
          renderContacts();
        } catch (e) {
          alert("Création impossible : " + (e.message || e));
        }
      });
      body.appendChild(addContactBtn);
    },
  });
}

function renderContactRow(contact, client, onDeleted) {
  const card = createAccordionCard({
    title: contact.nom,
    subtitle: contact.email,
    metaHtml: incompletePill("contacts", contact) + (contact.signataire ? '<span class="status-pill status-ok">Signataire</span>' : ""),
    bodyBuilder: (body) => {
      const grid = document.createElement("div");
      grid.className = "field-grid";

      const nomInput = makeTextInput("text", contact.nom);
      wireAutosaveField(nomInput, { table: "contacts", id: contact.id, field: "nom" });
      grid.appendChild(fieldBlock("Nom", nomInput));

      const telInput = makeTextInput("tel", contact.tel);
      wireAutosaveField(telInput, { table: "contacts", id: contact.id, field: "tel" });
      grid.appendChild(fieldBlock("Téléphone", telInput));

      const emailInput = makeTextInput("email", contact.email);
      emailInput.required = true;
      wireAutosaveField(emailInput, { table: "contacts", id: contact.id, field: "email" });
      grid.appendChild(fieldBlock("E-mail (obligatoire)", emailInput));

      const fonctionInput = makeTextInput("text", contact.fonction);
      wireAutosaveField(fonctionInput, { table: "contacts", id: contact.id, field: "fonction" });
      grid.appendChild(fieldBlock("Fonction", fonctionInput));

      const signWrap = document.createElement("div");
      signWrap.className = "field field-checkbox";
      const signLabel = document.createElement("label");
      const signInput = document.createElement("input");
      signInput.type = "checkbox";
      signInput.checked = !!contact.signataire;
      signLabel.appendChild(signInput);
      signLabel.append(" Habilité à signer");
      signWrap.appendChild(signLabel);
      signInput.addEventListener("change", async () => {
        try {
          await updateContact(contact.id, { signataire: signInput.checked });
          contact.signataire = signInput.checked;
        } catch (e) {
          alert("Échec : " + (e.message || e));
        }
      });
      grid.appendChild(signWrap);

      body.appendChild(grid);

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn btn-secondary btn-sm";
      delBtn.textContent = "Supprimer ce contact";
      delBtn.addEventListener("click", async () => {
        if (!confirm(`Supprimer le contact ${contact.nom} ?`)) return;
        try {
          await deleteContact(contact.id);
          state.refs.contacts = state.refs.contacts.filter((c) => c.id !== contact.id);
          onDeleted();
        } catch (e) {
          alert("Échec : " + (e.message || e));
        }
      });
      body.appendChild(delBtn);
    },
  });
  return card;
}

/* ======================================================================= Sites == */
async function loadSitesScreen() {
  const listEl = document.getElementById("list-sites");
  listEl.innerHTML = '<p class="muted">Chargement…</p>';
  let rows = [];
  try {
    rows = await listSites();
  } catch (e) {
    reportIfVersionMismatch(e);
  }
  const render = (query) => {
    let filtered = !query ? rows : rows.filter((s) => (s.nom + " " + (s.adresse || "")).toLowerCase().includes(query));
    if (incompleteChecked("filter-sites-incomplete")) {
      filtered = filtered.filter((s) => entityMissingFields("sites", s).length > 0);
    }
    listEl.innerHTML = "";
    if (!filtered.length) {
      listEl.innerHTML = '<p class="entity-empty">Aucun site.</p>';
      return;
    }
    for (const s of filtered) listEl.appendChild(renderSiteCard(s));
  };
  wireFilterInput(document.getElementById("filter-sites"), render);
  wireIncompleteToggle("filter-sites-incomplete", "filter-sites", render);
  render("");

  document.getElementById("btn-new-site").onclick = async () => {
    try {
      const site = await createSite({ nom: "Nouveau site", portee: "commun", statut: "actif" });
      state.refs.sites.push(site);
      rows.unshift(site);
      listEl.prepend(renderSiteCard(site, true));
    } catch (e) {
      alert("Création impossible : " + (e.message || e));
    }
  };
  initFusionUI("sites");
}

function renderSiteCard(s, startOpen = false) {
  return createAccordionCard({
    title: s.nom,
    subtitle: s.adresse || "",
    metaHtml: incompletePill("sites", s) + `<span class="badge badge-${s.portee === "chantier" ? "preparee" : "en_cours"}">${escapeHtml(s.portee)}</span>${s.statut === "termine" ? '<span class="status-pill status-expired">Terminé</span>' : ""}`,
    startOpen,
    bodyBuilder: (body) => {
      const grid = document.createElement("div");
      grid.className = "field-grid";

      const nomInput = makeTextInput("text", s.nom);
      wireAutosaveField(nomInput, { table: "sites", id: s.id, field: "nom" });
      grid.appendChild(fieldBlock("Nom", nomInput));

      const porteeSel = makeSelectInput([{ value: "commun", label: "Commun" }, { value: "chantier", label: "Chantier" }], s.portee);
      grid.appendChild(fieldBlock("Portée", porteeSel));

      const clientBlock = fieldBlock("Client (chantier uniquement)", makeSelectInput(state.refs.clients.map((c) => ({ value: c.id, label: c.raison_sociale })), s.client_id, "Client…"));
      const clientSel = clientBlock.querySelector("select");
      clientBlock.hidden = s.portee !== "chantier";
      grid.appendChild(clientBlock);

      porteeSel.addEventListener("change", async () => {
        clientBlock.hidden = porteeSel.value !== "chantier";
        try {
          const patch = { portee: porteeSel.value };
          if (porteeSel.value === "commun") patch.client_id = null;
          await updateSite(s.id, patch);
          Object.assign(s, patch);
        } catch (e) {
          alert("Échec : " + (e.message || e));
        }
      });
      wireAutosaveField(clientSel, { table: "sites", id: s.id, field: "client_id", transform: toIntOrNull });

      // ----------------------------------------------------------- Adresse + autocomplétion
      const addrWrap = document.createElement("div");
      addrWrap.className = "field autocomplete-wrap";
      const addrLabel = document.createElement("label");
      addrLabel.textContent = "Adresse";
      const addrInput = makeTextInput("text", s.adresse);
      const suggestList = document.createElement("ul");
      suggestList.className = "autocomplete-list";
      suggestList.hidden = true;
      addrWrap.append(addrLabel, addrInput, suggestList);
      grid.appendChild(addrWrap);

      const latInput = makeTextInput("number", s.lat);
      latInput.step = "0.00001";
      const lonInput = makeTextInput("number", s.lon);
      lonInput.step = "0.00001";
      grid.appendChild(fieldBlock("Latitude", latInput));
      grid.appendChild(fieldBlock("Longitude", lonInput));

      wireAutosaveField(addrInput, { table: "sites", id: s.id, field: "adresse" });
      wireAutosaveField(latInput, { table: "sites", id: s.id, field: "lat", transform: toFloatOrNull });
      wireAutosaveField(lonInput, { table: "sites", id: s.id, field: "lon", transform: toFloatOrNull });

      wireAddressAutocomplete(addrInput, suggestList, (picked) => {
        addrInput.value = picked.label;
        addrInput.dispatchEvent(new Event("input"));
        latInput.value = picked.lat;
        latInput.dispatchEvent(new Event("input"));
        lonInput.value = picked.lon;
        lonInput.dispatchEvent(new Event("input"));
      });

      const geolocRow = document.createElement("div");
      geolocRow.className = "geoloc-row";
      const geolocBtn = document.createElement("button");
      geolocBtn.type = "button";
      geolocBtn.className = "btn btn-secondary btn-sm";
      geolocBtn.textContent = "Ma position";
      geolocBtn.addEventListener("click", () => handleGeolocateSite(latInput, lonInput, addrInput));
      geolocRow.appendChild(geolocBtn);
      grid.appendChild(geolocRow);

      const statutSel = makeSelectInput([{ value: "actif", label: "Actif" }, { value: "termine", label: "Terminé" }], s.statut);
      wireAutosaveField(statutSel, { table: "sites", id: s.id, field: "statut" });
      grid.appendChild(fieldBlock("Statut", statutSel));

      body.appendChild(grid);
    },
  });
}

function wireAddressAutocomplete(inputEl, listEl, onPick) {
  let timer = null;
  inputEl.addEventListener("input", () => {
    clearTimeout(timer);
    const q = inputEl.value;
    timer = setTimeout(async () => {
      if (!q || q.trim().length < 3) {
        listEl.hidden = true;
        return;
      }
      let results = [];
      try {
        results = await searchAddress(q);
      } catch (e) {
        /* réseau indisponible : pas de suggestion, pas d'erreur bloquante */
      }
      if (!results.length) {
        listEl.hidden = true;
        return;
      }
      listEl.innerHTML = "";
      for (const r of results) {
        const li = document.createElement("li");
        li.className = "autocomplete-item";
        li.textContent = r.label;
        li.addEventListener("click", () => {
          onPick(r);
          listEl.hidden = true;
        });
        listEl.appendChild(li);
      }
      listEl.hidden = false;
    }, 300);
  });
  inputEl.addEventListener("blur", () => setTimeout(() => (listEl.hidden = true), 150));
}

function handleGeolocateSite(latInput, lonInput, addrInput) {
  if (!navigator.geolocation) {
    alert("Géolocalisation non disponible sur cet appareil.");
    return;
  }
  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      const { latitude, longitude } = pos.coords;
      latInput.value = latitude;
      latInput.dispatchEvent(new Event("input"));
      lonInput.value = longitude;
      lonInput.dispatchEvent(new Event("input"));
      try {
        const rev = await reverseAddress(latitude, longitude);
        if (rev) {
          addrInput.value = rev.label;
          addrInput.dispatchEvent(new Event("input"));
        }
      } catch (e) {
        /* l'utilisateur vérifie/complète l'adresse manuellement */
      }
    },
    () => alert("Impossible d'obtenir la position (autorisation refusée ?)."),
    { enableHighAccuracy: true, timeout: 10000 }
  );
}

/* ===================================================================== Camions == */
async function loadCamionsScreen() {
  const listEl = document.getElementById("list-camions");
  listEl.innerHTML = '<p class="muted">Chargement…</p>';
  let rows = [];
  try {
    rows = await listCamions();
  } catch (e) {
    reportIfVersionMismatch(e);
  }
  const render = (query) => {
    const filtered = !query ? rows : rows.filter((c) => c.immatriculation.toLowerCase().includes(query));
    listEl.innerHTML = "";
    if (!filtered.length) {
      listEl.innerHTML = '<p class="entity-empty">Aucun camion.</p>';
      return;
    }
    for (const c of filtered) listEl.appendChild(renderCamionCard(c));
  };
  wireFilterInput(document.getElementById("filter-camions"), render);
  render("");

  document.getElementById("btn-new-camion").onclick = async () => {
    const immat = prompt("Immatriculation du nouveau camion :");
    if (!immat) return;
    try {
      const camion = await createCamion({ immatriculation: immat.toUpperCase(), actif: true });
      state.refs.camions.push(camion);
      rows.unshift(camion);
      listEl.prepend(renderCamionCard(camion, true));
    } catch (e) {
      alert("Création impossible : " + (e.message || e));
    }
  };
}

function renderCamionCard(c, startOpen = false) {
  const alerteJours = getAlerteJours();
  return createAccordionCard({
    title: c.immatriculation,
    subtitle: c.type || "",
    metaHtml: (statusPillHtml(c.ct_echeance, alerteJours) || "") + (c.actif ? "" : '<span class="status-pill status-expired">Inactif</span>'),
    startOpen,
    bodyBuilder: (body) => {
      const grid = document.createElement("div");
      grid.className = "field-grid";

      const immatInput = makeTextInput("text", c.immatriculation);
      wireAutosaveField(immatInput, { table: "camions", id: c.id, field: "immatriculation", transform: (v) => (v ? v.toUpperCase() : null) });
      grid.appendChild(fieldBlock("Immatriculation", immatInput));

      const typeInput = makeTextInput("text", c.type);
      wireAutosaveField(typeInput, { table: "camions", id: c.id, field: "type" });
      grid.appendChild(fieldBlock("Type", typeInput));

      const ptacInput = makeTextInput("number", c.ptac_kg);
      wireAutosaveField(ptacInput, { table: "camions", id: c.id, field: "ptac_kg", transform: toIntOrNull });
      grid.appendChild(fieldBlock("PTAC (kg)", ptacInput));

      const videInput = makeTextInput("number", c.poids_vide_kg);
      wireAutosaveField(videInput, { table: "camions", id: c.id, field: "poids_vide_kg", transform: toIntOrNull });
      grid.appendChild(fieldBlock("Poids à vide (kg)", videInput));

      const volInput = makeTextInput("number", c.volume_benne_m3);
      volInput.step = "0.1";
      wireAutosaveField(volInput, { table: "camions", id: c.id, field: "volume_benne_m3", transform: toFloatOrNull });
      grid.appendChild(fieldBlock("Volume benne (m³)", volInput));

      const ctInput = makeTextInput("date", c.ct_echeance);
      wireAutosaveField(ctInput, { table: "camions", id: c.id, field: "ct_echeance" });
      grid.appendChild(fieldBlock("Échéance contrôle technique", ctInput));

      const chronoInput = makeTextInput("date", c.chrono_echeance);
      wireAutosaveField(chronoInput, { table: "camions", id: c.id, field: "chrono_echeance" });
      grid.appendChild(fieldBlock("Échéance chronotachygraphe", chronoInput));

      const actifWrap = document.createElement("div");
      actifWrap.className = "field field-checkbox";
      const actifLabel = document.createElement("label");
      const actifInput = document.createElement("input");
      actifInput.type = "checkbox";
      actifInput.checked = c.actif !== false;
      actifLabel.append(actifInput, " Camion en service");
      actifWrap.appendChild(actifLabel);
      actifInput.addEventListener("change", async () => {
        try {
          await updateCamion(c.id, { actif: actifInput.checked });
          c.actif = actifInput.checked;
        } catch (e) {
          alert("Échec : " + (e.message || e));
        }
      });
      grid.appendChild(actifWrap);

      body.appendChild(grid);
    },
  });
}

/* ================================================================== Chauffeurs == */
async function loadChauffeursScreen() {
  const listEl = document.getElementById("list-chauffeurs");
  listEl.innerHTML = '<p class="muted">Chargement…</p>';
  let rows = [];
  try {
    rows = await listChauffeurs();
  } catch (e) {
    reportIfVersionMismatch(e);
  }
  const render = (query) => {
    const filtered = !query ? rows : rows.filter((c) => c.nom.toLowerCase().includes(query) || (c.email || "").toLowerCase().includes(query));
    listEl.innerHTML = "";
    if (!filtered.length) {
      listEl.innerHTML = '<p class="entity-empty">Aucun chauffeur.</p>';
      return;
    }
    for (const c of filtered) listEl.appendChild(renderChauffeurCard(c));
  };
  wireFilterInput(document.getElementById("filter-chauffeurs"), render);
  render("");

  document.getElementById("btn-new-chauffeur").onclick = async () => {
    const nom = prompt("Nom du nouveau chauffeur :");
    if (!nom) return;
    try {
      const chauffeur = await createChauffeur({ nom, actif: true });
      state.refs.chauffeurs.push(chauffeur);
      rows.unshift(chauffeur);
      listEl.prepend(renderChauffeurCard(chauffeur, true));
    } catch (e) {
      alert("Création impossible : " + (e.message || e));
    }
  };
}

function renderChauffeurCard(c, startOpen = false) {
  const alerteJours = getAlerteJours();
  return createAccordionCard({
    title: c.nom,
    subtitle: c.email || "",
    metaHtml: (statusPillHtml(c.fco_echeance, alerteJours) || "") + (c.date_sortie ? '<span class="status-pill status-expired">Parti le ' + escapeHtml(formatDateFr(c.date_sortie)) + "</span>" : ""),
    startOpen,
    bodyBuilder: (body, card) => {
      const grid = document.createElement("div");
      grid.className = "field-grid";

      const nomInput = makeTextInput("text", c.nom);
      wireAutosaveField(nomInput, { table: "chauffeurs", id: c.id, field: "nom" });
      grid.appendChild(fieldBlock("Nom", nomInput));

      const telInput = makeTextInput("tel", c.tel);
      wireAutosaveField(telInput, { table: "chauffeurs", id: c.id, field: "tel" });
      grid.appendChild(fieldBlock("Téléphone", telInput));

      const emailInput = makeTextInput("email", c.email);
      wireAutosaveField(emailInput, { table: "chauffeurs", id: c.id, field: "email" });
      grid.appendChild(fieldBlock("E-mail (connexion Google)", emailInput));

      const camionSel = makeSelectInput(state.refs.camions.map((cam) => ({ value: cam.id, label: cam.immatriculation })), c.camion_id, "Camion attribué…");
      wireAutosaveField(camionSel, { table: "chauffeurs", id: c.id, field: "camion_id", transform: toIntOrNull });
      grid.appendChild(fieldBlock("Camion attribué", camionSel));

      const fcoInput = makeTextInput("date", c.fco_echeance);
      wireAutosaveField(fcoInput, { table: "chauffeurs", id: c.id, field: "fco_echeance" });
      grid.appendChild(fieldBlock("Échéance FCO / code 95", fcoInput));

      const carteInput = makeTextInput("date", c.carte_echeance);
      wireAutosaveField(carteInput, { table: "chauffeurs", id: c.id, field: "carte_echeance" });
      grid.appendChild(fieldBlock("Échéance carte conducteur", carteInput));

      const navSel = makeSelectInput(
        [{ value: "google_maps", label: "Google Maps" }, { value: "waze", label: "Waze" }, { value: "apple_plans", label: "Plans (Apple)" }],
        c.nav_app
      );
      wireAutosaveField(navSel, { table: "chauffeurs", id: c.id, field: "nav_app" });
      grid.appendChild(fieldBlock("Application de navigation", navSel));

      const themeSel = makeSelectInput([{ value: "auto", label: "Auto" }, { value: "clair", label: "Clair" }, { value: "sombre", label: "Sombre" }], c.theme);
      wireAutosaveField(themeSel, { table: "chauffeurs", id: c.id, field: "theme" });
      grid.appendChild(fieldBlock("Thème", themeSel));

      const actifWrap = document.createElement("div");
      actifWrap.className = "field field-checkbox";
      const actifLabel = document.createElement("label");
      const actifInput = document.createElement("input");
      actifInput.type = "checkbox";
      actifInput.checked = c.actif !== false;
      actifLabel.append(actifInput, " Chauffeur en service");
      actifWrap.appendChild(actifLabel);
      actifInput.addEventListener("change", async () => {
        try {
          await updateChauffeur(c.id, { actif: actifInput.checked });
          c.actif = actifInput.checked;
        } catch (e) {
          alert("Échec : " + (e.message || e));
        }
      });
      grid.appendChild(actifWrap);

      body.appendChild(grid);

      // beta.38.1 : documents du chauffeur (admin seul ; le bureau ne les voit pas).
      // Chargés à la 1re ouverture de la fiche (pas de requête par chauffeur listé).
      if (hasRole("admin")) {
        const docsSection = document.createElement("section");
        docsSection.className = "chauffeur-docs";
        docsSection.innerHTML = '<div class="sheet-section-title is-spaced">Documents</div>';
        const docsHost = document.createElement("div");
        docsSection.appendChild(docsHost);
        body.appendChild(docsSection);
        let mounted = false;
        const mount = () => {
          if (mounted || !card.classList.contains("is-open")) return;
          mounted = true;
          myDocs.mountChauffeurDocs(docsHost, { chauffeurId: c.id });
        };
        card.querySelector(".entity-card-head").addEventListener("click", () => setTimeout(mount, 0));
        setTimeout(mount, 0); // fiche ouverte d'office (création)
      }

      if (hasRole("bureau")) {
        const departBtn = document.createElement("button");
        departBtn.type = "button";
        departBtn.className = "btn btn-secondary";
        departBtn.textContent = "Départ du salarié";
        departBtn.addEventListener("click", async () => {
          if (!confirm(`Confirmer le départ de ${c.nom} ?`)) return;
          try {
            await workerChauffeurDepart(c.id);
            c.date_sortie = todayIso();
            alert("Départ enregistré.");
            await loadChauffeursScreen();
          } catch (e) {
            alert("Le service bon-worker n'a pas répondu (jeton IA requis côté serveur) : " + (e.message || e));
          }
        });
        body.appendChild(departBtn);
      }
    },
  });
}

/* =================================================================== Articles == */
async function loadArticlesScreen() {
  const listEl = document.getElementById("list-articles");
  listEl.innerHTML = '<p class="muted">Chargement…</p>';
  let rows = [];
  try {
    rows = await listArticlesAll();
  } catch (e) {
    reportIfVersionMismatch(e);
  }
  const render = (query) => {
    const filtered = !query ? rows : rows.filter((a) => a.nom.toLowerCase().includes(query));
    listEl.innerHTML = "";
    if (!filtered.length) {
      listEl.innerHTML = '<p class="entity-empty">Aucun article.</p>';
      return;
    }
    for (const a of filtered) listEl.appendChild(renderArticleCard(a, rows));
  };
  wireFilterInput(document.getElementById("filter-articles"), render);
  render("");

  document.getElementById("btn-new-article").onclick = async () => {
    const nom = prompt("Nom du nouvel article :");
    if (!nom) return;
    try {
      const article = await createArticle({ nom, unites: ["t"], actif: true });
      state.refs.articles.push(article);
      rows.unshift(article);
      listEl.prepend(renderArticleCard(article, rows, true));
    } catch (e) {
      alert("Création impossible : " + (e.message || e));
    }
  };
}

function renderArticleCard(a, allRows, startOpen = false) {
  return createAccordionCard({
    title: a.nom,
    subtitle: a.commentaire_interne ? a.commentaire_interne.slice(0, 60) : "",
    metaHtml: a.actif ? "" : '<span class="status-pill status-expired">Inactif</span>',
    startOpen,
    bodyBuilder: (body) => {
      const grid = document.createElement("div");
      grid.className = "field-grid";

      const nomInput = makeTextInput("text", a.nom);
      wireAutosaveField(nomInput, { table: "articles", id: a.id, field: "nom" });
      grid.appendChild(fieldBlock("Nom (imprimé sur la lettre de voiture)", nomInput));

      const comInput = document.createElement("textarea");
      comInput.value = a.commentaire_interne || "";
      comInput.rows = 2;
      wireAutosaveField(comInput, { table: "articles", id: a.id, field: "commentaire_interne" });
      grid.appendChild(fieldBlock("Commentaire interne (jamais imprimé)", comInput));

      const densiteInput = makeTextInput("number", a.densite_t_m3);
      densiteInput.step = "0.0001";
      wireAutosaveField(densiteInput, { table: "articles", id: a.id, field: "densite_t_m3", transform: toFloatOrNull });
      grid.appendChild(fieldBlock("Densité (t/m³)", densiteInput));

      const poidsUInput = makeTextInput("number", a.poids_unitaire_t);
      poidsUInput.step = "0.0001";
      wireAutosaveField(poidsUInput, { table: "articles", id: a.id, field: "poids_unitaire_t", transform: toFloatOrNull });
      grid.appendChild(fieldBlock("Poids unitaire (t/unité)", poidsUInput));

      body.appendChild(grid);

      const unitesTitle = document.createElement("div");
      unitesTitle.className = "sheet-section-title";
      unitesTitle.textContent = "Unités disponibles";
      body.appendChild(unitesTitle);
      const chipRow = document.createElement("div");
      chipRow.className = "chip-row";
      const currentUnites = new Set(a.unites || []);
      for (const [value, label] of [["t", "tonne"], ["m3", "m³"], ["unite", "unité"], ["benne", "benne"]]) {
        const chip = document.createElement("label");
        chip.className = "chip-check" + (currentUnites.has(value) ? " is-checked" : "");
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.checked = currentUnites.has(value);
        chip.append(cb, " " + label);
        cb.addEventListener("change", async () => {
          if (cb.checked) currentUnites.add(value);
          else currentUnites.delete(value);
          chip.classList.toggle("is-checked", cb.checked);
          try {
            await updateArticle(a.id, { unites: Array.from(currentUnites) });
            a.unites = Array.from(currentUnites);
          } catch (e) {
            alert("Échec : " + (e.message || e));
          }
        });
        chipRow.appendChild(chip);
      }
      body.appendChild(chipRow);

      const actifWrap = document.createElement("div");
      actifWrap.className = "field field-checkbox";
      actifWrap.style.marginTop = "12px";
      const actifLabel = document.createElement("label");
      const actifInput = document.createElement("input");
      actifInput.type = "checkbox";
      actifInput.checked = a.actif !== false;
      actifLabel.append(actifInput, " Article actif");
      actifWrap.appendChild(actifLabel);
      actifInput.addEventListener("change", async () => {
        try {
          await updateArticle(a.id, { actif: actifInput.checked });
          a.actif = actifInput.checked;
        } catch (e) {
          alert("Échec : " + (e.message || e));
        }
      });
      body.appendChild(actifWrap);

      const fusionBtn = document.createElement("button");
      fusionBtn.type = "button";
      fusionBtn.className = "btn btn-secondary";
      fusionBtn.style.marginTop = "10px";
      fusionBtn.textContent = "Fusionner avec…";
      fusionBtn.addEventListener("click", () => handleFusionArticle(a, allRows));
      body.appendChild(fusionBtn);
    },
  });
}

async function handleFusionArticle(article, allRows) {
  const others = allRows.filter((r) => r.id !== article.id);
  if (!others.length) {
    alert("Aucun autre article à fusionner.");
    return;
  }
  const choice = prompt(
    "Fusionner « " + article.nom + " » avec quel article ? Tapez le nom exact :\n" + others.map((o) => "- " + o.nom).join("\n")
  );
  if (!choice) return;
  const target = others.find((o) => o.nom.toLowerCase() === choice.trim().toLowerCase());
  if (!target) {
    alert("Article introuvable.");
    return;
  }
  try {
    await rpcFusionnerArticle(article.id, target.id);
    alert("Fusion effectuée.");
  } catch (e) {
    alert(
      "Fusion non disponible dans cette bêta : aucune fonction serveur dédiée n'existe encore " +
        "(cf. supabase/migrations). Demandez au bureau de fusionner manuellement en désactivant " +
        "« " + article.nom + " » et en reportant ses lignes sur « " + target.nom + " »."
    );
  }
}

/* =============================================================== Utilisateurs == */
async function loadUtilisateursScreen() {
  const listEl = document.getElementById("list-utilisateurs");
  listEl.innerHTML = '<p class="muted">Chargement…</p>';
  let rows = [];
  try {
    rows = await listUtilisateurs();
  } catch (e) {
    reportIfVersionMismatch(e);
  }
  const render = (query) => {
    const filtered = !query ? rows : rows.filter((u) => u.email.toLowerCase().includes(query) || (u.nom || "").toLowerCase().includes(query));
    listEl.innerHTML = "";
    if (!filtered.length) {
      listEl.innerHTML = '<p class="entity-empty">Aucun utilisateur.</p>';
      return;
    }
    for (const u of filtered) listEl.appendChild(renderUtilisateurCard(u));
  };
  wireFilterInput(document.getElementById("filter-utilisateurs"), render);
  render("");

  document.getElementById("btn-new-utilisateur").onclick = async () => {
    const email = prompt("E-mail du nouvel utilisateur :");
    if (!email) return;
    try {
      const u = await createUtilisateur({ email, role: "chauffeur", roles: ["chauffeur"], actif: true });
      rows.unshift(u);
      listEl.prepend(renderUtilisateurCard(u, true));
    } catch (e) {
      alert("Création impossible : " + (e.message || e));
    }
  };
}

function renderUtilisateurCard(u, startOpen = false) {
  return createAccordionCard({
    title: u.email,
    subtitle: u.nom || "",
    metaHtml: (u.roles || []).map((r) => `<span class="badge badge-en_cours">${escapeHtml(r)}</span>`).join(""),
    startOpen,
    bodyBuilder: (body) => {
      const grid = document.createElement("div");
      grid.className = "field-grid";

      const emailInput = makeTextInput("email", u.email);
      wireAutosaveField(emailInput, { table: "utilisateurs", id: u.id, field: "email" });
      grid.appendChild(fieldBlock("E-mail", emailInput));

      const nomInput = makeTextInput("text", u.nom);
      wireAutosaveField(nomInput, { table: "utilisateurs", id: u.id, field: "nom" });
      grid.appendChild(fieldBlock("Nom", nomInput));

      body.appendChild(grid);

      const rolesTitle = document.createElement("div");
      rolesTitle.className = "sheet-section-title";
      rolesTitle.textContent = "Rôles";
      body.appendChild(rolesTitle);
      const chipRow = document.createElement("div");
      chipRow.className = "chip-row";
      const currentRoles = new Set(u.roles || []);
      for (const [value, label] of [["chauffeur", "Chauffeur"], ["bureau", "Bureau"]]) {
        const chip = document.createElement("label");
        chip.className = "chip-check" + (currentRoles.has(value) ? " is-checked" : "");
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.checked = currentRoles.has(value);
        chip.append(cb, " " + label);
        cb.addEventListener("change", async () => {
          if (cb.checked) currentRoles.add(value);
          else currentRoles.delete(value);
          chip.classList.toggle("is-checked", cb.checked);
          const rolesArr = Array.from(currentRoles);
          try {
            await updateUtilisateur(u.id, { roles: rolesArr, role: rolesArr.includes("bureau") ? "bureau" : rolesArr.includes("chauffeur") ? "chauffeur" : "desactive" });
            u.roles = rolesArr;
          } catch (e) {
            alert("Échec : " + (e.message || e));
          }
        });
        chipRow.appendChild(chip);
      }
      body.appendChild(chipRow);

      const actifWrap = document.createElement("div");
      actifWrap.className = "field field-checkbox";
      actifWrap.style.marginTop = "12px";
      const actifLabel = document.createElement("label");
      const actifInput = document.createElement("input");
      actifInput.type = "checkbox";
      actifInput.checked = u.actif !== false;
      actifLabel.append(actifInput, " Compte actif");
      actifWrap.appendChild(actifLabel);
      actifInput.addEventListener("change", async () => {
        try {
          await updateUtilisateur(u.id, { actif: actifInput.checked });
          u.actif = actifInput.checked;
        } catch (e) {
          alert("Échec : " + (e.message || e));
        }
      });
      body.appendChild(actifWrap);
    },
  });
}

/* =============================================================== Choix de site == */
// beta.22 (D) : distance à vol d'oiseau (mètres).
function haversineM(lat1, lon1, lat2, lon2) {
  const R = 6371000, toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1), dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}
function formatDistance(m) {
  return m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`;
}

// beta.22.1 : modèle « société de sites -> adresses ». Helpers d'affichage.
function siteSocieteOf(site) {
  if (!site || site.societe_id == null) return null;
  return (state.refs.siteSocietes || []).find((x) => String(x.id) === String(site.societe_id)) || null;
}
function siteAdrLabel(site) {
  const soc = siteSocieteOf(site);
  return stripSocietePrefix(site.nom, soc ? soc.nom : null);
}
function siteGroupedLabel(site) {
  if (!site) return "";
  const soc = siteSocieteOf(site);
  return soc ? `${soc.nom} · ${siteAdrLabel(site)}` : (site.nom || "");
}


// ---------------------------------------- beta.28 : adresse de chantier / tour --
// Cache des adresses de chantier déjà utilisées (RPC adresses_chantier), par client.
let chantierUsagesCache = null;
function invalidateChantierCache() { chantierUsagesCache = null; }
async function loadChantierUsages() {
  if (chantierUsagesCache) return chantierUsagesCache;
  try { chantierUsagesCache = await rpcAdressesChantier(currentClientId()); }
  catch (e) { chantierUsagesCache = []; }
  return chantierUsagesCache;
}
function currentClientId() {
  const lv = state.lv || {};
  if (lv.client_id != null) return lv.client_id;
  if (state.prefillData && state.prefillData.client_id != null) return state.prefillData.client_id;
  return null;
}
function siteLabelById(id) {
  const s = findSiteById(id);
  return s ? siteGroupedLabel(s) : null;
}
function endpointSelectorFor(which) {
  return which === "chargement" ? ".f-site-chargement" : ".f-site-dechargement";
}
// Garde le <select> caché cohérent (résumé replié, compat) avec la valeur du tour.
function syncHiddenSelect(node, tour, which) {
  const sel = node.querySelector(endpointSelectorFor(which));
  if (!sel) return;
  const sid = which === "chargement" ? tour.site_chargement_id : tour.site_dechargement_id;
  if (sid != null) { ensureOption(sel, String(sid), (findSiteById(sid) || {}).nom || String(sid)); sel.value = String(sid); }
  else sel.value = "";
}
// Rafraîchit le bouton d'affichage + le lien de navigation d'une extrémité.
function refreshEndpoint(node, tour, which) {
  const sel = node.querySelector(endpointSelectorFor(which));
  const disp = sel && sel.parentNode.querySelector(".site-display");
  const navs = node.querySelectorAll(".nav-link");
  const nav = which === "chargement" ? navs[0] : navs[1];
  if (disp) {
    const lbl = endpointLabel(tour, which, siteLabelById, "Choisir…");
    disp.textContent = lbl;
    disp.classList.toggle("is-placeholder", lbl === "Choisir…");
  }
  if (nav) {
    const ll = endpointLatLon(tour, which, (id) => findSiteById(id));
    if (ll && ll.lat != null && ll.lon != null) { nav.href = buildNavUrl(ll.lat, ll.lon); nav.hidden = false; }
    else { nav.hidden = true; nav.removeAttribute("href"); }
  }
  refreshRetourSection(node, tour); // beta.38 : le retour suit l'aller
}
// Applique un patch (site OU adresse) à une extrémité de tour réel et persiste.
async function applyTourPatch(node, tour, which, patch) {
  try { await patchRemote("tours", tour.id, patch); }
  catch (err) { alert("Enregistrement impossible : " + (err.message || err)); return; }
  Object.assign(tour, patch);
  syncHiddenSelect(node, tour, which);
  refreshEndpoint(node, tour, which);
  invalidateChantierCache();
  closeSitePicker();
  // beta.34 : au choix/changement du lieu de CHARGEMENT, reprendre les lignes du
  // dernier tour partant de ce lieu (sans jamais écraser des lignes saisies).
  if (which === "chargement") {
    maybeReprendreChargement(node, tour, "aller").catch(() => {});
  } else if (tour.avec_retour) {
    // beta.38 : le retour charge au lieu de déchargement de l'aller (B).
    maybeReprendreChargement(node, tour, "retour").catch(() => {});
  }
}

// beta.34 : pré-remplit les lignes du tour avec celles du DERNIER tour partant du
// même lieu de chargement, uniquement si le tour n'a aucune ligne saisie à la main
// (lignes vides ou reprises automatiques non modifiées). Requête légère (RPC) ; en
// cas d'échec (hors ligne, lieu sans historique), on ne fait simplement rien.
// beta.38 : `sens` = 'aller' (lieu = chargement A) ou 'retour' (lieu = déchargement
// B, où le camion recharge pour revenir). Seules les lignes de ce sens sont
// concernées ; l'autre sens n'est jamais touché.
async function maybeReprendreChargement(node, tour, sens = "aller") {
  const entry = state.tours.find((e) => e && e.tour && e.tour.id === tour.id);
  if (!entry) return;
  if (sens === "retour" && !tour.avec_retour) return;
  const lignesListEl = lignesListFor(node, sens);
  const duSens = () => lignesDuSens(entry.lignes, sens);
  // beta.37 : la ligne vide d'office compte comme vide (remplacée) ; mais une ligne
  // brouillon déjà saisie, ou une ligne portant une photo, n'est jamais remplacée.
  const remplacable = () => peutReprendre(duSens())
    && !duSens().some((l) => l && linePhotos.countForLine(l.id) > 0)
    && !Array.from(lignesListEl ? lignesListEl.querySelectorAll('.ligne-row[data-draft-ligne="1"]') : [])
      .some((r) => !isLigneVide(ligneRowValues(r)));
  if (!remplacable()) return;
  const lieuCharge = lieuDeChargement(tour, sens);
  if (lieuCharge.siteId == null && !lieuCharge.adresse) return;
  const cle = cleChargement(tour, sens);

  let rows = [];
  try { rows = await rpcDernierChargementLignes(lieuCharge.siteId, lieuCharge.adresse, tour.id); }
  catch (e) { return; }
  const patchs = lignesReprises(rows);
  if (!patchs.length) return;
  // Re-vérifier après l'aller-retour réseau (l'utilisateur a pu saisir ou changer
  // de lieu entre-temps : la reprise du nouveau lieu est alors lancée à part).
  if (!remplacable() || cleChargement(tour, sens) !== cle) return;
  if (sens === "retour" && !tour.avec_retour) return;

  // Retire les lignes vides/reprises existantes de CE sens (jamais une ligne
  // saisie : garanti par peutReprendre ci-dessus).
  for (const l of duSens()) {
    try { await deleteLigne(l.id); } catch (e) { /* ignore */ }
  }
  entry.lignes = entry.lignes.filter((l) => sensOf(l) !== sens);
  if (lignesListEl) lignesListEl.querySelectorAll(".ligne-row").forEach((r) => r.remove());

  let n = 0;
  for (const p of patchs) {
    try {
      // Les lignes reprises gardent leur unité d'origine (beta.38 : pas de « benne » forcée).
      const ligne = await createLigne({
        tour_id: tour.id, article_id: p.article_id, quantite: p.quantite, unite: p.unite, sens,
      });
      ligne._reprise = true; // reprise auto : remplaçable tant que non modifiée
      entry.lignes.push(ligne);
      n += 1;
      if (lignesListEl) renderLigneRow(lignesListEl, entry, ligne);
    } catch (e) { /* une ligne en échec ne bloque pas les autres */ }
  }
  if (n) {
    const lieu = endpointLabel(tour, lieuCharge.which, siteLabelById, "");
    showReprisHint(node, lieu, sens);
    await refreshWeightGauge();
  } else {
    renderDraftLigneRow(node, () => entry, sens); // tout a échoué : ligne vide d'office
  }
}

// Indice discret « Repris du dernier chargement à <lieu> » sous les lignes du sens.
function showReprisHint(node, lieu, sens = "aller") {
  const anchor = lignesListFor(node, sens);
  if (!anchor) return;
  let hint = anchor.nextElementSibling && anchor.nextElementSibling.classList.contains("lignes-reprise-hint")
    ? anchor.nextElementSibling : null;
  if (!hint) {
    hint = document.createElement("p");
    hint.className = "lignes-reprise-hint muted";
    anchor.insertAdjacentElement("afterend", hint);
  }
  hint.textContent = lieu ? `Repris du dernier chargement à ${lieu}` : "Repris du dernier chargement";
  hint.hidden = false;
}
// Ouvre la feuille de choix pour une extrémité de tour (réel ou brouillon).
async function openTourPicker({ node, tour, which, materialize }) {
  const apply = async (patch) => {
    if (tour && tour.id) { await applyTourPatch(node, tour, which, patch); return; }
    if (materialize) await materialize(async (entry, realNode) => applyTourPatch(realNode, entry.tour, which, patch));
  };
  // beta.29.1 : sources de coordonnées (GPS « Ici », BAN, adresse déjà posée) pour
  // conserver le GPS d'une adresse éditée tant que c'est le même lieu.
  const coordSources = [];
  const curAddr = tour ? (which === "chargement" ? tour.chargement_adresse : tour.dechargement_adresse) : null;
  const curLat = tour ? (which === "chargement" ? tour.chargement_lat : tour.dechargement_lat) : null;
  const curLon = tour ? (which === "chargement" ? tour.chargement_lon : tour.dechargement_lon) : null;
  if (curAddr && curLat != null && curLon != null) coordSources.push({ adresse: curAddr, lat: curLat, lon: curLon });
  // beta.30 : projets de la lettre (avec adresse) en tête + projets du client dans
  // la complétion. Choisir un projet remplit l'adresse ET rattache le tour au projet.
  const cid = currentClientId();
  const lettreProjets = lvProjetsObjects().filter((p) => p.adresse);
  const lettreIds = new Set(lettreProjets.map((p) => String(p.id)));
  const clientProjets = (state.refs.projets || []).filter((p) => p.adresse && (cid == null || String(p.client_id) === String(cid)) && !lettreIds.has(String(p.id)));
  for (const p of [...lettreProjets, ...clientProjets]) coordSources.push({ adresse: p.adresse, lat: p.lat, lon: p.lon });
  state.sitePicker = { which, clientId: cid, apply, coordSources, lettreProjets, clientProjets };
  const sheet = document.getElementById("site-picker-sheet");
  sheet.hidden = false;
  attachViewportSheet(sheet.querySelector(".sheet-panel") || sheet); // plein écran clavier-aware (B2)
  const search = document.getElementById("site-picker-search");
  // Adresse de chantier déjà posée -> pré-remplie et MODIFIABLE (curseur en fin).
  search.value = curAddr || "";
  const nearBtn = document.getElementById("btn-site-picker-near");
  if (nearBtn) { nearBtn.setAttribute("aria-pressed", state.nearPos ? "true" : "false"); nearBtn.onclick = toggleNearMe; }
  const hereBtn = document.getElementById("btn-site-picker-here");
  if (hereBtn) hereBtn.onclick = pickHere;
  await loadChantierUsages();
  // Sources de coordonnées = adresses de chantier déjà utilisées (avec GPS).
  for (const u of chantierUsagesCache || []) {
    if (u.adresse && u.lat != null && u.lon != null) coordSources.push({ adresse: u.adresse, lat: u.lat, lon: u.lon });
  }
  renderSitePickerList(search.value);
  // Focus SANS forcer le clavier à la réouverture d'une adresse existante : on
  // place le curseur en fin pour permettre l'édition.
  try { search.focus(); const n = search.value.length; search.setSelectionRange(n, n); } catch (e) { /* ignore */ }
  updateSearchClearBtn();
}
// Choix d'un site permanent -> efface l'adresse de chantier de ce côté.
function pickSiteForTour(site) {
  const sp = state.sitePicker;
  if (sp && sp.apply && site) sp.apply(sitePatch(sp.which, site.id));
}
// beta.30 : choix d'un PROJET -> remplit l'adresse de l'extrémité + rattache le
// tour au projet (projet_id) + garantit que le projet est dans le récap de la lettre.
function pickProjet(projet) {
  const sp = state.sitePicker;
  if (!sp || !sp.apply || !projet || !projet.adresse) return;
  const patch = { ...addressPatch(sp.which, { adresse: projet.adresse, lat: projet.lat, lon: projet.lon }), projet_id: projet.id };
  sp.apply(patch);
  ensureLvProjetLinked(projet.id);
}
// Ligne « projet » dans la feuille (touche = choisir).
function projetItem(projet) {
  const row = document.createElement("button");
  row.type = "button";
  row.className = "sheet-item";
  const sub = projet.nom && projet.adresse ? `<span>${escapeHtml(projet.adresse)}</span>` : "";
  row.innerHTML = `${escapeHtml(projet.nom || projet.adresse)}${sub}`;
  row.addEventListener("click", () => pickProjet(projet));
  return row;
}
// Choix d'une adresse de chantier. Si les coordonnées ne sont pas fournies (texte
// saisi/édité), on tente de récupérer le GPS d'une source connue au même lieu.
function pickChantierAddress(addr) {
  const sp = state.sitePicker;
  if (!sp || !sp.apply || !addr || !addr.adresse) return;
  let { lat, lon } = addr;
  if (lat == null || lon == null) {
    const c = coordsForText(addr.adresse, sp.coordSources || []);
    if (c) { lat = c.lat; lon = c.lon; }
  }
  sp.apply(addressPatch(sp.which, { adresse: addr.adresse, lat, lon }));
}
// Bouton « Ici » : position GPS -> reverse géocodage BAN -> adresse de chantier.
function pickHere() {
  if (!navigator.geolocation) { showToast("Géolocalisation indisponible sur cet appareil."); return; }
  const btn = document.getElementById("btn-site-picker-here");
  if (btn) btn.disabled = true;
  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      try {
        const r = await reverseAddress(pos.coords.latitude, pos.coords.longitude);
        if (r && r.label) {
          // beta.29.1 : « Ici » MET l'adresse trouvée dans le champ (modifiable),
          // SANS valider. Les coordonnées sont mémorisées (source) pour être
          // conservées si l'utilisateur ne change pas de lieu.
          const sp = state.sitePicker;
          if (sp) (sp.coordSources = sp.coordSources || []).push({ adresse: r.label, lat: r.lat, lon: r.lon });
          const search = document.getElementById("site-picker-search");
          if (search) {
            search.value = r.label;
            renderSitePickerList(search.value);
            updateSearchClearBtn();
            try { search.focus(); const n = search.value.length; search.setSelectionRange(n, n); } catch (e) { /* ignore */ }
          }
        } else {
          showToast("Adresse introuvable à cette position.");
        }
      } catch (e) { showToast("Adresse introuvable à cette position."); }
      finally { if (btn) btn.disabled = false; }
    },
    () => { if (btn) btn.disabled = false; showToast("Position non autorisée."); },
    { enableHighAccuracy: true, timeout: 10000 },
  );
}
// Étoile « Garder comme site » : promeut une adresse de chantier en site permanent.
async function keepAsSite(adresse, lat, lon) {
  const clientId = currentClientId();
  try {
    await createSite(clientId != null
      ? { nom: adresse, adresse, lat, lon, portee: "chantier", client_id: clientId, statut: "actif" }
      : { nom: adresse, adresse, lat, lon, portee: "commun", statut: "actif" });
    await loadRefs();
    showToast("Adresse gardée comme site.");
    renderSitePickerList(document.getElementById("site-picker-search").value || "");
  } catch (err) {
    alert("Impossible de garder comme site : " + (err.message || err));
  }
}
// Inversion chargement <-> livraison (tour réel ou brouillon), avec autosave.
async function handleSwapTour(node, tour, materialize) {
  const doSwap = async (realNode, realTour) => {
    const patch = swapPatch(realTour);
    try { await patchRemote("tours", realTour.id, patch); }
    catch (e) { alert("Inversion impossible : " + (e.message || e)); return; }
    Object.assign(realTour, patch);
    for (const w of ["chargement", "dechargement"]) { syncHiddenSelect(realNode, realTour, w); refreshEndpoint(realNode, realTour, w); }
    invalidateChantierCache();
  };
  if (tour && tour.id) await doSwap(node, tour);
  else if (materialize) await materialize(async (entry, realNode) => doSwap(realNode, entry.tour));
}
// Câble les deux extrémités + le bouton d'inversion d'une carte de tour.
function wireTourEndpoints(node, { tour, materialize }) {
  for (const which of ["chargement", "dechargement"]) {
    const sel = node.querySelector(endpointSelectorFor(which));
    if (!sel) continue;
    sel.classList.add("is-picker-hidden");
    let disp = sel.parentNode.querySelector(".site-display");
    if (!disp) { disp = document.createElement("button"); disp.type = "button"; disp.className = "site-display"; sel.parentNode.insertBefore(disp, sel); }
    const open = () => openTourPicker({ node, tour, which, materialize });
    disp.onclick = open;
    const pickerBtn = node.querySelectorAll(".btn-site-picker")[which === "chargement" ? 0 : 1];
    if (pickerBtn) pickerBtn.onclick = open;
    if (tour) refreshEndpoint(node, tour, which);
    else { disp.textContent = "Choisir…"; disp.classList.add("is-placeholder"); }
  }
  const swapBtn = node.querySelector(".btn-swap-tour");
  if (swapBtn) swapBtn.onclick = () => handleSwapTour(node, tour, materialize);
}
// « Près de moi » : tri par distance via la géolocalisation, seulement avec
// permission. Sans permission, l'appli fonctionne normalement.
async function toggleNearMe() {
  const btn = document.getElementById("btn-site-picker-near");
  if (state.nearPos) { state.nearPos = null; btn.setAttribute("aria-pressed", "false"); renderSitePickerList(document.getElementById("site-picker-search").value.toLowerCase()); return; }
  if (!navigator.geolocation) { showToast("Géolocalisation indisponible sur cet appareil."); return; }
  btn.disabled = true;
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      state.nearPos = { lat: pos.coords.latitude, lon: pos.coords.longitude };
      btn.disabled = false; btn.setAttribute("aria-pressed", "true");
      renderSitePickerList(document.getElementById("site-picker-search").value.toLowerCase());
    },
    () => { btn.disabled = false; showToast("Position non autorisée. Tri par distance indisponible."); },
    { enableHighAccuracy: true, timeout: 10000 },
  );
}
function closeSitePicker() {
  const sheet = document.getElementById("site-picker-sheet");
  const search = document.getElementById("site-picker-search");
  if (search) { try { search.blur(); } catch (e) { /* ignore */ } }
  detachViewportSheet(sheet.querySelector(".sheet-panel") || sheet);
  sheet.hidden = true;
  state.sitePicker = null;
}

// Affiche la croix ⓧ d'effacement seulement s'il y a du texte dans la recherche.
function updateSearchClearBtn() {
  const btn = document.getElementById("btn-site-picker-clear");
  const search = document.getElementById("site-picker-search");
  if (btn && search) btn.hidden = !search.value;
}
// Tri d'adresses : « Près de moi » si géoloc, sinon alphabétique ; la dernière
// adresse utilisée remonte en tête.
function sortSiteAdresses(arr) {
  let out = arr.slice();
  if (state.nearPos) {
    out = out
      .map((s) => ({ ...s, _dist: (s.lat != null && s.lon != null) ? haversineM(state.nearPos.lat, state.nearPos.lon, s.lat, s.lon) : Infinity }))
      .sort((a, b) => a._dist - b._dist);
  } else {
    out.sort((a, b) => siteAdrLabel(a).localeCompare(siteAdrLabel(b), "fr"));
  }
  let idx = -1, ts = -Infinity;
  out.forEach((s, i) => {
    const t = s.derniere_utilisation ? Date.parse(s.derniere_utilisation) : -Infinity;
    if (t > ts) { ts = t; idx = i; }
  });
  if (idx > 0) { const [r] = out.splice(idx, 1); out.unshift(r); }
  return out;
}

const STAR_SVG = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14l-5-4.87 6.91-1.01L12 2z"/></svg>';

function siteSheetItem(site, { grouped }) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "sheet-item";
  const primary = grouped ? siteGroupedLabel(site) : siteAdrLabel(site);
  const dist = (site._dist != null && isFinite(site._dist)) ? ` · ${formatDistance(site._dist)}` : "";
  btn.innerHTML = `${escapeHtml(primary)}<span>${escapeHtml(site.adresse || "")}${escapeHtml(dist)}</span>`;
  btn.addEventListener("click", () => pickSiteForTour(site));
  return btn;
}

function sheetHeading(text) {
  const h = document.createElement("div");
  h.className = "sheet-heading";
  h.textContent = text;
  return h;
}

// Ligne d'adresse de chantier : touche = choisir ; étoile = garder comme site.
function chantierItem(adresse, lat, lon, { star = true, sub = "" } = {}) {
  const row = document.createElement("div");
  row.className = "sheet-item sheet-item-chantier";
  const main = document.createElement("button");
  main.type = "button";
  main.className = "sheet-item-main";
  main.innerHTML = `${escapeHtml(adresse)}${sub ? `<span>${escapeHtml(sub)}</span>` : ""}`;
  main.addEventListener("click", () => pickChantierAddress({ adresse, lat, lon }));
  row.appendChild(main);
  if (star) {
    const s = document.createElement("button");
    s.type = "button";
    s.className = "sheet-item-star";
    s.setAttribute("aria-label", "Garder comme site");
    s.innerHTML = STAR_SVG;
    s.addEventListener("click", (e) => { e.stopPropagation(); keepAsSite(adresse, lat, lon); });
    row.appendChild(s);
  }
  return row;
}

// Sites permanents groupés par société (comportement d'origine, inchangé).
function renderSitesGroupedInto(listEl) {
  const sp = state.sitePicker || {};
  const societes = (state.refs.siteSocietes || []).filter((s) => s.actif !== false);
  const sites = (state.refs.sites || []).filter((s) => s.statut !== "termine" && !s.merged_into_id);
  if (sp.socId != null) {
    const soc = societes.find((s) => String(s.id) === String(sp.socId));
    const back = document.createElement("button");
    back.type = "button";
    back.className = "sheet-item sheet-back";
    back.textContent = "‹ Sociétés";
    back.addEventListener("click", () => { sp.socId = null; renderSitePickerList(""); });
    listEl.appendChild(back);
    const adr = sortSiteAdresses(sites.filter((s) => String(s.societe_id) === String(sp.socId)));
    for (const s of adr) listEl.appendChild(siteSheetItem(s, { grouped: false }));
    return;
  }
  const bySoc = new Map();
  for (const s of sites) {
    const k = s.societe_id != null ? String(s.societe_id) : null;
    if (!bySoc.has(k)) bySoc.set(k, []);
    bySoc.get(k).push(s);
  }
  const socEntries = societes
    .filter((soc) => (bySoc.get(String(soc.id)) || []).length > 0)
    .map((soc) => ({ soc, items: bySoc.get(String(soc.id)) }))
    .sort((a, b) => a.soc.nom.localeCompare(b.soc.nom, "fr"));
  if (socEntries.length || (bySoc.get(null) || []).length) listEl.appendChild(sheetHeading("Sites"));
  for (const { soc, items } of socEntries) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "sheet-item";
    if (items.length === 1) {
      btn.innerHTML = `${escapeHtml(soc.nom)}<span>${escapeHtml(items[0].adresse || siteAdrLabel(items[0]))}</span>`;
      btn.addEventListener("click", () => pickSiteForTour(items[0]));
    } else {
      btn.classList.add("sheet-item-group");
      btn.innerHTML = `${escapeHtml(soc.nom)}<span>${items.length} adresses</span><span class="sheet-chevron" aria-hidden="true">›</span>`;
      btn.addEventListener("click", () => { sp.socId = soc.id; renderSitePickerList(""); });
    }
    listEl.appendChild(btn);
  }
  for (const s of sortSiteAdresses(bySoc.get(null) || [])) listEl.appendChild(siteSheetItem(s, { grouped: false }));
}

// Débounce des suggestions BAN (ne font jamais sauter la liste : ajoutées en fin).
let banTimer = null;
function requestBanSuggestions(query, cb) {
  if (banTimer) clearTimeout(banTimer);
  banTimer = setTimeout(async () => {
    try { const r = await searchAddress(query); cb(r || []); }
    catch (e) { /* réseau indispo : complétion locale suffit */ }
  }, 300);
}

async function renderSitePickerList(query) {
  const listEl = document.getElementById("site-picker-list");
  const titleEl = document.getElementById("site-picker-title");
  const sp = state.sitePicker || {};
  const needle = (query || "").trim();
  const sites = (state.refs.sites || []).filter((s) => s.statut !== "termine" && !s.merged_into_id);
  const usages = chantierUsagesCache || [];
  const projets = sp.clientProjets || [];
  listEl.innerHTML = "";
  titleEl.textContent = sp.which === "dechargement" ? "Lieu de déchargement" : "Lieu de chargement";

  // beta.30 : projets de la lettre (avec adresse) TOUJOURS en tête.
  const lettreProjets = (sp.lettreProjets || []).filter((p) =>
    !needle || cbNormalizeText(`${p.nom || ""} ${p.adresse || ""}`).includes(cbNormalizeText(needle)));
  if (lettreProjets.length) {
    listEl.appendChild(sheetHeading("Projets de la lettre"));
    for (const p of lettreProjets) listEl.appendChild(projetItem(p));
  }

  // --- Frappe : complétion locale instantanée, BAN ajoutée ensuite ---
  if (needle) {
    // Toujours pouvoir valider le texte saisi tel quel (adresse de chantier libre).
    // beta.38 : texte saisi TEL QUEL (casse comprise) ; la recherche, elle, est en
    // minuscules (wireFilterInput) -> l'adresse était enregistrée en minuscules.
    const saisie = ((document.getElementById("site-picker-search") || {}).value || "").trim() || needle;
    listEl.appendChild(chantierItem(saisie, null, null, { star: false, sub: "Utiliser cette adresse" }));
    const items = buildCompletion({ query: needle, usages, clientId: sp.clientId, sites, siteLabel: siteGroupedLabel, banResults: [], projets });
    renderCompletionItems(listEl, items);
    requestBanSuggestions(needle, (ban) => {
      const search = document.getElementById("site-picker-search");
      if (!search || (search.value || "").trim() !== needle) return; // requête périmée
      const withBan = buildCompletion({ query: needle, usages, clientId: sp.clientId, sites, siteLabel: siteGroupedLabel, banResults: ban, projets });
      const already = new Set(items.map((it) => it.kind === "site" ? "site:" + it.site.id : "adr:" + it.adresse.toLowerCase()));
      const newBan = withBan.filter((it) => it.kind === "ban" && !already.has("adr:" + it.adresse.toLowerCase()));
      if (newBan.length) {
        listEl.appendChild(sheetHeading("Adresses"));
        const spv = state.sitePicker;
        for (const it of newBan) {
          if (spv && it.lat != null && it.lon != null) (spv.coordSources = spv.coordSources || []).push({ adresse: it.adresse, lat: it.lat, lon: it.lon });
          listEl.appendChild(chantierItem(it.adresse, it.lat, it.lon, { star: true }));
        }
      }
    });
    return;
  }

  // --- Sans frappe : chantiers récents du client, puis sites, puis nouvelle adresse ---
  const recents = recentChantiers(usages, sp.clientId, Date.now(), { days: 30, max: 5 });
  if (recents.length) {
    listEl.appendChild(sheetHeading("Chantiers récents"));
    for (const u of recents) listEl.appendChild(chantierItem(u.adresse, u.lat, u.lon, { star: true }));
  }
  renderSitesGroupedInto(listEl);
  if (sp.socId == null) {
    listEl.appendChild(sheetHeading("Nouvelle adresse"));
    const hint = document.createElement("p");
    hint.className = "muted sheet-hint";
    hint.textContent = "Tapez une adresse ci-dessus, ou touchez « Ici » pour votre position.";
    listEl.appendChild(hint);
  }
  if (!listEl.children.length) listEl.innerHTML = '<p class="entity-empty">Tapez une adresse ou touchez « Ici ».</p>';
}

function renderCompletionItems(listEl, items) {
  const projetItems = items.filter((it) => it.kind === "projet");
  const chantiers = items.filter((it) => it.type === "chantier");
  const siteItems = items.filter((it) => it.kind === "site");
  if (projetItems.length) {
    listEl.appendChild(sheetHeading("Projets du client"));
    for (const it of projetItems) listEl.appendChild(projetItem(it.projet));
  }
  if (chantiers.length) {
    listEl.appendChild(sheetHeading("Chantiers"));
    for (const it of chantiers) listEl.appendChild(chantierItem(it.adresse, it.lat, it.lon, { star: true }));
  }
  if (siteItems.length) {
    listEl.appendChild(sheetHeading("Sites"));
    for (const it of siteItems) listEl.appendChild(siteSheetItem(it.site, { grouped: true }));
  }
}

/* ================================================================ Prestations == */
async function loadPrestationsScreen() {
  const listEl = document.getElementById("list-prestations");
  listEl.innerHTML = '<p class="muted">Chargement…</p>';
  let rows = [];
  try {
    rows = await listPrestationsAll();
  } catch (e) {
    reportIfVersionMismatch(e);
  }
  const render = (query) => {
    const filtered = !query ? rows : rows.filter((p) => (p.libelle || "").toLowerCase().includes(query));
    listEl.innerHTML = "";
    if (!filtered.length) {
      listEl.innerHTML = '<p class="entity-empty">Aucune prestation.</p>';
      return;
    }
    for (const p of filtered) listEl.appendChild(renderPrestationCard(p));
  };
  wireFilterInput(document.getElementById("filter-prestations"), render);
  render("");

  document.getElementById("btn-new-prestation").onclick = async () => {
    const libelle = prompt("Libellé de la nouvelle prestation :");
    if (!libelle) return;
    try {
      const prestation = await createPrestation({ libelle, unite_defaut: "jour", actif: true });
      state.refs.prestations.push(prestation);
      rows.unshift(prestation);
      listEl.prepend(renderPrestationCard(prestation, true));
    } catch (e) {
      alert("Création impossible : " + (e.message || e));
    }
  };
}

function renderPrestationCard(p, startOpen = false) {
  return createAccordionCard({
    title: p.libelle,
    subtitle: p.unite_defaut ? "Unité par défaut : " + p.unite_defaut : "",
    metaHtml: p.actif === false ? '<span class="status-pill status-expired">Inactive</span>' : "",
    startOpen,
    bodyBuilder: (body) => {
      const grid = document.createElement("div");
      grid.className = "field-grid";

      const libInput = makeTextInput("text", p.libelle);
      wireAutosaveField(libInput, { table: "prestations", id: p.id, field: "libelle" });
      grid.appendChild(fieldBlock("Libellé (imprimé sur la lettre de voiture)", libInput));

      const uniteSel = document.createElement("select");
      for (const [value, label] of [["jour", "jour"], ["heure", "heure"], ["unite", "unité"]]) {
        const opt = document.createElement("option");
        opt.value = value;
        opt.textContent = label;
        uniteSel.appendChild(opt);
      }
      uniteSel.value = p.unite_defaut || "jour";
      wireAutosaveField(uniteSel, { table: "prestations", id: p.id, field: "unite_defaut" });
      grid.appendChild(fieldBlock("Unité par défaut", uniteSel));

      const comInput = document.createElement("textarea");
      comInput.value = p.commentaire_interne || "";
      comInput.rows = 2;
      wireAutosaveField(comInput, { table: "prestations", id: p.id, field: "commentaire_interne" });
      grid.appendChild(fieldBlock("Commentaire interne (jamais imprimé)", comInput));

      body.appendChild(grid);

      const actifWrap = document.createElement("div");
      actifWrap.className = "field field-checkbox";
      actifWrap.style.marginTop = "12px";
      const actifLabel = document.createElement("label");
      const actifInput = document.createElement("input");
      actifInput.type = "checkbox";
      actifInput.checked = p.actif !== false;
      actifLabel.append(actifInput, " Prestation active");
      actifWrap.appendChild(actifLabel);
      actifInput.addEventListener("change", async () => {
        try {
          await updatePrestation(p.id, { actif: actifInput.checked });
          p.actif = actifInput.checked;
        } catch (e) {
          alert("Échec : " + (e.message || e));
        }
      });
      body.appendChild(actifWrap);
    },
  });
}

/* ========================================================================= Routage == */
const ROUTE_LOADERS = {
  today: loadToday,
  "mes-lv": loadMesLv,
  dashboard: loadDashboard,
  reglages: loadReglagesBureau,
  lv: loadLvScreen,
  planning: loadPlanning,
  projets: loadProjetsScreen,
  clients: loadClientsScreen,
  sites: loadSitesScreen,
  camions: loadCamionsScreen,
  chauffeurs: loadChauffeursScreen,
  articles: loadArticlesScreen,
  prestations: loadPrestationsScreen,
  utilisateurs: loadUtilisateursScreen,
  "mes-documents": () => myDocs.load(),
};

// Async et retourne la promesse du chargement de route : les appelants qui ont
// besoin d'attendre un rendu complet (ex. les deep-links `?demo=1&screen=...`)
// peuvent faire `await navigate(...)` plutôt que de rappeler le loader en double
// (ce qui créait une course et des doublons de carte de tour en mode démo).
function openNavDrawer() {
  const d = document.getElementById("nav-drawer");
  if (d) d.hidden = false;
}
function closeNavDrawer() {
  const d = document.getElementById("nav-drawer");
  if (d) d.hidden = true;
}

async function navigate(route, { skipLoader = false } = {}) {
  // beta.38.1 : les documents des chauffeurs sont dans la fiche Chauffeur (admin) ;
  // l'ancienne adresse (#/documents-chauffeurs) reste un raccourci vers cet écran.
  if (route === "documents-chauffeurs") route = hasRole("admin") && hasRole("bureau") ? "chauffeurs" : "mes-documents";
  if (!ROUTES.includes(route)) route = defaultRouteForMode();
  maybeSwitchModeForRoute(route); // cohérence mode <-> contenu (utilisateurs bureau)
  resetUndo(); // on quitte le formulaire courant : la pile d'annulation repart de zéro
  if (route !== "mes-lv") clearSignSelection(); // on quitte l'accueil : plus de sélection
  state.route = route;
  document.querySelectorAll(".view").forEach((el) => {
    el.hidden = el.dataset.view !== route;
  });
  document.querySelectorAll(".side-nav a[data-route]").forEach((a) => {
    a.classList.toggle("is-active", a.dataset.route === route);
  });
  document.querySelectorAll(".bottom-bar-item[data-route]").forEach((b) => {
    b.classList.toggle("is-active", b.dataset.route === route);
  });
  document.querySelectorAll(".nav-drawer-list a[data-route]").forEach((a) => {
    a.classList.toggle("is-active", a.dataset.route === route);
  });
  closeNavDrawer();
  try {
    history.replaceState(null, "", "#/" + route);
  } catch (e) {}

  const loader = ROUTE_LOADERS[route];
  // skipLoader : l'appelant a DÉJÀ peuplé la vue (ex. openLvInToday ouvre une
  // lettre précise). Sans ce garde-fou, loadToday rechargerait la « lettre du
  // jour » et écraserait state.lv (bug beta.33.6 : le bouton Signer disparaît car
  // la lettre ouverte est remplacée par un brouillon vide / une autre lettre).
  if (loader && !skipLoader) await loader();
}

/* =================================================================== UI statique == */
function wireStaticUI() {
  wireHeaderAutosave();

  document.getElementById("btn-add-tour").addEventListener("click", addTour);
  document.getElementById("btn-add-prestation").addEventListener("click", handleAddPrestation);

  // Sélecteur de vue Chauffeur | Bureau (d).
  document.querySelectorAll(".mode-seg").forEach((b) => {
    b.addEventListener("click", () => setMode(b.dataset.mode));
  });

  // Bouton d'export PDF de la lettre ouverte (g).
  const btnPdfToday = document.getElementById("btn-pdf-today");
  if (btnPdfToday) btnPdfToday.addEventListener("click", () => exportLvPdf(state.lv));

  // Accueil chauffeur : nouvelle lettre, sélection, signature (f).
  const btnNewLv = document.getElementById("btn-new-lv-chauffeur");
  if (btnNewLv) btnNewLv.addEventListener("click", createNewLvAndOpen);
  const selectAll = document.getElementById("mes-lv-select-all");
  if (selectAll) selectAll.addEventListener("change", () => onSelectAllChange(selectAll.checked));
  const showSignees = document.getElementById("mes-lv-show-signees");
  if (showSignees) showSignees.addEventListener("change", () => loadMesLv());
  const btnSigner = document.getElementById("btn-signer");
  if (btnSigner) btnSigner.addEventListener("click", openSignerChoice);
  // beta.33.1 : bouton Signer sur l'écran lettre + feuille « déjà en cours ».
  const btnSignLv = document.getElementById("btn-sign-lv");
  if (btnSignLv) btnSignLv.addEventListener("click", signerCurrentLv);
  const sigprogClose = () => closeSignatureProgressSheet();
  document.getElementById("btn-sigprog-close")?.addEventListener("click", sigprogClose);
  document.getElementById("btn-sigprog-cancel")?.addEventListener("click", sigprogClose);
  document.getElementById("signature-progress-sheet")?.addEventListener("click", (e) => {
    if (e.target.id === "signature-progress-sheet") closeSignatureProgressSheet();
  });
  document.getElementById("btn-sigprog-resend")?.addEventListener("click", async () => {
    const lv = signatureProgressLv; if (!lv) return;
    try { await workerSignatureResend([lv.id]); showToast("Lien renvoyé au client."); closeSignatureProgressSheet(); await loadToday(); }
    catch (err) { alert((err && err.message) || String(err)); }
  });
  document.getElementById("btn-sigprog-restart")?.addEventListener("click", async () => {
    const lv = signatureProgressLv; if (!lv) return;
    if (!confirm("Annuler la signature en cours et recommencer ?")) return;
    try {
      await workerSignatureCancel([lv.id]);
      closeSignatureProgressSheet();
      await loadToday();
      signSelection.clear(); signSelection.set(lv.id, state.lv || lv);
      openSignerChoice();
    } catch (err) { alert((err && err.message) || String(err)); }
  });
  const btnSignerClose = document.getElementById("btn-signer-choice-close");
  if (btnSignerClose) btnSignerClose.addEventListener("click", dismissSignerChoice);
  // beta.33 : câblage du cadre de signature au doigt.
  const btnSignBack = document.getElementById("btn-sign-pad-back");
  if (btnSignBack) btnSignBack.addEventListener("click", closeSignaturePad);
  const btnSignClear = document.getElementById("btn-sign-pad-clear");
  if (btnSignClear) btnSignClear.addEventListener("click", clearSignaturePad);
  const btnSignValidate = document.getElementById("btn-sign-pad-validate");
  if (btnSignValidate) btnSignValidate.addEventListener("click", validateSignature);
  const signerSheet = document.getElementById("signer-choice-sheet");
  if (signerSheet) signerSheet.addEventListener("click", (e) => { if (e.target.id === "signer-choice-sheet") dismissSignerChoice(); });
  const modeSurPlace = document.getElementById("mode-sur-place");
  if (modeSurPlace) modeSurPlace.addEventListener("click", () => setSignerMode("sur_place"));
  const modeParMail = document.getElementById("mode-par-mail");
  if (modeParMail) modeParMail.addEventListener("click", () => setSignerMode("par_mail"));
  const btnSignerConfirm = document.getElementById("btn-signer-confirm");
  if (btnSignerConfirm) btnSignerConfirm.addEventListener("click", confirmSigner);

  // beta.29 (F2) : rafraîchit « Mes lettres » au retour sur l'appli (une signature
  // a pu se finaliser pendant l'absence) -> statut à jour sans action manuelle.
  const refreshMesLv = () => {
    if (state.route === "mes-lv" && document.visibilityState === "visible") {
      loadMesLv().catch(() => {});
    }
  };
  document.addEventListener("visibilitychange", refreshMesLv);
  window.addEventListener("focus", refreshMesLv);

  // Barre de sélection (beta.21) : corbeille groupée + PDF (si 1 cochée).
  const btnSelDelete = document.getElementById("btn-selection-delete");
  if (btnSelDelete) btnSelDelete.addEventListener("click", () => openDeleteSelectionSheet());
  const btnSelPdf = document.getElementById("btn-selection-pdf");
  if (btnSelPdf) btnSelPdf.addEventListener("click", exportSelectedPdf);
  const btnSelDelClose = document.getElementById("btn-delete-selection-close");
  if (btnSelDelClose) btnSelDelClose.addEventListener("click", closeDeleteSelectionSheet);
  const selDelSheet = document.getElementById("delete-selection-sheet");
  if (selDelSheet) selDelSheet.addEventListener("click", (e) => { if (e.target.id === "delete-selection-sheet") closeDeleteSelectionSheet(); });
  const btnSelDelConfirm = document.getElementById("btn-delete-selection-confirm");
  if (btnSelDelConfirm) btnSelDelConfirm.addEventListener("click", confirmDeleteSelection);

  // Visionneuse PDF intégrée (beta.21).
  const btnPdfClose = document.getElementById("btn-pdf-viewer-close");
  if (btnPdfClose) btnPdfClose.addEventListener("click", closePdfViewer);
  const btnPdfDownload = document.getElementById("btn-pdf-viewer-download");
  if (btnPdfDownload) btnPdfDownload.addEventListener("click", downloadFromPdfViewer);

  // Suppression / annulation de la lettre ouverte (beta.15).
  const btnDeleteLv = document.getElementById("btn-delete-lv");
  if (btnDeleteLv) btnDeleteLv.addEventListener("click", openDeleteSheet);
  const btnDeleteClose = document.getElementById("btn-delete-close");
  if (btnDeleteClose) btnDeleteClose.addEventListener("click", closeDeleteSheet);
  const deleteSheet = document.getElementById("delete-sheet");
  if (deleteSheet) deleteSheet.addEventListener("click", (e) => { if (e.target.id === "delete-sheet") closeDeleteSheet(); });
  const btnDelBrouillon = document.getElementById("btn-delete-confirm-brouillon");
  if (btnDelBrouillon) btnDelBrouillon.addEventListener("click", confirmDeleteLv);
  const btnDelAnnul = document.getElementById("btn-delete-confirm-annulation");
  if (btnDelAnnul) btnDelAnnul.addEventListener("click", confirmDeleteLv);
  const showCorbeille = document.getElementById("mes-lv-show-corbeille");
  if (showCorbeille) showCorbeille.addEventListener("change", () => loadMesLv());

  document.querySelectorAll("[data-route]").forEach((el) => {
    el.addEventListener("click", (e) => {
      e.preventDefault();
      navigate(el.dataset.route);
    });
  });

  // Tiroir « Plus » (navigation mobile bureau).
  const navMore = document.getElementById("btn-nav-more");
  if (navMore) navMore.addEventListener("click", openNavDrawer);
  const navDrawerClose = document.getElementById("btn-nav-drawer-close");
  if (navDrawerClose) navDrawerClose.addEventListener("click", closeNavDrawer);
  const navDrawer = document.getElementById("nav-drawer");
  if (navDrawer) {
    navDrawer.addEventListener("click", (e) => {
      if (e.target.id === "nav-drawer") closeNavDrawer();
    });
  }

  if (btnUndo) btnUndo.addEventListener("click", undo);
  document.addEventListener("keydown", (e) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    if (e.key.toLowerCase() !== "z") return;
    if (e.shiftKey) return; // pas de « refaire »
    e.preventDefault();
    undo();
  });

  document.querySelectorAll('input[name="theme"]').forEach((r) => {
    r.addEventListener("change", () => {
      if (r.checked) setTheme(r.value);
    });
  });
  applyTheme(getStoredTheme());

  const btnThemeEl = document.getElementById("btn-theme");
  if (btnThemeEl) btnThemeEl.addEventListener("click", () => {
    const order = ["auto", "clair", "sombre"];
    const next = order[(order.indexOf(getStoredTheme()) + 1) % order.length];
    setTheme(next);
  });

  const navAppSel = document.getElementById("f-nav-app");
  navAppSel.value = getNavApp();
  navAppSel.addEventListener("change", (e) => setNavApp(e.target.value));

  document.getElementById("btn-google-login").addEventListener("click", async () => {
    hideAuthError();
    try {
      await signInWithGoogle();
    } catch (err) {
      showAuthError("Connexion impossible : " + (err && err.message ? err.message : "erreur inconnue"));
    }
  });
  // Déconnexion (beta.32) : depuis l'écran « non autorisé » -> direct ; depuis
  // Réglages ou le menu Plus -> feuille de confirmation.
  document.getElementById("btn-logout-unauthorized").addEventListener("click", () => logout());
  document.getElementById("btn-logout").addEventListener("click", openLogoutConfirm);
  document.getElementById("btn-drawer-logout").addEventListener("click", () => { closeNavDrawer(); openLogoutConfirm(); });
  document.getElementById("btn-logout-cancel").addEventListener("click", closeLogoutConfirm);
  document.getElementById("btn-logout-confirm").addEventListener("click", () => { closeLogoutConfirm(); logout(); });
  document.getElementById("logout-confirm-sheet").addEventListener("click", (e) => {
    if (e.target.id === "logout-confirm-sheet") closeLogoutConfirm(); // clic sur le fond
  });

  wireEmailOtpLogin();
  wirePasskeyLogin();
  wirePasskeyEnrollSheet();
  wirePasskeyReglages();
  wireReglagesBureauFields();
  initInstall();

  // -------------------------------------------------------- Fiche rapide (beta.17)
  document.getElementById("btn-quick-create-close").addEventListener("click", closeQuickCreate);
  document.getElementById("quick-create-sheet").addEventListener("click", (e) => {
    if (e.target.id === "quick-create-sheet") closeQuickCreate();
  });

  // ----------------------------------- Feuille « choix de lieu » (beta.29.1, mobile)
  // Flèche ‹ à gauche = ferme la feuille + le clavier SANS rien changer (Google Maps).
  document.getElementById("btn-site-picker-back").addEventListener("click", closeSitePicker);
  document.getElementById("site-picker-sheet").addEventListener("click", (e) => {
    if (e.target.id === "site-picker-sheet") closeSitePicker();
  });
  const spSearch = document.getElementById("site-picker-search");
  wireFilterInput(spSearch, (q) => { renderSitePickerList(q); updateSearchClearBtn(); });
  spSearch.addEventListener("input", updateSearchClearBtn);
  // Touche OK / Entrée = ferme seulement le clavier (la feuille et la liste restent).
  spSearch.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); spSearch.blur(); } });
  // Croix ⓧ dans le champ = efface la recherche ; liste et clavier restent.
  document.getElementById("btn-site-picker-clear").addEventListener("click", () => {
    spSearch.value = "";
    renderSitePickerList("");
    updateSearchClearBtn();
    try { spSearch.focus(); } catch (e) { /* ignore */ }
  });
  // Faire défiler la liste = ferme seulement le clavier (toucher le champ le rouvre).
  let spBlurredOnScroll = false;
  const spList = document.getElementById("site-picker-list");
  spList.addEventListener("touchmove", () => {
    if (!spBlurredOnScroll && document.activeElement === spSearch) { spSearch.blur(); spBlurredOnScroll = true; }
  }, { passive: true });
  spList.addEventListener("scroll", () => {
    if (!spBlurredOnScroll && document.activeElement === spSearch) { spSearch.blur(); spBlurredOnScroll = true; }
  }, { passive: true });
  spSearch.addEventListener("focus", () => { spBlurredOnScroll = false; });

  wireActiveFieldIntoView();

  // ------------------------------------------- beta.30 : feuille « Projets du bon »
  const btnLvProjets = document.getElementById("btn-lv-projets");
  if (btnLvProjets) btnLvProjets.addEventListener("click", openProjetsSheet);
  document.getElementById("btn-projets-back").addEventListener("click", closeProjetsSheet);
  document.getElementById("projets-sheet").addEventListener("click", (e) => { if (e.target.id === "projets-sheet") closeProjetsSheet(); });
  const prSearch = document.getElementById("projets-search");
  wireFilterInput(prSearch, (q) => { renderProjetsSheet(q); document.getElementById("btn-projets-clear").hidden = !prSearch.value; });
  prSearch.addEventListener("input", () => { document.getElementById("btn-projets-clear").hidden = !prSearch.value; });
  prSearch.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); prSearch.blur(); } });
  document.getElementById("btn-projets-clear").addEventListener("click", () => { prSearch.value = ""; renderProjetsSheet(""); document.getElementById("btn-projets-clear").hidden = true; try { prSearch.focus(); } catch (e) { /* ignore */ } });

  // --------------------------------------------------------------- Planning : envoi
  document.getElementById("btn-envoi-groupe").addEventListener("click", async () => {
    const ids = Array.from(state.planningSelection);
    if (!ids.length) return;
    const btn = document.getElementById("btn-envoi-groupe");
    btn.disabled = true;
    try {
      const res = await workerEnvoiGroupe(ids);
      alert(`Envoi déclenché manuellement pour ${plur(res.lv ? res.lv.length : ids.length, "lettre de voiture", "lettres de voiture")} (Documenso hors périmètre bêta).`);
      state.planningSelection = new Set();
      refreshPlanningSelectionUi();
      await loadPlanning();
    } catch (e) {
      alert("Le service bon-worker n'a pas répondu (jeton IA requis côté serveur) : " + (e.message || e));
      btn.disabled = false;
    }
  });
}

/* =================================================================== Auth : OTP == */
// Connexion par code à 6 chiffres envoyé par e-mail, en alternative à Google.
// Trois étapes dans #screen-login : choix de méthode -> saisie e-mail ->
// saisie du code (avec lien "Renvoyer le code" désactivé 60s). Le succès de
// verifyEmailOtp() déclenche onAuthStateChange comme pour Google : la suite
// (handleSessionChange) n'a rien de spécifique à gérer ici.
let otpResendTimer = null;
let otpEmail = "";

// -------------------------------------------- Passkeys / Face ID (beta.27) --
let justLoggedInViaOtp = false;
const PASSKEY_SNOOZE_KEY = "bon_passkey_snooze"; // timestamp ms : ne pas reproposer avant
const PASSKEY_SNOOZE_MS = 7 * 24 * 60 * 60 * 1000; // 7 jours

function passkeySnoozed() {
  try {
    const until = parseInt(localStorage.getItem(PASSKEY_SNOOZE_KEY) || "0", 10);
    return Number.isFinite(until) && Date.now() < until;
  } catch (e) { return false; }
}
function snoozePasskeyOffer() {
  try { localStorage.setItem(PASSKEY_SNOOZE_KEY, String(Date.now() + PASSKEY_SNOOZE_MS)); } catch (e) { /* noop */ }
}

function showPasskeyEnrollSheet(show) {
  const el = document.getElementById("passkey-enroll-sheet");
  if (el) el.hidden = !show;
}

// Propose UNE fois d'activer Face ID après une connexion par code e-mail, si le
// navigateur gère WebAuthn et qu'aucune passkey n'existe encore pour ce compte.
async function maybePromptPasskeyEnroll() {
  if (!justLoggedInViaOtp) return;
  justLoggedInViaOtp = false;
  if (!webauthnSupported() || passkeySnoozed()) return;
  try {
    const list = await listPasskeys();
    if (Array.isArray(list) && list.length > 0) return; // déjà au moins une passkey
  } catch (e) { return; } // en cas d'échec, on ne force rien
  showPasskeyEnrollSheet(true);
}

async function doRegisterPasskey() {
  await registerPasskey();
  showToast("Face ID activé.");
  await refreshPasskeyList();
}

function wirePasskeyEnrollSheet() {
  const activate = document.getElementById("btn-passkey-enroll-activate");
  const later = document.getElementById("btn-passkey-enroll-later");
  const later2 = document.getElementById("btn-passkey-enroll-later-2");
  const dismiss = () => { snoozePasskeyOffer(); showPasskeyEnrollSheet(false); };
  if (later) later.addEventListener("click", dismiss);
  if (later2) later2.addEventListener("click", dismiss);
  if (activate) {
    activate.addEventListener("click", async () => {
      activate.disabled = true;
      try {
        await doRegisterPasskey();
        showPasskeyEnrollSheet(false);
      } catch (err) {
        // Annulation utilisateur ou échec : on referme sans insister (snooze).
        snoozePasskeyOffer();
        showPasskeyEnrollSheet(false);
      } finally {
        activate.disabled = false;
      }
    });
  }
}

// Bouton « Se connecter avec Face ID » sur l'écran de login (si WebAuthn dispo).
function wirePasskeyLogin() {
  const btn = document.getElementById("btn-passkey-login");
  const divider = document.getElementById("passkey-login-divider");
  if (!btn) return;
  if (!webauthnSupported()) return;
  btn.hidden = false;
  if (divider) divider.hidden = false;
  btn.addEventListener("click", async () => {
    hideAuthError();
    btn.disabled = true;
    try {
      await signInWithPasskey(); // onAuthStateChange pilote la suite
    } catch (err) {
      const msg = (err && err.message) || "";
      showAuthError(/no.*credential|not.*found|NotAllowed|aucune/i.test(msg)
        ? "Aucune passkey trouvée sur cet appareil. Utilisez le code par mail."
        : "Connexion Face ID impossible. Utilisez le code par mail.");
      btn.disabled = false;
    }
  });
}

// Section « Face ID / clés de sécurité » dans Réglages : liste + ajout + suppression.
async function refreshPasskeyList() {
  const section = document.getElementById("reglages-passkeys");
  const listEl = document.getElementById("passkey-list");
  if (!section || !listEl) return;
  if (!webauthnSupported()) { section.hidden = true; return; }
  section.hidden = false;
  let items = [];
  try { items = await listPasskeys(); } catch (e) { items = []; }
  listEl.innerHTML = "";
  if (!items.length) {
    listEl.innerHTML = '<p class="muted">Aucune clé enregistrée.</p>';
    return;
  }
  for (const pk of items) {
    const row = document.createElement("div");
    row.className = "passkey-row";
    const label = (pk.friendly_name || "Appareil").trim();
    const date = pk.created_at ? formatDateFr(pk.created_at.slice(0, 10)) : "";
    const info = document.createElement("span");
    info.className = "passkey-info";
    info.innerHTML = `<span class="passkey-name">${escapeHtml(label)}</span>${date ? ` <span class="passkey-date muted">ajoutée le ${escapeHtml(date)}</span>` : ""}`;
    const del = document.createElement("button");
    del.type = "button";
    del.className = "btn btn-secondary btn-sm";
    del.textContent = "Supprimer";
    del.addEventListener("click", async () => {
      if (!confirm(`Supprimer « ${label} » ?`)) return;
      del.disabled = true;
      try { await deletePasskey(pk.id); showToast("Clé supprimée."); await refreshPasskeyList(); }
      catch (err) { alert("Suppression impossible : " + (err.message || err)); del.disabled = false; }
    });
    row.append(info, del);
    listEl.appendChild(row);
  }
}

function wirePasskeyReglages() {
  const add = document.getElementById("btn-add-passkey");
  if (add) {
    add.addEventListener("click", async () => {
      add.disabled = true;
      try { await doRegisterPasskey(); }
      catch (err) {
        const msg = (err && err.message) || "";
        if (!/NotAllowed|cancel|abort/i.test(msg)) alert("Ajout impossible : " + msg);
      } finally { add.disabled = false; }
    });
  }
}

function showLoginStep(step) {
  document.getElementById("login-choice").hidden = step !== "choice";
  document.getElementById("otp-request-form").hidden = step !== "otp-request";
  document.getElementById("otp-verify-form").hidden = step !== "otp-verify";
  hideAuthError();
}

function stopOtpResendCountdown() {
  if (otpResendTimer) {
    clearInterval(otpResendTimer);
    otpResendTimer = null;
  }
}

function startOtpResendCountdown(seconds = 60) {
  const btn = document.getElementById("btn-resend-otp");
  const suffix = document.getElementById("otp-resend-suffix");
  const countdownEl = document.getElementById("otp-resend-countdown");
  let remaining = seconds;
  btn.disabled = true;
  suffix.hidden = false;
  countdownEl.textContent = String(remaining);
  stopOtpResendCountdown();
  otpResendTimer = setInterval(() => {
    remaining -= 1;
    if (remaining <= 0) {
      stopOtpResendCountdown();
      btn.disabled = false;
      suffix.hidden = true;
    } else {
      countdownEl.textContent = String(remaining);
    }
  }, 1000);
}

function resetEmailOtpLogin() {
  stopOtpResendCountdown();
  otpEmail = "";
  const codeInput = document.getElementById("f-otp-code");
  if (codeInput) codeInput.value = "";
  showLoginStep("choice");
}

function otpErrorMessage(err) {
  const msg = (err && err.message) || "";
  if (!navigator.onLine) {
    return "Connexion réseau indisponible. Vérifiez votre connexion et réessayez.";
  }
  if (/expired|invalid|token/i.test(msg)) {
    return "Code invalide ou expiré. Vérifiez le code reçu ou demandez-en un nouveau.";
  }
  if (/rate limit|too many/i.test(msg)) {
    return "Trop de tentatives. Patientez quelques instants avant de réessayer.";
  }
  return "Une erreur est survenue : " + (msg || "erreur inconnue");
}

function wireEmailOtpLogin() {
  document.getElementById("btn-show-otp").addEventListener("click", () => {
    showLoginStep("otp-request");
    document.getElementById("f-otp-email").focus();
  });

  document.getElementById("btn-back-to-choice").addEventListener("click", () => {
    showLoginStep("choice");
  });

  document.getElementById("btn-change-email").addEventListener("click", () => {
    stopOtpResendCountdown();
    showLoginStep("otp-request");
    document.getElementById("f-otp-email").focus();
  });

  document.getElementById("otp-request-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const emailInput = document.getElementById("f-otp-email");
    const email = emailInput.value.trim();
    if (!email) return;
    const btn = document.getElementById("btn-send-otp");
    hideAuthError();
    btn.disabled = true;
    try {
      await sendEmailOtp(email);
      otpEmail = email;
      document.getElementById("otp-sent-to").textContent = `Code envoyé à ${email}`;
      document.getElementById("f-otp-code").value = "";
      showLoginStep("otp-verify");
      startOtpResendCountdown(60);
      document.getElementById("f-otp-code").focus();
    } catch (err) {
      showAuthError(otpErrorMessage(err));
    } finally {
      btn.disabled = false;
    }
  });

  document.getElementById("otp-verify-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const codeInput = document.getElementById("f-otp-code");
    const code = codeInput.value.trim();
    if (!code) return;
    const btn = document.getElementById("btn-verify-otp");
    hideAuthError();
    btn.disabled = true;
    try {
      justLoggedInViaOtp = true; // proposer Face ID après l'ouverture de session
      await verifyEmailOtp(otpEmail, code);
      // onAuthStateChange se déclenche automatiquement (nouvelle session) et
      // pilote la suite via handleSessionChange — rien à faire ici.
    } catch (err) {
      justLoggedInViaOtp = false;
      showAuthError(otpErrorMessage(err));
      btn.disabled = false;
    }
  });

  document.getElementById("btn-resend-otp").addEventListener("click", async () => {
    const btn = document.getElementById("btn-resend-otp");
    if (btn.disabled || !otpEmail) return;
    hideAuthError();
    try {
      await sendEmailOtp(otpEmail);
      startOtpResendCountdown(60);
    } catch (err) {
      showAuthError(otpErrorMessage(err));
    }
  });
}

/* ======================================================================== Auth == */
function hideAuthError() {
  const el = document.getElementById("auth-error");
  el.hidden = true;
  el.textContent = "";
}

function showAuthError(message) {
  const el = document.getElementById("auth-error");
  el.hidden = false;
  el.textContent = message;
}

function showScreen(which) {
  document.getElementById("screen-login").hidden = which !== "login";
  document.getElementById("screen-unauthorized").hidden = which !== "unauthorized";
  document.getElementById("app-shell").hidden = which !== "app";
  if (which === "login") resetEmailOtpLogin();
}

function showFatal(message) {
  showScreen("login");
  showAuthError(message);
}

let lastHandledUserId;
async function handleSessionChange(session) {
  state.session = session;
  const userId = session && session.user && session.user.id;
  if (userId === lastHandledUserId) return; // simple refresh de jeton : rien à refaire
  lastHandledUserId = userId;

  if (!session) {
    showScreen("login");
    myDocs.offlineAccess(); // beta.36 : documents en cache montrables sans réseau
    return;
  }

  let profil = null;
  try {
    profil = await getProfil();
    rememberProfil(profil);
  } catch (err) {
    console.error(err);
    reportIfVersionMismatch(err);
    // beta.36 : démarrage sans réseau (contrôle routier) -> dernier profil connu de
    // CET utilisateur (affichage seulement ; la RLS reste la seule autorité).
    profil = cachedProfil(session.user && session.user.email);
  }
  state.profil = profil;
  state.roles = profil
    ? (Array.isArray(profil.roles) && profil.roles.length
        ? profil.roles
        : (profil.role ? [profil.role] : []))
    : [];

  // beta.32 : compte affiché au-dessus du bouton de déconnexion (Réglages).
  const accName = document.getElementById("account-name");
  const accEmail = document.getElementById("account-email");
  if (accEmail) accEmail.textContent = (profil && profil.email) || session.user.email || "";
  if (accName) {
    const nm = profil && profil.nom;
    accName.textContent = nm || "";
    accName.hidden = !nm;
  }

  if (!profil) {
    document.getElementById("unauthorized-email").textContent = session.user.email || "";
    showScreen("unauthorized");
    return;
  }
  if (!linePhotosStarted) {
    linePhotosStarted = true;
    linePhotos.init(); // envoi des photos en attente (file hors ligne)
    myDocs.init(); // beta.36 : envoi des documents en attente
  }

  if (hasRole("chauffeur")) {
    try {
      state.chauffeur = await getChauffeurByEmail(profil.email);
    } catch (err) {
      state.chauffeur = null;
    }
  }

  // Mode démo : `?role=chauffeur|bureau` force le rôle (captures CI des deux layouts).
  if (isDemoMode()) {
    try {
      const forced = new URLSearchParams(location.search).get("role");
      if (forced === "chauffeur") state.roles = ["chauffeur"];
      else if (forced === "bureau") state.roles = ["bureau"];
      else if (forced === "admin") state.roles = ["bureau", "chauffeur", "admin"];
    } catch (e) { /* noop */ }
  }

  document.body.classList.toggle("has-bureau", hasRole("bureau"));
  document.body.classList.toggle("has-chauffeur", hasRole("chauffeur"));
  document.body.classList.toggle("has-admin", hasRole("admin"));
  initModeForUser(); // vue chauffeur par défaut + sélecteur visible pour le bureau

  const badgeEl = document.getElementById("profil-badge");
  if (badgeEl) badgeEl.textContent = `${profil.nom || profil.email} · ${state.roles.join(" + ") || profil.role}`;
  const initialEl = document.getElementById("profil-initial");
  if (initialEl) initialEl.textContent = (profil.nom || profil.email || "?").trim().charAt(0).toUpperCase();
  const btnProfil = document.getElementById("btn-profil");
  if (btnProfil && !btnProfil.dataset.wired) {
    btnProfil.dataset.wired = "1";
    btnProfil.addEventListener("click", () => navigate("reglages"));
  }
  showScreen("app");

  // Passkeys (beta.27) : peuple la section Réglages et propose une fois Face ID
  // après une connexion par code e-mail. Non bloquant.
  refreshPasskeyList();
  maybePromptPasskeyEnroll();

  await loadRefs();
  // beta.36 : cache hors ligne des documents personnels (contrôle sans réseau),
  // silencieux et non bloquant.
  setTimeout(() => { myDocs.warmCache(); }, 1500);
  const navAppSel = document.getElementById("f-nav-app");
  if (navAppSel) navAppSel.value = getNavApp();

  if (isDemoMode() && demoScreenParam()) {
    await openDemoScreen(demoScreenParam());
    return;
  }
  // Pas de hash explicite : on respecte le mode (chauffeur par défaut). Un hash
  // présent est honoré (navigate() ajuste le mode au besoin).
  const hashRoute = (window.location.hash || "").replace(/^#\//, "");
  navigate(hashRoute || defaultRouteForMode());
}

// Deep-links `?demo=1&screen=...` (cf. front/README.md et la mission CI
// screenshots). `tour` et `site-picker` ont besoin d'un petit script en plus
// d'un simple changement de route : on attend que "Aujourd'hui" ait fini de
// charger son brouillon de démo avant, respectivement, de laisser le tour
// visible tel quel, ou d'ouvrir la feuille de choix de site par-dessus.
async function openDemoScreen(name) {
  const map = {
    aujourdhui: "today", "mes-lv": "mes-lv", "tableau-de-bord": "dashboard",
    chauffeurs: "chauffeurs", planning: "planning", projets: "projets",
    clients: "clients", sites: "sites", camions: "camions", articles: "articles",
    prestations: "prestations", utilisateurs: "utilisateurs", reglages: "reglages",
    "mes-documents": "mes-documents", "documents-chauffeurs": "documents-chauffeurs",
  };
  if (name === "tour") {
    await navigate("today");
    return;
  }
  if (name === "site-picker") {
    await navigate("today");
    // Ouvre le nouveau sélecteur (chargement du 1er tour affiché) pour la capture.
    const disp = document.querySelector("#tours-list .tour-card .site-display");
    if (disp) disp.click();
    return;
  }
  await navigate(map[name] || name);
}

async function boot() {
  wireStaticUI();
  // Infobulles ⓘ du formulaire principal (libellés statiques). Les parties
  // rendues dynamiquement (tours, fiches rapides) rappellent initTooltips().
  initTooltips(document);
  wireLvCompleteness();
  wireKeyboardAwareBars();
  wireKeyboardDismiss();
  // Mode démo (captures CI) : exposer l'ouverture de fiche rapide pour scénariser
  // la capture « fiche contact avec ⓘ ». Jamais exposé hors démo.
  if (isDemoMode()) window.openQuickCreate = openQuickCreate;
  if (isDemoMode()) window.bonDocs = myDocs; // e2e beta.36 (état du scanner)
  if (isDemoMode()) window.bonState = state; // e2e beta.37 (lettre / tours ouverts)

  // `?theme=clair|sombre` (uniquement actif sous ?demo=1, cf. demoThemeParam())
  // force le thème pour les captures CI, par-dessus la préférence localStorage.
  if (isDemoMode() && demoThemeParam()) {
    applyTheme(demoThemeParam());
  }

  if (!sb && !isDemoMode()) {
    showFatal("Configuration Supabase manquante ou invalide (assets/config.js).");
    return;
  }

  myDocs.initOfflineAccess();
  onAuthStateChange((_event, session) => {
    handleSessionChange(session);
  });

  let session = null;
  try {
    session = await getSession();
  } catch (err) {
    /* ignore : traité comme non connecté */
  }
  await handleSessionChange(session);

  // beta.25 : signale que l'appli a démarré (désarme le garde-fou anti page
  // blanche inline). Si on vient d'une mise à jour, affiche un toast.
  window.__bonBooted = true;
  try {
    if (sessionStorage.getItem("bon_updated") === "1") {
      sessionStorage.removeItem("bon_updated");
      showToast("Appli mise à jour.");
    }
  } catch (e) { /* ignore */ }
}

boot();
