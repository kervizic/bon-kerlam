import { useEffect } from "react";
import { outbox } from "@/lib/offline/sync";
import { linePhotos } from "@/features/photos/line-photos-store";
import { partagesStore } from "@/features/documents/partages-store";
import { docsStore } from "@/features/documents/docs-store";
import { useProfile } from "../session";
import { Outlet } from "react-router";
import { Sommaire, useSommaire } from "@/components/app/page-section";
import { ViewModeProvider, useViewMode } from "../view-mode";
import { BottomBar } from "./bottom-bar";
import { TopBar } from "./top-bar";
import { useSoftKeyboardFlag } from "@/lib/soft-keyboard";

/** Sous ce seuil (px) : barre du bas ; au-dessus : menus dans la barre du haut. */
export const MOBILE_BREAKPOINT = 768;

export function AppShell() {
  // Clavier logiciel ouvert (mobile) : barres fixes du bas masquées (lib/soft-keyboard).
  useSoftKeyboardFlag(`(max-width: ${MOBILE_BREAKPOINT - 0.02}px)`);
  // File d'écritures hors ligne : rejeu au retour du réseau et toutes les 30 s.
  useEffect(() => outbox.start(), []);
  // File des photos (port de front/ linePhotos.init) : envoi des photos en attente.
  useEffect(() => linePhotos.start(), []);
  // Cache hors ligne des documents personnels, préchargé 1,5 s après l'ouverture de session.
  const profile = useProfile();
  useEffect(() => {
    if (!profile) return;
    const t = setTimeout(() => {
      docsStore.setContext(profile.email, profile.id ?? null);
      void docsStore.load();
      // 0052 : documents d'entreprise et de clients, eux aussi lisibles hors réseau.
      // Originaux en cache pour la consultation hors réseau du chauffeur ; bureau : miniatures.
      void partagesStore.load({ originaux: profile.roles.includes("chauffeur") });
    }, 1500);
    return () => clearTimeout(t);
  }, [profile]);

  return (
    <ViewModeProvider>
      <a
        href="#main"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById("main")?.focus();
        }}
        className="sr-only z-[var(--z-tooltip,70)] rounded-md bg-brand px-3 py-2 text-brand-foreground focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Aller au contenu
      </a>
      <div className="flex min-h-svh flex-col">
        <TopBar />
        <div className="mx-auto flex w-full max-w-[90rem] flex-1 gap-6 px-4 md:px-8">
          <BandeauSommaire />
          <main id="main" tabIndex={-1} className="min-w-0 flex-1 pt-6 pb-[calc(var(--bottom-bar-h)+1.5rem)] outline-none md:pb-10">
            <div className="mx-auto w-full max-w-6xl">
              <Outlet />
            </div>
          </main>
        </div>
        <BottomBar />
      </div>
    </ViewModeProvider>
  );
}

/**
 * Bandeau de gauche (ordinateur, vue bureau, Manu 09/12/2026) : sommaire à ancres des sections de
 * la page affichée. Rien en vue chauffeur, rien sur téléphone, rien sur une page sans sections.
 */
function BandeauSommaire() {
  const { mode } = useViewMode();
  const { entrees } = useSommaire();
  if (mode !== "bureau" || !entrees.length) return null;
  return (
    <aside aria-label="Sections de la page" className="hidden w-56 shrink-0 md:block">
      <div className="sticky top-[calc(3.5rem+env(safe-area-inset-top)+1.5rem)] pt-6">
        <Sommaire />
      </div>
    </aside>
  );
}
