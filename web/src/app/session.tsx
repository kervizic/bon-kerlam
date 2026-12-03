/**
 * Session et profil (provisoire, étape 1). En mode démo : profil fictif de
 * front/assets/demo-data.js (DEMO_PROFILE : rôles bureau + chauffeur). Hors démo,
 * la connexion (clé d'accès, code par mail, Google) arrive à l'étape 2 : aucun
 * profil, la coquille affiche l'écran d'attente de connexion.
 */
import { createContext, useContext, type ReactNode } from "react";
import { isDemoMode } from "@/lib/demo";

export interface Profile {
  email: string;
  nom: string;
  roles: string[];
}

export const DEMO_SHELL_PROFILE: Profile = {
  email: "demo.directeur@kerlam.fr",
  nom: "Amine Cherif",
  roles: ["bureau", "chauffeur"],
};

const SessionContext = createContext<Profile | null>(null);

export function SessionProvider({ children, profile }: { children: ReactNode; profile?: Profile | null }) {
  const value = profile === undefined ? (isDemoMode() ? DEMO_SHELL_PROFILE : null) : profile;
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useProfile(): Profile | null {
  return useContext(SessionContext);
}

/** Le sélecteur Chauffeur / Bureau n'est proposé qu'aux rôles bureau (aucun droit
 *  en plus : la RLS reste la seule autorité). */
export function canSwitchMode(profile: Profile | null): boolean {
  return !!profile && profile.roles.includes("bureau");
}
