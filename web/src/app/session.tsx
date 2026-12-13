/**
 * Session et profil (port de handleSessionChange / logout de front/assets/app.js).
 *
 * - Hors démo : session supabase-js (getSession + onAuthStateChange), profil via
 *   getProfil ; sans réseau, dernier profil connu du MÊME utilisateur (beta.36) ;
 *   pas de profil -> « Accès non autorisé ». Sans /assets/config.js : erreur de
 *   configuration affichée proprement (le module data ne peut pas se charger).
 * - En démo : profil fictif de demo-data (rôles bureau + chauffeur, `&role=` pour
 *   forcer). `&screen=connexion` / `&screen=non-autorise` affichent ces écrans
 *   (captures, e2e) ; la connexion par code y aboutit avec n'importe quel code.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { DEMO_PROFILE } from "@/lib/api/demo-data";
import type { Profil } from "@/lib/api/types";
import { demoScreenParam, isDemoMode } from "@/lib/demo";
import { viderVuesMemorisees } from "@/lib/offline/vue-memorisee";
import { markBusy } from "@/lib/app-update";
import { consommerDeconnexionVolontaire, noterArriveeConnexion, noterDeconnexionVolontaire } from "@/lib/journal-connexion";

/** Une session (définitive, ou ancienne de test) était-elle enregistrée au démarrage ? */
const sessionPresenteAuDemarrage = (() => {
  try {
    return Object.keys(window.localStorage).some((k) => /^sb-.+-auth-token$/.test(k) || k === "bonr-auth-token");
  } catch {
    return false;
  }
})();
import { writeStorage } from "@/lib/safe-storage";
import { avecDelai, sessionLocale } from "@/lib/delai-demarrage";
import { STORAGE } from "@/lib/storage-keys";
import { cachedProfil, demoForcedRoles, rememberProfil, rolesOf } from "@/features/auth/auth-logic";

export type Profile = Pick<Profil, "email" | "nom" | "roles"> & { id?: Profil["id"] };

/** Fonctions d'authentification de la façade data.ts (injectables en test). */
export interface AuthApi {
  getSession(): Promise<{ user: { id: string; email?: string | null } } | null>;
  onAuthStateChange(cb: (event: string, session: { user: { id: string; email?: string | null } } | null) => void): {
    data: { subscription: { unsubscribe(): void } };
  };
  getProfil(): Promise<Profil | null>;
  signOut(): Promise<unknown>;
  signInWithGoogle(): Promise<unknown>;
  sendEmailOtp(email: string): Promise<void>;
  verifyEmailOtp(email: string, code: string): Promise<unknown>;
  signInWithPasskey(): Promise<unknown>;
  webauthnSupported(): boolean;
  listPasskeys(): Promise<unknown[]>;
  registerPasskey(): Promise<unknown>;
  deletePasskey(id: string): Promise<void>;
}

export const loadAuthApi = (): Promise<AuthApi> => import("@/lib/api/data") as unknown as Promise<AuthApi>;

export type SessionStatus = "loading" | "signed-out" | "unauthorized" | "ready" | "config-error";

interface SessionValue {
  status: SessionStatus;
  profile: Profile | null;
  /** E-mail de la session (affiché sur « Accès non autorisé » et dans Réglages). */
  email: string | null;
  /** Vrai juste après une connexion par code : proposer Face ID une fois. */
  offerPasskey: boolean;
  consumePasskeyOffer(): void;
  /** À appeler après verifyEmailOtp réussi (et, en démo, ouvre la session). */
  onOtpSignedIn(): void;
  logout(): Promise<void>;
  api: () => Promise<AuthApi>;
}

const SessionContext = createContext<SessionValue | null>(null);

/** Tâches de nettoyage à la déconnexion (cache PDF, documents…), enregistrées par les écrans. */
const logoutHooks = new Set<() => Promise<void> | void>();
export function onLogout(hook: () => Promise<void> | void): () => void {
  logoutHooks.add(hook);
  return () => logoutHooks.delete(hook);
}

function demoInitial(): { status: SessionStatus; profile: Profile | null; email: string | null } {
  const screen = demoScreenParam();
  if (screen === "connexion") return { status: "signed-out", profile: null, email: null };
  if (screen === "non-autorise") return { status: "unauthorized", profile: null, email: "ancien.compte@kerlam.fr" };
  const roles = demoForcedRoles(window.location.search) ?? rolesOf(DEMO_PROFILE);
  return { status: "ready", profile: { ...DEMO_PROFILE, roles }, email: DEMO_PROFILE.email };
}

export function SessionProvider({
  children,
  profile: forcedProfile,
  api = loadAuthApi,
}: {
  children: ReactNode;
  /** Tests : profil imposé (`null` = non connecté). */
  profile?: Profile | null;
  api?: () => Promise<AuthApi>;
}) {
  const demo = isDemoMode();
  const [state, setState] = useState<{ status: SessionStatus; profile: Profile | null; email: string | null }>(() => {
    if (forcedProfile !== undefined) {
      return forcedProfile
        ? { status: "ready", profile: forcedProfile, email: forcedProfile.email }
        : { status: "signed-out", profile: null, email: null };
    }
    return demo ? demoInitial() : { status: "loading", profile: null, email: null };
  });
  const [offerPasskey, setOfferPasskey] = useState(false);
  const otpJustNow = useRef(false);
  // Ouverture de session (retour Google compris, code d'échange dans l'adresse) : jamais de
  // rechargement pour mise à jour pendant ce temps.
  useEffect(() => (state.status === "loading" ? markBusy("ouverture-session") : undefined), [state.status]);
  const lastUserId = useRef<string | null | undefined>(undefined);
  const deconnexionEnCours = useRef(false);

  useEffect(() => {
    if (demo || forcedProfile !== undefined) return;
    let cancelled = false;
    let unsubscribe: (() => void) | undefined;

    const pret = (profil: Profil, email: string | null) =>
      setState({ status: "ready", profile: { id: profil.id, email: profil.email, nom: profil.nom, roles: rolesOf(profil) }, email });

    const handle = async (
      a: AuthApi,
      session: { user: { id: string; email?: string | null } } | null,
      demarrage?: { erreur: boolean; locale?: boolean },
    ) => {
      const userId = session?.user.id ?? null;
      if (userId === lastUserId.current) return; // simple rafraîchissement de jeton
      const avant = lastUserId.current;
      lastUserId.current = userId;
      if (!session) {
        // Journal local de la raison (sans donnée personnelle).
        if (demarrage) {
          if (consommerDeconnexionVolontaire()) {
            /* déjà notée par la déconnexion */
          } else noterArriveeConnexion(demarrage.erreur ? "erreur-reseau" : sessionPresenteAuDemarrage ? "session-expiree" : "pas-de-session");
        } else if (avant && !deconnexionEnCours.current) noterArriveeConnexion("session-expiree");
        if (!cancelled) setState({ status: "signed-out", profile: null, email: null });
        return;
      }
      let profil: Profil | null;
      // Réseau faible (13/12/2026) : au-delà de 6 s, dernier profil connu de CET utilisateur,
      // puis le profil du serveur dès qu'il arrive. Sans profil connu : on attend le serveur
      // (jamais « non autorisé » à tort).
      const connu = cachedProfil(session.user.email);
      const duServeur = a.getProfil();
      const plusTard = () =>
        void duServeur
          .then((p) => {
            rememberProfil(p);
            if (cancelled || lastUserId.current !== userId) return;
            if (p) pret(p, p.email ?? session.user.email ?? null);
            else setState({ status: "unauthorized", profile: null, email: session.user.email ?? null });
          })
          .catch(() => undefined);
      try {
        if (demarrage?.locale && connu) {
          // Session lue sur le téléphone (serveur muet) : pas de seconde attente.
          profil = connu;
          plusTard();
        } else {
          const r = await avecDelai(duServeur);
          if (r.ok) {
            profil = r.valeur;
            rememberProfil(profil);
          } else if (connu) {
            profil = connu;
            plusTard();
          } else {
            profil = await duServeur;
            rememberProfil(profil);
          }
        }
      } catch {
        // Démarrage sans réseau (contrôle routier) : dernier profil de CET utilisateur.
        profil = connu;
      }
      if (cancelled) return;
      const email = profil?.email ?? session.user.email ?? null;
      if (!profil) {
        setState({ status: "unauthorized", profile: null, email });
        return;
      }
      pret(profil, email);
      if (otpJustNow.current) {
        otpJustNow.current = false;
        setOfferPasskey(true);
      }
    };

    api()
      .then(async (a) => {
        const sub = a.onAuthStateChange((_e, s) => void handle(a, s));
        unsubscribe = () => sub.data.subscription.unsubscribe();
        let session = null;
        let erreur = false;
        let locale = false;
        try {
          const r = await avecDelai(a.getSession());
          if (r.ok) session = r.valeur;
          else {
            // Serveur muet (jeton à rafraîchir sur réseau faible) : session enregistrée sur le
            // téléphone ; la vraie session suivra par onAuthStateChange.
            session = sessionLocale();
            locale = session != null;
          }
        } catch {
          erreur = true; // traité comme non connecté
        }
        await handle(a, session, { erreur, locale });
      })
      .catch(() => {
        if (!cancelled) setState({ status: "config-error", profile: null, email: null });
      });
    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [demo, forcedProfile, api]);

  const onOtpSignedIn = useCallback(() => {
    otpJustNow.current = true;
    if (demo) {
      setState(demoInitialReady());
    }
  }, [demo]);

  const logout = useCallback(async () => {
    deconnexionEnCours.current = true;
    if (!demo) noterDeconnexionVolontaire();
    for (const hook of logoutHooks) {
      try {
        await hook();
      } catch {
        /* nettoyage au mieux */
      }
    }
    if (!demo) {
      try {
        await (await api()).signOut();
      } catch {
        /* on continue le nettoyage */
      }
    }
    writeStorage(STORAGE.local.viewMode, null);
    writeStorage(STORAGE.local.profilCache, null);
    // Dernière vue connue : jamais conservée après une déconnexion.
    viderVuesMemorisees();
    if (demo) {
      window.location.assign(`${window.location.pathname}?demo=1&screen=connexion`);
    } else {
      // Ardoise propre (comme front/) : l'absence de session affiche la connexion.
      window.location.reload();
    }
  }, [demo, api]);

  const value = useMemo<SessionValue>(
    () => ({
      ...state,
      offerPasskey,
      consumePasskeyOffer: () => setOfferPasskey(false),
      onOtpSignedIn,
      logout,
      api,
    }),
    [state, offerPasskey, onOtpSignedIn, logout, api],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

function demoInitialReady() {
  const roles = demoForcedRoles(window.location.search) ?? rolesOf(DEMO_PROFILE);
  return { status: "ready" as const, profile: { ...DEMO_PROFILE, roles }, email: DEMO_PROFILE.email };
}

export function useSession(): SessionValue {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession doit être utilisé dans <SessionProvider>");
  return ctx;
}

export function useProfile(): Profile | null {
  return useContext(SessionContext)?.profile ?? null;
}

/** Le sélecteur Chauffeur / Bureau n'est proposé qu'aux rôles bureau (aucun droit
 *  en plus : la RLS reste la seule autorité). */
export function canSwitchMode(profile: Profile | null): boolean {
  return !!profile && profile.roles.includes("bureau");
}
