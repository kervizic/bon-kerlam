/**
 * Champ enregistré à la volée (port de front/ wireAutosaveField) : texte au
 * départ du champ (blur) s'il a changé, liste / date / case au changement.
 * Pas de bouton « Enregistrer ». Échec : « Échec : <message> », valeur rétablie.
 */
import { useState } from "react";
import { FormField, nativeControlClass } from "@/components/app/form-field";
import { Checkbox } from "@/components/ui/checkbox";
import { notifyError } from "@/lib/notify";
import { trackSave } from "@/lib/sync-status";
import { cn } from "@/lib/utils";

export type FieldValue = string | number | boolean | null;

export interface FieldOption {
  value: string;
  label: string;
}

export interface AutoFieldProps {
  label: string;
  type?: "text" | "email" | "tel" | "number" | "decimal" | "date" | "select" | "checkbox" | "textarea";
  value: FieldValue | undefined;
  options?: FieldOption[];
  placeholder?: string;
  help?: string;
  missing?: boolean;
  missingText?: string;
  required?: boolean;
  disabled?: boolean;
  uppercase?: boolean;
  wide?: boolean;
  min?: number;
  onSave: (value: FieldValue) => Promise<unknown>;
}

const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Valeur saisie -> valeur enregistrée (nombres, vide = null, majuscules). */
export function parseFieldValue(type: AutoFieldProps["type"], raw: string, uppercase = false): FieldValue {
  const s = raw.trim();
  if (!s) return null;
  if (type === "number") {
    const n = parseInt(s, 10);
    return Number.isNaN(n) ? null : n;
  }
  if (type === "decimal") {
    const n = parseFloat(s.replace(",", "."));
    return Number.isNaN(n) ? null : n;
  }
  return uppercase ? s.toUpperCase() : s;
}

const show = (v: FieldValue | undefined, type: AutoFieldProps["type"]) =>
  v == null || typeof v === "boolean" ? "" : type === "decimal" ? String(v).replace(".", ",") : String(v);

export function AutoField(props: AutoFieldProps) {
  const { label, type = "text", value, options = [], placeholder, help, missing, missingText, required, disabled, uppercase, wide, min, onSave } = props;
  const [text, setText] = useState(show(value, type));
  const [checked, setChecked] = useState(value === true);
  // Valeur venue du serveur (autre fiche, rechargement) : on repart d'elle.
  const [base, setBase] = useState(value);
  if (base !== value) {
    setBase(value);
    setText(show(value, type));
    setChecked(value === true);
  }

  const save = async (next: FieldValue, rollback: () => void) => {
    try {
      await trackSave(Promise.resolve(onSave(next)));
    } catch (e) {
      rollback();
      notifyError(`Échec : ${errorText(e)}`);
    }
  };

  if (type === "checkbox")
    return (
      <label className={cn("flex min-h-11 items-center gap-2 text-sm", wide && "md:col-span-2")}>
        <Checkbox
          checked={checked}
          disabled={disabled}
          onCheckedChange={(c) => {
            const next = c === true;
            setChecked(next);
            void save(next, () => setChecked(!next));
          }}
        />
        {label}
      </label>
    );

  return (
    <FormField label={label} help={help} missing={missing} missingText={missingText} required={required} className={cn(wide && "md:col-span-2")}>
      {(p) =>
        type === "select" ? (
          <select
            {...p}
            className={nativeControlClass}
            disabled={disabled}
            value={text}
            onChange={(e) => {
              const prev = text;
              setText(e.target.value);
              void save(e.target.value === "" ? null : e.target.value, () => setText(prev));
            }}
          >
            <option value="">{placeholder ?? `${label}…`}</option>
            {options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        ) : type === "textarea" ? (
          <textarea
            {...p}
            rows={3}
            className={cn(nativeControlClass, "h-auto py-2")}
            disabled={disabled}
            placeholder={placeholder}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onBlur={() => {
              const before = show(value, type);
              if (text !== before) void save(parseFieldValue(type, text), () => setText(before));
            }}
          />
        ) : (
          <input
            {...p}
            type={type === "number" || type === "decimal" ? "text" : type}
            inputMode={type === "number" ? "numeric" : type === "decimal" ? "decimal" : type === "email" ? "email" : type === "tel" ? "tel" : undefined}
            min={min}
            className={nativeControlClass}
            disabled={disabled}
            placeholder={placeholder}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (type === "date") {
                const before = show(value, type);
                void save(e.target.value || null, () => setText(before));
              }
            }}
            onBlur={() => {
              if (type === "date") return;
              const before = show(value, type);
              if (text !== before) void save(parseFieldValue(type, text, uppercase), () => setText(before));
            }}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          />
        )
      }
    </FormField>
  );
}
