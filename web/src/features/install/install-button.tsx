/**
 * Bouton d'installation adaptatif (port de front/ install.js) : « Installer
 * l'appli » si l'invite native existe (et la déclenche), sinon « Comment
 * installer », « Ouvrir dans Safari » ou « Autres options » selon le cas, qui
 * ouvre la fiche d'aide. Rien si l'appli tourne déjà installée.
 */
import { Download } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { InstallHelpSheet } from "./install-help";
import { promptInstall, useInstall } from "./install-state";
import { TYPO } from "@/lib/typo";

export function InstallButton({ variant = "secondary", className }: { variant?: "secondary" | "ghost"; className?: string }) {
  const { installed, guide } = useInstall();
  const [open, setOpen] = useState(false);
  if (installed) return null;
  return (
    <>
      <Button
        variant={variant}
        leadingIcon={Download}
        className={className}
        onClick={async () => {
          if (!(await promptInstall())) setOpen(true);
        }}
      >
        {guide.buttonLabel}
      </Button>
      <InstallHelpSheet guide={guide} open={open} onClose={() => setOpen(false)} />
    </>
  );
}

/** Bloc « Installer l'application » de Réglages. */
export function InstallSection() {
  const { installed } = useInstall();
  if (installed) return null;
  return (
    <section aria-labelledby="reglages-installer" className="flex flex-col gap-3 rounded-xl border bg-card p-4 md:p-5">
      <div>
        <h2 id="reglages-installer" className={TYPO.titreSection}>
          Installer l'application
        </h2>
        <p className="mt-0.5 text-sm text-muted-foreground">Ajoutez bon.kerlam.fr à votre écran d'accueil pour un accès rapide, en plein écran.</p>
      </div>
      <InstallButton className="self-start" />
    </section>
  );
}
