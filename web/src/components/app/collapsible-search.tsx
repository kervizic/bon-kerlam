/**
 * Recherche des listes (demande Manu 06/12/2026).
 * - Ordinateur (≥ 900 px) : champ toujours visible.
 * - Mobile : loupe à droite de la ligne d'onglets / filtres ; au toucher, le champ
 *   se déplie juste en dessous (animation douce, réduite si prefers-reduced-motion),
 *   prend le focus ; croix = vider, chevron = replier, Échap = replier. Replié avec
 *   un texte saisi : le filtre reste actif et la loupe porte une pastille orange.
 */
import { ChevronUp, Search, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { nativeControlClass } from "@/components/app/form-field";
import { Button } from "@/components/ui/button";
import { useMediaQuery } from "@/lib/use-media-query";
import { SearchForm, searchInputProps } from "./search-field";
import { cn } from "@/lib/utils";

export const WIDE_QUERY = "(min-width: 900px)";

export function useCollapsibleSearch({ value, onChange, label, placeholder = "Rechercher…", className }: { value: string; onChange: (v: string) => void; label: string; placeholder?: string; className?: string }): { trigger: ReactNode; panel: ReactNode } {
  const wide = useMediaQuery(WIDE_QUERY);
  const reduce = useReducedMotion();
  const [open, setOpen] = useState(false);
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const btn = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (open && !wide) input.current?.focus();
  }, [open, wide]);

  const close = () => {
    setOpen(false);
    btn.current?.focus();
  };

  const field = (
    <SearchForm className={cn("relative min-w-0", wide ? cn("flex-1 basis-56", className) : "w-full")}>
      <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <input
        ref={input}
        {...searchInputProps("liste")}
        aria-label={label}
        placeholder={placeholder}
        className={cn(nativeControlClass, "pl-9 [&::-webkit-search-cancel-button]:hidden", value || !wide ? "pr-20" : "")}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape" && !wide) {
            e.preventDefault();
            close();
          }
        }}
      />
      <span className="absolute top-1/2 right-1 flex -translate-y-1/2 items-center">
        {value && (
          <Button variant="ghost" size="icon" aria-label="Effacer la recherche" onClick={() => (onChange(""), input.current?.focus())}>
            <X />
          </Button>
        )}
        {!wide && (
          <Button variant="ghost" size="icon" aria-label="Replier la recherche" onClick={close}>
            <ChevronUp />
          </Button>
        )}
      </span>
    </SearchForm>
  );

  if (wide) return { trigger: field, panel: null };

  const trigger = (
    <span className="relative ml-auto inline-flex">
      <Button
        ref={btn}
        variant="ghost"
        size="icon"
        className="size-12"
        aria-label={value && !open ? `${label} (filtre actif)` : label}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => (open ? close() : setOpen(true))}
      >
        <Search />
      </Button>
      {value && !open && <span aria-hidden="true" className="pointer-events-none absolute top-2 right-2 size-2.5 rounded-full bg-brand ring-2 ring-background" />}
    </span>
  );

  const panel = (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          key="search"
          id={id}
          initial={reduce ? false : { height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={reduce ? { opacity: 0, transition: { duration: 0 } } : { height: 0, opacity: 0 }}
          transition={{ duration: 0.18, ease: "easeOut" }}
          className="-mx-1 overflow-hidden px-1"
        >
          <div className="pt-1 pb-1">{field}</div>
        </motion.div>
      )}
    </AnimatePresence>
  );
  return { trigger, panel };
}
