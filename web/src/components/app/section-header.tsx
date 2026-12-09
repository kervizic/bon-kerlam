/**
 * EN-TÊTE DE SECTION (brique unique, Manu 09/12/2026 : « Informations » comme « Tours ») :
 * titre de section (18 / semi-gras) hors de la carte, ⓘ d'aide facultatif, action à
 * droite sur la même ligne (« + Ajouter un tour », « Replier »…), hauteur 48 px.
 */
import type { ReactNode } from "react";
import { InfoPopover } from "@/components/app/info-popover";
import { TYPO } from "@/lib/typo";
import { cn } from "@/lib/utils";

export function SectionHeader({
  id,
  title,
  info,
  action,
  as: Titre = "h2",
  className,
}: {
  id?: string;
  title: ReactNode;
  /** Aide ⓘ : sujet (lecteurs d'écran) et texte. */
  info?: { label: string; text: ReactNode };
  action?: ReactNode;
  as?: "h2" | "h3";
  className?: string;
}) {
  return (
    <div className={cn("flex min-h-12 items-center justify-between gap-2", className)}>
      <Titre id={id} className={cn("flex items-center gap-2", TYPO.titreSection)}>
        {title}
        {info && <InfoPopover label={info.label}>{info.text}</InfoPopover>}
      </Titre>
      {action}
    </div>
  );
}
