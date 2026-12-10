import { useCallback, useEffect, useState } from "react";
import { outbox } from "@/lib/offline/sync";
import { linePhotos } from "@/features/photos/line-photos-store";
import { partagesStore } from "@/features/documents/partages-store";
import { docsStore } from "@/features/documents/docs-store";
import { useProfile } from "../session";
import { Outlet } from "react-router";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { readStorage, writeStorage } from "@/lib/safe-storage";
import { STORAGE } from "@/lib/storage-keys";
import { ViewModeProvider } from "../view-mode";
import { AppSidebar } from "./app-sidebar";
import { BottomBar } from "./bottom-bar";
import { TopBar } from "./top-bar";
import { useSoftKeyboardFlag } from "@/lib/soft-keyboard";

/** Sous ce seuil (px) : barre du bas + menu en tiroir ; au-dessus : menu latéral. */
export const MOBILE_BREAKPOINT = 768;

export function AppShell() {
  // Menu latéral ouvert / replié, mémorisé localement (au lieu du cookie
  // `sidebar_state` de @fluid, qui ne suivrait pas le préfixe de stockage).
  const [open, setOpen] = useState(() => readStorage(STORAGE.local.sidebarOpen) !== "0");
  const onOpenChange = useCallback((next: boolean) => {
    setOpen(next);
    writeStorage(STORAGE.local.sidebarOpen, next ? "1" : "0");
  }, []);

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
      void partagesStore.load();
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
      <SidebarProvider open={open} onOpenChange={onOpenChange} persist={false} mobileBreakpoint={MOBILE_BREAKPOINT}>
        <AppSidebar />
        <SidebarInset id="main" tabIndex={-1} className="min-h-svh outline-none">
          <TopBar />
          <div className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-[calc(var(--bottom-bar-h)+1.5rem)] md:px-8 md:pb-10">
            <Outlet />
          </div>
        </SidebarInset>
        <BottomBar />
      </SidebarProvider>
    </ViewModeProvider>
  );
}
