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

const loadData = () => import("./data");

export const queryKeys = {
  profil: ["profil"] as const,
  camions: ["camions"] as const,
  clients: ["clients"] as const,
  lettres: ["lettres-voiture"] as const,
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

export function useLettresQuery() {
  return useQuery({ queryKey: queryKeys.lettres, queryFn: async () => (await loadData()).listLettresVoiture() });
}
