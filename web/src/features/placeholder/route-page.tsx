import { Construction } from "lucide-react";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/app/page-state";
import { demoPageStateParam } from "@/lib/demo";
import { getRoute, type RouteId } from "@/app/routes";

/**
 * Page provisoire d'une route (étape 1) : titre + état standard. L'écran réel est
 * reconstruit à l'étape 2. En démo, `&etat=chargement|vide|erreur` force l'état.
 */
export function RoutePage({ routeId }: { routeId: RouteId }) {
  const route = getRoute(routeId);
  const state = demoPageStateParam();
  return (
    <section aria-labelledby="page-title">
      <PageHeader title={route.label} titleId="page-title" />
      {state === "chargement" ? (
        <LoadingState />
      ) : state === "erreur" ? (
        <ErrorState onRetry={() => window.location.reload()} />
      ) : state === "vide" ? (
        <EmptyState icon={route.icon} title="Rien pour le moment" description="Aucun élément à afficher dans cette section." />
      ) : (
        <EmptyState
          icon={Construction}
          title="Écran en cours de reconstruction"
          description={`« ${route.label} » sera reconstruit à l'étape 2 de la migration, avec les mêmes fonctionnalités que la version actuelle.`}
        />
      )}
    </section>
  );
}
