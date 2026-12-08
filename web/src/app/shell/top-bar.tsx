import { Logo } from "@/components/app/logo";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { ModeSwitch } from "./mode-switch";

/** En-tête : bouton du menu latéral (ordinateur) ; logo et bascule Chauffeur / Bureau (mobile). */
export function TopBar() {
  return (
    <header className="sticky top-0 z-[var(--z-sticky,30)] flex h-[calc(3.5rem+env(safe-area-inset-top))] shrink-0 items-center gap-2 border-b bg-surface-3 px-3 pt-[env(safe-area-inset-top)] md:px-4">
      <div className="hidden md:block">
        <SidebarTrigger aria-label="Afficher ou masquer le menu" />
      </div>
      <Logo className="text-2xl md:hidden" />
      <div className="ml-auto flex items-center gap-2">
        {/* Mobile : bascule Chauffeur / Bureau en haut à droite (ordinateur : menu de gauche).
            Manu + impeccable 08/12/2026 : plus de pastille grise, même fond que la barre,
            comme la barre du bas ; vue active = icône + libellé orange, l'autre = icône grise. */}
        <ModeSwitch className="md:hidden [&_.bg-active]:!bg-transparent [&_[role=tab][aria-selected=true]_*]:!text-[color:var(--brand-outline)] [&_[role=tab][aria-selected=true]]:font-semibold" />
      </div>
    </header>
  );
}
