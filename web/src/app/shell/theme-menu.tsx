import { Monitor, Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownContent, DropdownMenu, DropdownTrigger } from "@/components/ui/dropdown";
import { MenuItem } from "@/components/ui/menu-item";
import { THEME_OPTIONS, useTheme } from "@/lib/theme";

const ICONS = { auto: Monitor, clair: Sun, sombre: Moon } as const;

/**
 * Choix du thème Auto / Clair / Sombre. Provisoire dans la coquille : le réglage
 * rejoindra l'écran Réglages à l'étape 2 (même mécanisme, même stockage).
 */
export function ThemeMenu() {
  const { preference, setPreference } = useTheme();
  const checkedIndex = THEME_OPTIONS.findIndex((o) => o.value === preference);
  const current = THEME_OPTIONS[checkedIndex] ?? THEME_OPTIONS[0]!;
  return (
    <DropdownMenu>
      <DropdownTrigger
        render={
          <Button variant="ghost" leadingIcon={ICONS[current.value]} className="w-full justify-start" aria-label={`Thème : ${current.label}`}>
            Thème : {current.label}
          </Button>
        }
      />
      <DropdownContent checkedIndex={checkedIndex} side="top" align="start">
        {THEME_OPTIONS.map((o, i) => (
          <MenuItem
            key={o.value}
            index={i}
            icon={ICONS[o.value]}
            label={o.label}
            checked={o.value === preference}
            onSelect={() => setPreference(o.value)}
          />
        ))}
      </DropdownContent>
    </DropdownMenu>
  );
}
