/**
 * Combobox de référentiel (camion, client, contact) : Combobox @fluid avec
 * recherche sans accents sur un texte dédié (raison sociale + alias pour un
 * client). Remplace front/assets/combobox.js. Valeur "" = aucun choix.
 */
import { IconAction } from "@/components/app/icon-action";
import { Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxList } from "@/components/ui/combobox";
import { Check, EllipsisVertical, Pencil } from "lucide-react";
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
  /** Sélection multiple composée (projets) : valeurs déjà ajoutées, cochées dans la liste. */
  marked?: ReadonlySet<string>;
  /** Liste vide (ex. client sans contact) : phrase affichée à la place. */
  emptyListText?: string;
  /** Fiche concernée par le menu « ⋮ » (« le contact », « le client »). */
  entityName?: string;
  /** « Les plus utilisés » (compteurs 0050, au plus 5) : en tête, avant les récents et l'ordre alphabétique. */
  priorite?: readonly string[];
}

/** Valeur réservée : phrase de liste vide. */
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
  marked,
  emptyListText,
  entityName = "la fiche",
  priorite,
}: EntityComboboxProps) {
  const base = recents ? orderWithRecents(options, getRecents(recents)) : options;
  const enTete = (priorite ?? []).map((v) => base.find((o) => o.value === v)).filter((o): o is EntityOption => !!o);
  const ordered = enTete.length ? [...enTete, ...base.filter((o) => !enTete.includes(o))] : base;
  // Liste vide (ex. client sans contact) : une phrase à la place, sans saisie ;
  // en saisie, le Combobox propose « Créer « texte » » (création d'origine).
  const items: EntityOption[] = [...(options.length === 0 && emptyListText ? [{ value: EMPTY_VALUE, label: emptyListText }] : []), ...ordered];
  const searchOf = new Map(options.map((o) => [o.value, normalizeText(o.search ?? o.label)]));
  const box = (
    <Combobox
      items={items}
      value={value}
      onValueChange={(v) => {
        const value = typeof v === "string" ? v : "";
        if (value === EMPTY_VALUE) return;
        if (recents && value) pushRecent(recents, value);
        onChange(value);
      }}
      disabled={disabled}
      filter={(item, q) => {
        const key = typeof item === "string" ? item : item.value;
        if (key === EMPTY_VALUE) return normalizeText(q) === "";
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
            if (o.value === EMPTY_VALUE)
              return (
                <ComboboxItem key={o.value} value={o.value} disabled className="text-muted-foreground italic">
                  {o.label}
                </ComboboxItem>
              );
            const on = marked?.has(o.value);
            return (
              <ComboboxItem key={o.value} value={o.value}>
                <span className="flex w-full min-w-0 items-center gap-2">
                  <span className="min-w-0 flex-1 truncate">{o.label}</span>
                  {on && (
                    <>
                      <Check className="size-4 shrink-0 text-brand-text" aria-hidden="true" />
                      <span className="sr-only">, ajouté (toucher pour retirer)</span>
                    </>
                  )}
                </span>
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
            <IconAction icon={EllipsisVertical} label={`Actions sur ${entityName}`} />
          }
        />
        <DropdownContent align="end">
          <MenuItem index={0} icon={Pencil} label={`Modifier ${entityName}`} onSelect={onEdit} />
        </DropdownContent>
      </DropdownMenu>
    </div>
  );
}
