/**
 * FILTRE À CHOIX MULTIPLES (brique unique, Manu 10/12/2026 : « une liste déroulante comme le
 * filtre de KERTEC avec la possibilité de sélectionner plusieurs items »). Principe repris du
 * filtre de la carte KERTEC : un contrôle qui résume la sélection, une liste de cases appliquées
 * aussitôt, sans bouton « Valider ». Ici : le champ a l'apparence d'une liste déroulante de
 * l'appli (même boîte que les champs, chevron) et ouvre le panneau commun (tiroir sur
 * téléphone, fenêtre sur ordinateur). Au moins un choix reste coché (la dernière case est
 * inactive). Le champ fermé dit ce qui est affiché : « À signer », « À signer, Signées »,
 * « Toutes ».
 */
import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { nativeControlClass } from "@/components/app/form-field";
import { Sheet } from "@/components/app/sheet";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";

export interface FiltreOption<T extends string> {
  id: T;
  label: string;
}

/** Texte du champ fermé : les choix cochés dans l'ordre de la liste, ou « Toutes ». */
export function resumeFiltre<T extends string>(options: readonly FiltreOption<T>[], choisis: readonly T[], tous = "Toutes"): string {
  const labels = options.filter((o) => choisis.includes(o.id)).map((o) => o.label);
  return labels.length === options.length ? tous : labels.join(", ");
}

export function MultiFiltre<T extends string>({
  label,
  options,
  choisis,
  onChange,
  tous = "Toutes",
  className,
}: {
  /** Nom du filtre (titre du panneau, nom accessible du champ). */
  label: string;
  options: readonly FiltreOption<T>[];
  choisis: readonly T[];
  onChange: (next: T[]) => void;
  tous?: string;
  className?: string;
}) {
  const [ouvert, setOuvert] = useState(false);
  const resume = resumeFiltre(options, choisis, tous);
  const basculer = (id: T) => {
    const on = choisis.includes(id);
    if (on && choisis.length === 1) return; // au moins un choix
    onChange(options.map((o) => o.id).filter((x) => (x === id ? !on : choisis.includes(x))));
  };
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={ouvert}
        aria-label={`${label} : ${resume}`}
        onClick={() => setOuvert(true)}
        className={cn(nativeControlClass, "flex w-auto min-w-0 max-w-full items-center justify-between gap-2 text-left", className)}
      >
        <span className="min-w-0 truncate">{resume}</span>
        <ChevronDown aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
      </button>
      <Sheet open={ouvert} onOpenChange={setOuvert} title={label}>
        <ul role="group" aria-label={label} className="flex flex-col pb-2">
          {options.map((o) => {
            const on = choisis.includes(o.id);
            const seul = on && choisis.length === 1;
            return (
              <li key={o.id}>
                <label className="flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-lg px-1 text-[length:var(--fs-body)]">
                  <Checkbox checked={on} disabled={seul} onCheckedChange={() => basculer(o.id)} />
                  <span>{o.label}</span>
                </label>
              </li>
            );
          })}
        </ul>
      </Sheet>
    </>
  );
}
