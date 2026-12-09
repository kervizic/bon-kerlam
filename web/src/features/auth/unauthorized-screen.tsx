import { SecondaryButton } from "@/components/app/secondary-button";
/** « Accès non autorisé » (front/index.html #screen-unauthorized). */
import { LogOut, ShieldAlert } from "lucide-react";
import { Logo } from "@/components/app/logo";
import { useSession } from "@/app/session";
import { TYPO } from "@/lib/typo";

export function UnauthorizedScreen() {
  const { email, logout } = useSession();
  return (
    <main id="main" className="mx-auto flex min-h-svh max-w-sm flex-col justify-center gap-8 px-6 py-12">
      <Logo className="self-center text-[2.75rem]" />
      <div className="flex flex-col items-center gap-3 rounded-xl border bg-card p-6 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-status-expired-bg text-status-expired" aria-hidden="true">
          <ShieldAlert className="size-6" strokeWidth={1.75} />
        </span>
        <h1 className={TYPO.titrePage}>Accès non autorisé</h1>
        <p className="text-sm text-muted-foreground">
          Votre compte n'est pas (encore) activé pour les lettres de voiture KERLAM. Contactez le bureau.
        </p>
        {email && <p className="text-sm font-medium break-all">{email}</p>}
        <SecondaryButton leadingIcon={LogOut} className="mt-2 w-full" onClick={() => void logout()}>
          Se déconnecter
        </SecondaryButton>
      </div>
    </main>
  );
}
