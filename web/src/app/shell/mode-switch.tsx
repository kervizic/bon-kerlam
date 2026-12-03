import { Building2, Truck } from "lucide-react";
import { useSidebar } from "@/components/ui/sidebar";
import { Tabs, TabsItem } from "@/components/ui/tabs";
import type { ViewMode } from "../routes";
import { useViewMode } from "../view-mode";

const MODES: ViewMode[] = ["chauffeur", "bureau"];

/** Sélecteur de vue Chauffeur | Bureau (rôles bureau uniquement). */
export function ModeSwitch({ className, onSwitched }: { className?: string; onSwitched?: () => void }) {
  const { mode, canSwitch, switchMode } = useViewMode();
  const { isMobile, setOpenMobile } = useSidebar();
  if (!canSwitch) return null;
  return (
    <Tabs
      aria-label="Changer de vue"
      className={className}
      selectedIndex={MODES.indexOf(mode)}
      onSelect={(i) => {
        const next = MODES[i];
        if (!next || next === mode) return;
        switchMode(next);
        if (isMobile) setOpenMobile(false);
        onSwitched?.();
      }}
    >
      <TabsItem index={0} icon={Truck} label="Chauffeur" />
      <TabsItem index={1} icon={Building2} label="Bureau" />
    </Tabs>
  );
}
