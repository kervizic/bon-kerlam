/**
 * Installation de l'appli (port simplifié de front/assets/install.js) : invite
 * native (beforeinstallprompt) quand elle existe, sinon lien vers le guide
 * /installer/ ; masqué si l'appli tourne déjà installée (standalone).
 */
import { Download } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
}

let deferred: BeforeInstallPromptEvent | null = null;
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as BeforeInstallPromptEvent;
  });
}

export function isStandalone(): boolean {
  return (
    (typeof window.matchMedia === "function" && window.matchMedia("(display-mode: standalone)").matches) ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function InstallButton() {
  const [installed, setInstalled] = useState(isStandalone);
  const [native, setNative] = useState(deferred !== null);

  useEffect(() => {
    const onPrompt = () => setNative(true);
    const onInstalled = () => setInstalled(true);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (installed) return null;
  return (
    <section aria-labelledby="reglages-installer" className="flex flex-col gap-3 rounded-xl border bg-card p-4 md:p-5">
      <div>
        <h2 id="reglages-installer" className="text-base font-semibold">
          Installer l'appli
        </h2>
        <p className="mt-0.5 text-sm text-muted-foreground">Une icône sur l'écran d'accueil, plein écran, utilisable sans réseau.</p>
      </div>
      {native && deferred ? (
        <Button
          variant="secondary"
          leadingIcon={Download}
          className="self-start"
          onClick={() => {
            void deferred?.prompt();
            deferred = null;
            setNative(false);
          }}
        >
          Installer l'appli
        </Button>
      ) : (
        <Button variant="secondary" leadingIcon={Download} className="self-start" asChild>
          <a href="/installer/">Comment installer</a>
        </Button>
      )}
    </section>
  );
}
