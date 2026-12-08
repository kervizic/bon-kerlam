/**
 * Champ de formulaire KERLAM : libellé AU-DESSUS du contrôle (décision Manu,
 * mobile d'abord), aide sous le champ, infobulle ⓘ optionnelle et état
 * « manquant » en rouge (règle de front/ : les champs requis non remplis sont
 * signalés, la saisie n'est bloquée qu'à la signature, cf. completeness).
 *
 * Le contrôle est rendu par une fonction qui reçoit `id`, `aria-invalid` et
 * `aria-required` : fonctionne avec Input, Textarea, un <select> ou un
 * `<input type="date|time">` natif (habillé par `nativeControlClass`).
 */
import { useId, type ReactNode } from "react";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { fontWeights } from "@/lib/font-weight";
import { cn } from "@/lib/utils";
import { InfoPopover } from "./info-popover";

export interface FormFieldControlProps {
  id: string;
  "aria-invalid": true | undefined;
  "aria-required": true | undefined;
}

export interface FormFieldProps {
  label: string;
  /** Rend le contrôle avec les attributs d'accessibilité du champ. */
  children: (props: FormFieldControlProps) => ReactNode;
  /** Texte d'aide permanent sous le champ. */
  help?: ReactNode;
  /** Contenu de l'infobulle ⓘ à côté du libellé. */
  info?: ReactNode;
  /** Action discrète à droite du libellé (ex. « Modifier » la fiche choisie). */
  action?: ReactNode;
  /** Champ requis et vide : libellé, bordure et message en rouge. */
  missing?: boolean;
  /** Message affiché quand `missing` (défaut : « À compléter »). */
  missingText?: string;
  required?: boolean;
  className?: string;
  id?: string;
}

export const DEFAULT_MISSING_TEXT = "À compléter";

/** Habillage d'un contrôle natif (date, heure, select) aligné sur l'Input @fluid. */
export const nativeControlClass = cn(
  "h-12 w-full min-w-0 rounded-lg border border-field-border bg-transparent px-3 text-[length:var(--fs-body,13px)] text-foreground",
  "transition-[border-color,background-color] duration-80 hover:bg-hover outline-none",
  "focus:border-foreground/40 focus-visible:ring-1 focus-visible:ring-[color:var(--focus-ring)]",
  "aria-invalid:border-destructive/50 disabled:opacity-50",
  // 16 px au toucher : iOS Safari ne zoome pas sur le champ (règle @fluid / front/).
  "pointer-coarse:text-[16px]",
);

export function FormField({
  label,
  children,
  help,
  info,
  action,
  missing = false,
  missingText = DEFAULT_MISSING_TEXT,
  required = false,
  className,
  id,
}: FormFieldProps) {
  const autoId = useId();
  const controlId = id ?? autoId;
  return (
    <Field data-invalid={missing || undefined} className={className}>
      <div className="flex items-center gap-1.5">
        {/* Libellé fort (graisse 550, couleur du texte) : repérable d'un coup d'œil en plein soleil. */}
        <FieldLabel htmlFor={controlId} className="text-foreground" style={{ fontVariationSettings: fontWeights.semibold }}>
          {label}
        </FieldLabel>
        {info && <InfoPopover label={label}>{info}</InfoPopover>}
        {action && <span className="-my-3 ml-auto">{action}</span>}
      </div>
      {children({
        id: controlId,
        "aria-invalid": missing || undefined,
        "aria-required": required || undefined,
      })}
      {missing && (
        <FieldDescription data-missing="true" className="text-destructive">
          {missingText}
        </FieldDescription>
      )}
      {help && <FieldDescription>{help}</FieldDescription>}
    </Field>
  );
}
