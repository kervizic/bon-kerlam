/**
 * Infobulle ⓘ (décision Manu : Popover shadcn, pas Tooltip). S'ouvre au toucher
 * comme au clic et au clavier (Entrée / Espace), se ferme par Échap ou un toucher
 * ailleurs. Remplace les `data-tip` de front/assets/tooltips.js.
 */
import { Info } from "lucide-react";
import type { ReactNode } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export interface InfoPopoverProps {
  /** Sujet de l'aide, lu par les lecteurs d'écran : « Aide : <label> ». */
  label: string;
  children: ReactNode;
  className?: string;
  side?: "top" | "bottom" | "left" | "right";
}

export function InfoPopover({ label, children, className, side = "top" }: InfoPopoverProps) {
  return (
    <Popover>
      <PopoverTrigger
        type="button"
        aria-label={`Aide : ${label}`}
        data-hit-area="48"
        className={cn(
          // Icône d'action à 24 px (uniformisation 09/12/2026) ; cible de 48 × 48 par un
          // pseudo-élément (24 + 2 × 12), sans décaler la ligne.
          "relative inline-flex size-6 shrink-0 items-center justify-center rounded-full text-muted-foreground",
          "after:absolute after:-inset-3 after:content-['']",
          "hover:text-foreground data-[state=open]:text-foreground",
          "focus-visible:ring-1 focus-visible:ring-[color:var(--focus-ring)] outline-none",
          className,
        )}
      >
        <Info className="size-6" strokeWidth={1.75} aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent side={side} className="max-w-72 text-sm">
        {children}
      </PopoverContent>
    </Popover>
  );
}
