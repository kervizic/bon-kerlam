/**
 * ÉTIQUETTE D'ÉTAT (brique unique, uniformisation visible du 09/12/2026) : valide, à
 * compléter, périmé, signée, annulée… Texte 14 px, sans fond ni cadre (Manu : pas de
 * pastille) ; couleur selon le ton, précédée d'un point de la même couleur dès que
 * l'état demande l'attention (deux repères, jamais la couleur seule).
 */
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type TonEtiquette = "neutre" | "ok" | "attention" | "alerte";

const TON: Record<TonEtiquette, string> = {
  neutre: "text-muted-foreground",
  ok: "text-status-ok",
  attention: "text-status-soon",
  alerte: "text-status-expired",
};

export function Etiquette({ ton = "neutre", title, className, children }: { ton?: TonEtiquette; title?: string; className?: string; children: ReactNode }) {
  return (
    <span title={title} data-etiquette={ton} className={cn("inline-flex items-center gap-1.5 text-sm font-medium tabular-nums", TON[ton], className)}>
      {ton !== "neutre" && <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-current" />}
      {children}
    </span>
  );
}
