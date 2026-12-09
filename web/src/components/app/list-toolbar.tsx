/**
 * BARRE D'OUTILS DE LISTE (brique unique, Manu 09/12/2026) : case « tout cocher » à
 * gauche, champ de recherche toujours visible au milieu, actions à droite (icône
 * rouge pour annuler, action en texte orange « Signer 4 »). Tient sur une ligne à
 * 360 px. Modèle de toutes les listes (lettres, puis listes du bureau).
 *
 * INTERRUPTEURS D'ÉTAT : boutons à bascule indépendants (aria-pressed), orange et
 * semi-gras quand l'état est affiché, gris sinon, sans pastille ni cadre.
 */
import { Search, X, type LucideIcon } from "lucide-react";
import { useRef, type MouseEvent, type ReactNode } from "react";
import { IconAction } from "@/components/app/icon-action";
import { SearchForm, searchInputProps } from "@/components/app/search-field";
import { cn } from "@/lib/utils";

/** `search` : champ de recherche (ou, sans recherche, un court texte d'état : planning). */
/**
 * Toute la barre, hors case, poubelle et « Signer », place le curseur dans le champ (Manu
 * 09/12/2026 : « rendre cliquable toute la barre hors signer et poubelle pour atterrir dans le
 * champ »). Pointeur seulement : le clavier et le lecteur d'écran passent toujours par le champ
 * lui-même (même libellé, même ordre de tabulation, aucun rôle bouton ajouté).
 */
function versLeChamp(e: MouseEvent<HTMLDivElement>) {
  const cible = e.target as Element;
  if (cible.closest("button, a, input, select, textarea, label, [role=checkbox]")) return;
  const champ = e.currentTarget.querySelector<HTMLInputElement>("input[type=search]");
  if (!champ) return;
  champ.focus();
  const fin = champ.value.length;
  champ.setSelectionRange?.(fin, fin);
}

export function ListToolbar({ label, selectAll, search, actions, className }: { label: string; selectAll?: ReactNode; search: ReactNode; actions?: ReactNode; className?: string }) {
  return (
    // L'anneau de focus est porté par la BARRE entière : le champ de recherche s'y fond.
    <div
      role="region"
      aria-label={label}
      onClick={versLeChamp}
      className={cn(
        "flex min-h-14 items-center gap-1 rounded-xl border bg-card py-1 pr-1 pl-3 has-[input[type=search]]:cursor-text",
        "has-[input[type=search]:focus-visible]:ring-1 has-[input[type=search]:focus-visible]:ring-[color:var(--focus-ring)]",
        className,
      )}
    >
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
      <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground" />
      <input
        ref={input}
        {...searchInputProps(name)}
        aria-label={label}
        placeholder={placeholder}
        // Fondu dans la barre (Manu 09/12/2026 : « on ne peut pas le fondre dans la barre ? pourquoi
        // le griser ? ») : ni cadre ni fond propres ; la barre porte le cadre et l'anneau de focus.
        className={cn(
          "h-12 w-full min-w-0 border-0 bg-transparent pl-10 text-[length:var(--fs-body)] text-foreground outline-none placeholder:text-muted-foreground",
          "pointer-coarse:text-[16px] [&::-webkit-search-cancel-button]:hidden",
          value ? "pr-12" : "pr-2",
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

export function StateToggles<T extends string>({ label, items, actifs, onBasculer, className }: { label: string; items: Array<{ id: T; label: string; icon?: LucideIcon; busy?: boolean }>; actifs: T[]; onBasculer: (id: T) => void; className?: string }) {
  return (
    <div role="group" aria-label={label} className={cn("flex items-center", className)}>
      {items.map((it) => {
        const on = actifs.includes(it.id);
        return (
          <button
            key={it.id}
            type="button"
            aria-pressed={on}
            aria-busy={it.busy || undefined}
            onClick={() => onBasculer(it.id)}
            className={cn(
              "inline-flex min-h-12 items-center gap-2 rounded-lg px-3 [&_svg]:size-5 text-[length:var(--fs-body)] outline-none max-[379px]:px-2",
              "focus-visible:ring-1 focus-visible:ring-[color:var(--focus-ring)]",
              on ? "font-semibold text-[color:var(--brand-outline)]" : "font-medium text-muted-foreground hover:text-foreground",
            )}
          >
            {it.icon && <it.icon aria-hidden="true" className={it.busy ? "animate-pulse" : undefined} />}
            {it.label}
          </button>
        );
      })}
    </div>
  );
}
