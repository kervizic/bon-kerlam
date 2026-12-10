/**
 * storage-keys.ts - SEUL endroit où sont nommés les stockages locaux du front React
 * (localStorage, sessionStorage, IndexedDB, Cache Storage, session Supabase).
 *
 * Pendant la phase de test, le front React est servi sous /react/ sur la MÊME
 * origine que la bêta (front/). Pour ne jamais lire ni écrire les données de la
 * bêta (file hors ligne, photos, préférences…), chaque nom est dérivé du nom
 * définitif avec un préfixe distinct (« bonr » au lieu de « bon »).
 *
 * À la bascule (remplacement de front/), passer `USE_PRODUCTION_NAMES` à `true` :
 * on retombe exactement sur les noms de front/, donc sur les données déjà
 * présentes chez les chauffeurs. Le test storage-keys.test.ts vérifie les deux
 * propriétés (noms définitifs = noms de front/, noms de test tous différents).
 */

/** `false` pendant la phase de test sous /react/, `true` à la bascule. */
export const USE_PRODUCTION_NAMES = true;

/** Noms définitifs : identiques à ceux de front/ (cf. front/assets/*.js, sw.js). */
export const PRODUCTION_NAMES = {
  local: {
    theme: "bon_theme",
    viewMode: "bon_view_mode",
    navApp: "bon_nav_app",
    profilCache: "bon_profil_cache",
    passkeySnooze: "bon_passkey_snooze",
    /** Préfixe des « récents » des listes (front/ : bon_recents_<entité>_<chauffeur>). */
    recentsPrefix: "bon_recents",
    /** Nouveau (pas d'équivalent dans front/) : menu latéral replié ou non. */
    sidebarOpen: "bon_sidebar_open",
    /** Nouveau : états affichés de la Liste (À signer / Signées / Annulées). */
    lvEtats: "bon_lv_etats",
    /** Nouveau : dernière page visitée par vue ({ chauffeur, bureau }), page d'ouverture. */
    dernieresPages: "bon_dernieres_pages",
    /** Nouveau : préfixe de la dernière vue connue (listes), cloisonnée par compte. */
    vueMemorisee: "bon_vue_memorisee",
    /** Nouveau : journal local des arrivées sur l'écran de connexion (date + raison). */
    journalConnexion: "bon_journal_connexion",
    /** Nouveau : sections repliées des pages du bureau (Manu 09/12/2026). */
    sectionsRepliees: "bon_sections_repliees",
    /** Ancien interrupteur de l'essai du scanner (10/12/2026) : plus lu, effacé au démarrage. */
    scannerEssai: "bon_scanner_essai",
  },
  session: {
    updated: "bon_updated",
    updateTarget: "bon_update_target",
    updateVersion: "bon_update_version",
    blankRecovered: "bon_blank_recovered",
  },
  indexedDb: {
    main: "bon-kerlam",
    photos: "bon-photos",
    photosDemo: "bon-photos-demo",
    docsCache: "bon-docs-cache",
    docsCacheDemo: "bon-docs-cache-demo",
    docsQueue: "bon-docs-queue",
    docsQueueDemo: "bon-docs-queue-demo",
    /** 0052 : documents d'entreprise et de clients, lisibles hors réseau. */
    partagesCache: "bon-partages-cache",
    partagesCacheDemo: "bon-partages-cache-demo",
  },
  /** Préfixe des caches du service worker (`bon-kerlam-<version>` dans front/sw.js). */
  cachePrefix: "bon-kerlam",
  /**
   * Clé de session supabase-js. `null` = clé par défaut de supabase-js
   * (`sb-<projet>-auth-token`), celle qu'utilise front/ : les chauffeurs restent
   * connectés à la bascule.
   */
  supabaseAuth: null as string | null,
} as const;

/** Préfixe des noms de test : « bon_x » -> « bonr_x », « bon-x » -> « bonr-x ». */
const TEST_PREFIX = "bonr";

function toTestName(name: string): string {
  if (!/^bon[_-]/.test(name)) throw new Error(`Nom de stockage inattendu : ${name}`);
  return TEST_PREFIX + name.slice(3);
}

type NameTree = { readonly [key: string]: string | null | NameTree };

function mapNames<T extends NameTree>(tree: T, fn: (name: string) => string): T {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(tree)) {
    out[key] =
      value === null ? null : typeof value === "string" ? fn(value) : mapNames(value, fn);
  }
  return out as T;
}

/** Noms de test (phase /react/). La session Supabase a sa propre clé : il faut se
 *  reconnecter une fois sous /react/, sans toucher à la session de la bêta. */
export const TEST_NAMES = {
  ...mapNames(
    {
      local: PRODUCTION_NAMES.local,
      session: PRODUCTION_NAMES.session,
      indexedDb: PRODUCTION_NAMES.indexedDb,
    },
    toTestName,
  ),
  cachePrefix: toTestName(PRODUCTION_NAMES.cachePrefix),
  supabaseAuth: "bonr-auth-token" as string | null,
};

/** Noms effectivement utilisés par l'application. */
export const STORAGE = USE_PRODUCTION_NAMES ? PRODUCTION_NAMES : TEST_NAMES;
