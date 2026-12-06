import { Logo } from "@/components/app/logo";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { ModeSwitch } from "./mode-switch";

/** En-tête : bouton du menu latéral (ordinateur) ; logo et bascule Chauffeur / Bureau (mobile). */
export function TopBar() {
  return (
    <header className="sticky top-0 z-[var(--z-sticky,30)] flex h-14 shrink-0 items-center gap-2 border-b bg-background/95 px-3 pt-[env(safe-area-inset-top)] backdrop-blur md:px-4">
      <div className="hidden md:block">
        <SidebarTrigger aria-label="Afficher ou masquer le menu" />
      </div>
      <Logo className="text-2xl md:hidden" />
      <div className="ml-auto flex items-center gap-2">
        {/* Mobile : bascule Chauffeur / Bureau en haut à droite (ordinateur : menu de gauche). */}
        <ModeSwitch className="md:hidden" />
      </div>
    </header>
  );
}
