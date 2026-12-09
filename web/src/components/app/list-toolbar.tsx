/**
 * BARRE D'OUTILS DE LISTE (brique unique, Manu 09/12/2026) : case « tout cocher » à
 * gauche, champ de recherche toujours visible au milieu, actions à droite (icône
 * rouge pour annuler, action en texte orange « Signer 4 »). Tient sur une ligne à
 * 360 px. Modèle de toutes les listes (lettres, puis listes du bureau).
 *
 * INTERRUPTEURS D'ÉTAT : boutons à bascule indépendants (aria-pressed), orange et
 * semi-gras quand l'état est affiché, gris sinon, sans pastille ni cadre.
 */
import { Search, X } from "lucide-react";
import { useRef, type ReactNode } from "react";
import { IconAction } from "@/components/app/icon-action";
import { SearchForm, searchInputProps } from "@/components/app/search-field";
import { cn } from "@/lib/utils";

export function ListToolbar({ label, selectAll, search, actions, className }: { label: string; selectAll?: ReactNode; search: ReactNode; actions?: ReactNode; className?: string }) {
  return (
    <div role="region" aria-label={label} className={cn("flex min-h-14 items-center gap-1 rounded-xl border bg-card py-1 pr-1 pl-3", className)}>
      {selectAll && <span className="flex shrink-0 items-center pr-1">{selectAll}</span>}
      <div className="min-w-0 flex-1">{search}</div>
      {actions && <span className="flex shrink-0 items-center">{actions}</span>}
    </div>
  );
}

/** Champ de recherche de liste : toujours visible, loupe devant, croix pour vider. */
export function ListSearch({ value, onChange, label, placeholder = "Rechercher…", name = "liste" }: { value: string; onChange: (v: string) => void; label: string; placeholder?: string; name?: string }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <SearchForm className="relative min-w-0">
      <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-2.5 size-5 -translate-y-1/2 text-muted-foreground" />
      <input
        ref={input}
        {...searchInputProps(name)}
        aria-label={label}
        placeholder={placeholder}
        className={cn(
          "h-12 w-full min-w-0 rounded-lg bg-muted/60 pl-9 text-[length:var(--fs-body)] text-foreground outline-none placeholder:text-muted-foreground",
          "focus-visible:ring-1 focus-visible:ring-[color:var(--focus-ring)] pointer-coarse:text-[16px] [&::-webkit-search-cancel-button]:hidden",
          value ? "pr-12" : "pr-3",
        )}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {value && (
        <span className="absolute top-1/2 right-0 -translate-y-1/2">
          <IconAction icon={X} label="Effacer la recherche" onClick={() => (onChange(""), input.current?.focus())} />
        </span>
      )}
    </SearchForm>
  );
}

export function StateToggles<T extends string>({ label, items, actifs, onBasculer, className }: { label: string; items: Array<{ id: T; label: string }>; actifs: T[]; onBasculer: (id: T) => void; className?: string }) {
  return (
    <div role="group" aria-label={label} className={cn("flex items-center", className)}>
      {items.map((it) => {
        const on = actifs.includes(it.id);
        return (
          <button
            key={it.id}
            type="button"
            aria-pressed={on}
            onClick={() => onBasculer(it.id)}
            className={cn(
              "min-h-12 rounded-lg px-3 text-[length:var(--fs-body)] outline-none max-[379px]:px-2",
              "focus-visible:ring-1 focus-visible:ring-[color:var(--focus-ring)]",
              on ? "font-semibold text-[color:var(--brand-outline)]" : "font-medium text-muted-foreground hover:text-foreground",
            )}
          >
            {it.label}
          </button>
        );
      })}
    </div>
  );
}
