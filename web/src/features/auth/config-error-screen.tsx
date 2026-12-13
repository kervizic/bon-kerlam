/** Hors démo sans /assets/config.js : message propre au lieu d'un plantage. Pas de réseau et rien de connu : idem. */
import { ErrorState } from "@/components/app/page-state";
import { Logo } from "@/components/app/logo";

export function ConfigErrorScreen() {
  return (
    <main id="main" className="mx-auto flex min-h-svh max-w-md flex-col justify-center gap-8 px-6 py-12">
      <Logo className="self-center text-[2.75rem]" />
      <h1 className="sr-only">Configuration indisponible</h1>
      <ErrorState
        title="Application indisponible"
        description="La configuration de l'application n'a pas pu être chargée. Réessayez dans un instant ; si le problème continue, prévenez le bureau."
        onRetry={() => window.location.reload()}
      />
    </main>
  );
}

/** Rien de connu sur ce téléphone et pas de réseau (13/12/2026, iPhone en mode avion). */
export function HorsReseauScreen() {
  return (
    <main id="main" className="mx-auto flex min-h-svh max-w-md flex-col justify-center gap-8 px-6 py-12">
      <Logo className="self-center text-[2.75rem]" />
      <ErrorState
        title="Pas de réseau"
        description="Ouvrez l'application une première fois avec du réseau."
        onRetry={() => window.location.reload()}
      />
    </main>
  );
}
