/**
 * Combobox de référentiel (camion, client, contact) : Combobox @fluid avec
 * recherche sans accents sur un texte dédié (raison sociale + alias pour un
 * client). Remplace front/assets/combobox.js. Valeur "" = aucun choix.
 */
import { Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxList } from "@/components/ui/combobox";
import { EllipsisVertical, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownContent, DropdownMenu, DropdownTrigger } from "@/components/ui/dropdown";
import { MenuItem } from "@/components/ui/menu-item";
import { normalizeText } from "./today-logic";
import { getRecents, orderWithRecents, pushRecent } from "./recents";

export interface EntityOption {
  value: string;
  label: string;
  /** Texte de recherche (défaut : le libellé). */
  search?: string;
}

interface EntityComboboxProps {
  id: string;
  options: EntityOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  invalid?: boolean;
  emptyText?: string;
  onCreate?: (query: string) => void;
  /** Clé des récents (recentsKey) : choix mémorisés, proposés en tête. */
  recents?: string;
  /** « Modifier la fiche » (menu d'actions, à la place du crayon de front/). */
  onEdit?: () => void;
  createLabel?: (query: string) => string;
}

export function EntityCombobox({
  id,
  options,
  value,
  onChange,
  placeholder = "Choisir ou taper…",
  disabled,
  invalid,
  emptyText = "Aucun résultat",
  onCreate,
  createLabel,
  onEdit,
  recents,
}: EntityComboboxProps) {
  const ordered = recents ? orderWithRecents(options, getRecents(recents)) : options;
  const searchOf = new Map(options.map((o) => [o.value, normalizeText(o.search ?? o.label)]));
  const box = (
    <Combobox
      items={ordered}
      value={value}
      onValueChange={(v) => {
        const value = typeof v === "string" ? v : "";
        if (recents && value) pushRecent(recents, value);
        onChange(value);
      }}
      disabled={disabled}
      filter={(item, q) => {
        const key = typeof item === "string" ? item : item.value;
        return (searchOf.get(key) ?? "").includes(normalizeText(q));
      }}
      onCreate={
        onCreate
          ? (q) => {
              onCreate(q);
            }
          : undefined
      }
      createLabel={createLabel}
    >
      {/* Recherche dans une liste, pas un champ de coordonnées : pas de saisie
          automatique iOS (cf. components/app/search-field.tsx). */}
      <ComboboxInput
        id={id}
        name={id ? `${id.replace(/_search$/, "")}_search` : undefined}
        placeholder={placeholder}
        aria-invalid={invalid || undefined}
        clearable={!disabled}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        enterKeyHint="search"
        data-1p-ignore=""
        data-lpignore="true"
        data-form-type="other"
      />
      <ComboboxContent>
        <ComboboxList>
          {(item) => {
            const o = item as EntityOption;
            return (
              <ComboboxItem key={o.value} value={o.value}>
                {o.label}
              </ComboboxItem>
            );
          }}
        </ComboboxList>
        <ComboboxEmpty>{emptyText}</ComboboxEmpty>
      </ComboboxContent>
    </Combobox>
  );
  if (!onEdit || !value || disabled) return box;
  return (
    <div className="flex items-center gap-1">
      <div className="min-w-0 flex-1">{box}</div>
      <DropdownMenu>
        <DropdownTrigger
          render={
            <Button variant="ghost" size="icon" aria-label="Actions sur la fiche">
              <EllipsisVertical />
            </Button>
          }
        />
        <DropdownContent align="end">
          <MenuItem index={0} icon={Pencil} label="Modifier la fiche" onSelect={onEdit} />
        </DropdownContent>
      </DropdownMenu>
    </div>
  );
}
