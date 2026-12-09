import { demoLatenceParam } from "@/lib/demo";
/**
 * TanStack Query au-dessus de la façade data.ts (réel / démo). Le module data est
 * chargé à la demande : hors démo sans /assets/config.js, son import échoue (comme
 * front/) et l'erreur remonte en état « erreur » de la requête au lieu de bloquer
 * le démarrage de l'appli.
 */
import { QueryClient, useQuery } from "@tanstack/react-query";

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // Référentiels peu changeants ; l'autosave invalidera explicitement (étape 2).
        staleTime: 30_000,
        retry: 1,
        refetchOnWindowFocus: false,
      },
    },
  });
}

export const loadData = async () => {
  const m = await import("./data");
  // Démo seulement (`&lent=MS`) : simule une réponse réseau lente (tests de l'écran de chargement).
  const ms = demoLatenceParam();
  if (ms) await new Promise((r) => setTimeout(r, ms));
  return m;
};

export const queryKeys = {
  profil: ["profil"] as const,
  camions: ["camions"] as const,
  clients: ["clients"] as const,
  lettres: ["lettres-voiture"] as const,
  annulees: ["lettres-voiture", "annulees"] as const,
  chauffeur: (email: string | null | undefined) => ["chauffeur", email ?? ""] as const,
};

export function useProfilQuery() {
  return useQuery({ queryKey: queryKeys.profil, queryFn: async () => (await loadData()).getProfil() });
}

export function useCamionsQuery() {
  return useQuery({ queryKey: queryKeys.camions, queryFn: async () => (await loadData()).listCamions() });
}

export function useClientsQuery() {
  return useQuery({ queryKey: queryKeys.clients, queryFn: async () => (await loadData()).listClients() });
}

/** Lettres (plus récentes d'abord) ; rafraîchies au retour sur l'appli : une
 *  signature a pu se finaliser entre-temps (front/ : visibilitychange/focus). */
export function useArticlesQuery() {
  return useQuery({ queryKey: ["articles"], queryFn: async () => (await loadData()).listArticles() });
}

export function usePrestationsQuery() {
  return useQuery({ queryKey: ["prestations"], queryFn: async () => (await loadData()).listPrestations() });
}

export function useMaterielsQuery() {
  return useQuery({ queryKey: ["materiels"], queryFn: async () => (await loadData()).listMateriels() });
}

export function useSiteSocietesQuery() {
  return useQuery({ queryKey: ["site_societes"], queryFn: async () => (await loadData()).listSiteSocietes() });
}

export function useSitesQuery() {
  return useQuery({ queryKey: ["sites"], queryFn: async () => (await loadData()).listSites() });
}

export function useContactsQuery() {
  return useQuery({ queryKey: ["contacts"], queryFn: async () => (await loadData()).listContacts() });
}

export function useProjetsQuery() {
  return useQuery({ queryKey: ["projets"], queryFn: async () => (await loadData()).listProjets() });
}

export function useClientAdressesQuery(clientId: string | number | null | undefined) {
  return useQuery({
    queryKey: ["client-adresses", clientId ?? null],
    queryFn: async () => (await loadData()).listClientAdresses(clientId!),
    enabled: clientId != null,
  });
}

export function useLvProjetsQuery(lvId: string | number | null | undefined) {
  return useQuery({
    queryKey: ["lv-projets", lvId ?? null],
    queryFn: async () => (await loadData()).listLvProjets(lvId!),
    enabled: lvId != null,
  });
}

export function useLettresQuery() {
  return useQuery({
    queryKey: queryKeys.lettres,
    queryFn: async () => (await loadData()).listLettresVoiture(),
    refetchOnWindowFocus: true,
    // Toujours relue à l'affichage : une lettre a pu être créée ou modifiée ailleurs.
    staleTime: 0,
  });
}

/** Lettres annulées (onglet « Annulées », 0041 : plus de corbeille). */
export function useAnnuleesQuery(enabled = true) {
  return useQuery({ queryKey: queryKeys.annulees, queryFn: async () => (await loadData()).listLettresVoiture({ statut: "annulee" }), enabled });
}

/** Fiche chauffeur de l'utilisateur connecté (chauffeur_id des lettres, appli de navigation). */
export function useChauffeurQuery(email: string | null | undefined, enabled = true) {
  return useQuery({
    queryKey: queryKeys.chauffeur(email),
    queryFn: async () => (await loadData()).getChauffeurByEmail(email),
    enabled: enabled && !!email,
  });
}

/**
 * Compteurs d'usage par client (0050) pour « les plus utilisés » des listes de choix.
 * `chauffeurId` : chauffeur de la lettre (bureau) ; sinon l'appelant. Mémorisés hors ligne.
 */
export function useUsagesHabituels(chauffeurId: number | string | null | undefined) {
  return useQuery({
    // « v2 » (0051, comptes de test exclus) : le dernier résultat mémorisé sur les appareils
    // sous l'ancienne clé n'est plus jamais relu.
    queryKey: ["usages-habituels", "v2", chauffeurId == null ? "moi" : String(chauffeurId)],
    queryFn: async () => (await loadData()).usagesHabituels(chauffeurId ?? null),
    staleTime: 5 * 60_000,
    retry: 0,
  });
}
