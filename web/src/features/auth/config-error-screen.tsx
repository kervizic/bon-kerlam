/** Hors démo sans /assets/config.js : message propre au lieu d'un plantage. Pas de réseau et rien de connu : idem. */
import { BrandButton } from "@/components/app/brand-button";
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

/** Un seul écran actif par téléphone (13/12/2026) : l'appli est déjà ouverte dans un autre onglet. */
export function AutreEcranScreen({ onPrendre }: { onPrendre: () => void }) {
  return (
    <main id="main" className="mx-auto flex min-h-svh max-w-md flex-col justify-center gap-8 px-6 py-12">
      <Logo className="self-center text-[2.75rem]" />
      <div role="status" className="flex flex-col items-center gap-4 text-center">
        <h1 className="text-lg font-semibold">Application ouverte ailleurs</h1>
        <p className="text-muted-foreground">L'application est déjà ouverte dans un autre onglet ou une autre fenêtre de ce téléphone.</p>
        <BrandButton onClick={onPrendre}>Utiliser ici</BrandButton>
      </div>
    </main>
  );
}
