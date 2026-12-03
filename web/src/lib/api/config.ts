/**
 * config.ts - lecture typée de la configuration de déploiement.
 *
 * Comme dans front/, la configuration n'est PAS dans le bundle : elle vient à
 * l'exécution de `window.BON_CFG`, défini par /assets/config.js chargé en
 * <script> classique avant le bundle (cf. front/assets/config.example.js).
 * Aucune valeur réelle ici : ce module se contente de lire ce qui est présent.
 */

export interface BonConfig {
  /** URL de base de l'instance Supabase self-hosted (PostgREST derrière le reverse proxy). */
  API_URL: string;
  /** Clé publique « anon » (JWT), limitée côté RLS. */
  ANON_KEY: string;
  /** Active le bouton de connexion Google (GoTrue provider « google »). */
  GOOGLE_ENABLED: boolean;
}

declare global {
  interface Window {
    BON_CFG?: Partial<BonConfig>;
  }
}

/** Configuration courante (`window.BON_CFG || {}` dans front/) : champs absents si non configurés. */
export function readConfig(): Partial<BonConfig> {
  if (typeof window === "undefined") return {};
  return window.BON_CFG || {};
}
