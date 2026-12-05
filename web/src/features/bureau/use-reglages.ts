/* Réglages (alerte_jours…), sans dépendre du tableau : utilisé par le tableau de bord et les camions. */
import { useQuery } from "@tanstack/react-query";
import { loadData } from "@/lib/api/queries";

export function useReglages() {
  return useQuery({ queryKey: ["reglages"], queryFn: async () => (await loadData()).listReglages() });
}
