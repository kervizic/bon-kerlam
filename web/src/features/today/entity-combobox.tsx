/**
 * Combobox de référentiel (camion, client, contact) : Combobox @fluid avec
 * recherche sans accents sur un texte dédié (raison sociale + alias pour un
 * client). Remplace front/assets/combobox.js. Valeur "" = aucun choix.
 */
import { Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxList } from "@/components/ui/combobox";
import { EllipsisVertical, Pencil, Plus } from "lucide-react";
import { useRef } from "react";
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
  /** Entrée toujours visible en bas de liste (« Nouveau contact ») : ouvre `onCreate`. */
  newLabel?: string;
  /** Liste vide (ex. client sans contact) : phrase affichée à la place. */
  emptyListText?: string;
  /** Fiche concernée par le menu « ⋮ » (« le contact », « le client »). */
  entityName?: string;
}

/** Valeurs réservées : entrée de création et phrase de liste vide. */
const NEW_VALUE = "\u0000nouveau";
const EMPTY_VALUE = "\u0000vide";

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
  newLabel,
  emptyListText,
  entityName = "la fiche",
}: EntityComboboxProps) {
  const ordered = recents ? orderWithRecents(options, getRecents(recents)) : options;
  // Création VISIBLE (Manu ne voyait pas le menu « ⋮ ») : une entrée « + Nouveau … »
  // en bas de liste, et la phrase de liste vide en tête ; seulement sans saisie
  // (en saisie, le Combobox propose déjà « Créer « texte » »).
  const typed = useRef("");
  const items: EntityOption[] = [
    ...(options.length === 0 && emptyListText ? [{ value: EMPTY_VALUE, label: emptyListText }] : []),
    ...ordered,
    ...(onCreate && newLabel ? [{ value: NEW_VALUE, label: newLabel }] : []),
  ];
  const searchOf = new Map(options.map((o) => [o.value, normalizeText(o.search ?? o.label)]));
  const box = (
    <Combobox
      items={items}
      value={value}
      onValueChange={(v) => {
        const value = typeof v === "string" ? v : "";
        if (value === EMPTY_VALUE) return;
        if (value === NEW_VALUE) {
          onCreate?.(typed.current.trim());
          return;
        }
        if (recents && value) pushRecent(recents, value);
        onChange(value);
      }}
      disabled={disabled}
      filter={(item, q) => {
        const key = typeof item === "string" ? item : item.value;
        if (key === NEW_VALUE || key === EMPTY_VALUE) return normalizeText(q) === "";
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
        onInput={(e) => {
          typed.current = e.currentTarget.value;
        }}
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
            if (o.value === NEW_VALUE)
              return (
                <ComboboxItem key={o.value} value={o.value} icon={Plus} className="font-medium text-brand-text">
                  {o.label}
                </ComboboxItem>
              );
            if (o.value === EMPTY_VALUE)
              return (
                <ComboboxItem key={o.value} value={o.value} disabled className="text-muted-foreground italic">
                  {o.label}
                </ComboboxItem>
              );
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
            <Button variant="ghost" size="icon" aria-label={`Actions sur ${entityName}`} title={`Actions sur ${entityName}`}>
              <EllipsisVertical />
            </Button>
          }
        />
        <DropdownContent align="end">
          <MenuItem index={0} icon={Pencil} label={`Modifier ${entityName}`} onSelect={onEdit} />
        </DropdownContent>
      </DropdownMenu>
    </div>
  );
}
