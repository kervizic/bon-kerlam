import { Building2, Truck } from "lucide-react";
import { Tabs, TabsItem } from "@/components/ui/tabs";
import type { ViewMode } from "../routes";
import { useViewMode } from "../view-mode";

const MODES: ViewMode[] = ["chauffeur", "bureau"];

/**
 * Bascule Chauffeur | Bureau (comptes ayant accès aux deux espaces). Même
 * comportement que la barre du bas : l'espace actif montre icône + texte, l'autre
 * l'icône seule (nom accessible conservé) ; glissement animé des onglets @fluid
 * (prefers-reduced-motion respecté par MotionConfig). En haut à droite, téléphone et ordinateur.
 */
export function ModeSwitch({ className, onSwitched }: { className?: string; onSwitched?: () => void }) {
  const { mode, canSwitch, switchMode } = useViewMode();
  if (!canSwitch) return null;
  return (
    <Tabs
      activeLabel
      data-mode-switch=""
      aria-label="Changer de vue"
      className={className}
      selectedIndex={MODES.indexOf(mode)}
      onSelect={(i) => {
        const next = MODES[i];
        if (!next || next === mode) return;
        switchMode(next);
        onSwitched?.();
      }}
    >
      <TabsItem index={0} icon={Truck} label="Chauffeur" />
      <TabsItem index={1} icon={Building2} label="Bureau" />
    </Tabs>
  );
}
