/**
 * Combobox de référentiel (camion, client, contact) : Combobox @fluid avec
 * recherche sans accents sur un texte dédié (raison sociale + alias pour un
 * client). Remplace front/assets/combobox.js. Valeur "" = aucun choix.
 */
import { Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxList } from "@/components/ui/combobox";
import { normalizeText } from "./today-logic";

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
}: EntityComboboxProps) {
  const searchOf = new Map(options.map((o) => [o.value, normalizeText(o.search ?? o.label)]));
  return (
    <Combobox
      items={options}
      value={value}
      onValueChange={(v) => onChange(typeof v === "string" ? v : "")}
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
      <ComboboxInput id={id} placeholder={placeholder} aria-invalid={invalid || undefined} clearable={!disabled} />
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
}
