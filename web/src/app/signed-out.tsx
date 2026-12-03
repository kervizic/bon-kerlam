import { LogIn } from "lucide-react";
import { Logo } from "@/components/app/logo";
import { EmptyState } from "@/components/app/page-state";

/**
 * Hors mode démo, sans session : écran d'attente. La connexion (clé d'accès /
 * Face ID, puis code par mail, puis Google) est reconstruite à l'étape 2.
 */
export function SignedOut() {
  return (
    <main id="main" className="mx-auto flex min-h-svh max-w-md flex-col justify-center gap-8 px-6 py-12">
      <Logo className="self-center text-4xl" />
      <h1 className="sr-only">Connexion</h1>
      <EmptyState
        icon={LogIn}
        title="Connexion bientôt disponible"
        description={
          <>
            Cette version de test n'a pas encore d'écran de connexion. Ajoutez <code>?demo=1</code> à
            l'adresse pour parcourir l'application avec des données fictives.
          </>
        }
      />
    </main>
  );
}
