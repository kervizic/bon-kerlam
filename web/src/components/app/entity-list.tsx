/**
 * Liste partagée des écrans bureau : TABLEAU sur ordinateur (colonnes, tri,
 * recherche) et CARTES sur mobile (sous 900 px), états chargement / vide /
 * erreur, menu d'actions par ligne. Composition des composants @fluid déjà
 * installés (Button, DropdownMenu, MenuItem, Badge) sur un <table> sémantique ;
 * remplaçable par DataTable @fluid si Manu accepte ses dépendances (DECISIONS.md).
 */
import { ArrowDown, ArrowUp, ArrowUpDown, EllipsisVertical, Search, type LucideIcon } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { EmptyState, ErrorState, LoadingState } from "@/components/app/page-state";
import { nativeControlClass } from "@/components/app/form-field";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DropdownContent, DropdownMenu, DropdownTrigger } from "@/components/ui/dropdown";
import { MenuItem } from "@/components/ui/menu-item";
import { normalizeText } from "@/features/today/today-logic";
import { useMediaQuery } from "@/lib/use-media-query";
import { cn } from "@/lib/utils";

/** Point de rupture du tableau (datatable) : cartes en dessous. */
export const TABLE_QUERY = "(min-width: 900px)";

export type Tone = "neutral" | "ok" | "soon" | "expired" | "brand";

export interface Pill {
  label: string;
  tone: Tone;
  title?: string;
}

export interface Column<T> {
  id: string;
  header: string;
  cell: (row: T) => ReactNode;
  /** Valeur de tri (absente = colonne non triable). */
  sort?: (row: T) => string | number | null | undefined;
  className?: string;
}

export interface RowAction<T> {
  label: string;
  icon?: LucideIcon;
  destructive?: boolean;
  onSelect: (row: T) => void;
  hidden?: (row: T) => boolean;
}

export interface EntityListProps<T> {
  label: string;
  rows: T[] | undefined;
  loading?: boolean;
  error?: boolean;
  onRetry?: () => void;
  rowKey: (row: T) => string | number;
  columns: Column<T>[];
  /** Texte de recherche d'une ligne (insensible aux accents et à la casse). */
  searchText?: (row: T) => string;
  searchPlaceholder?: string;
  /** Carte mobile. */
  cardTitle: (row: T) => ReactNode;
  cardSubtitle?: (row: T) => ReactNode;
  pills?: (row: T) => Pill[];
  onOpen?: (row: T) => void;
  openLabel?: (row: T) => string;
  actions?: RowAction<T>[];
  emptyTitle: string;
  emptyDescription?: ReactNode;
  toolbar?: ReactNode;
  /** Filtre supplémentaire (ex. « À compléter »). */
  filter?: (row: T) => boolean;
  /** Sélection multiple (ex. signature groupée) : colonne de cases en tête. */
  select?: { can: (row: T) => boolean; is: (row: T) => boolean; onChange: (row: T, checked: boolean) => void };
}

export const TONE_CLASS: Record<Tone, string> = {
  neutral: "bg-muted text-muted-foreground",
  ok: "bg-status-ok-bg text-status-ok",
  soon: "bg-status-soon-bg text-status-soon",
  expired: "bg-status-expired-bg text-status-expired",
  brand: "bg-brand/15 text-foreground",
};

export function PillBadge({ pill }: { pill: Pill }) {
  return (
    <span title={pill.title} className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap", TONE_CLASS[pill.tone])}>
      {pill.label}
    </span>
  );
}

type SortState = { id: string; dir: "asc" | "desc" } | null;

export function sortRows<T>(rows: T[], columns: Column<T>[], sort: SortState): T[] {
  if (!sort) return rows;
  const col = columns.find((c) => c.id === sort.id);
  if (!col?.sort) return rows;
  const val = col.sort;
  const out = [...rows].sort((a, b) => {
    const x = val(a);
    const y = val(b);
    if (x == null || x === "") return 1;
    if (y == null || y === "") return -1;
    return typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "fr", { numeric: true });
  });
  return sort.dir === "desc" ? out.reverse() : out;
}

function RowMenu<T>({ row, actions, name }: { row: T; actions: RowAction<T>[]; name: string }) {
  const list = actions.filter((a) => !a.hidden?.(row));
  if (!list.length) return null;
  return (
    <DropdownMenu>
      <DropdownTrigger
        render={
          <Button variant="ghost" size="icon" aria-label={`Actions : ${name}`}>
            <EllipsisVertical />
          </Button>
        }
      />
      <DropdownContent align="end">
        {list.map((a, i) => (
          <MenuItem key={a.label} index={i} icon={a.icon} label={a.label} destructive={a.destructive} onSelect={() => a.onSelect(row)} />
        ))}
      </DropdownContent>
    </DropdownMenu>
  );
}

const textOf = (n: ReactNode): string => (typeof n === "string" || typeof n === "number" ? String(n) : "");

export function EntityList<T>(props: EntityListProps<T>) {
  const { label, rows, loading, error, onRetry, rowKey, columns, searchText, searchPlaceholder, cardTitle, cardSubtitle, pills, onOpen, openLabel, actions = [], emptyTitle, emptyDescription, toolbar, filter, select } = props;
  const wide = useMediaQuery(TABLE_QUERY);
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<SortState>(null);

  const visible = useMemo(() => {
    const nq = normalizeText(q);
    let list = rows ?? [];
    if (filter) list = list.filter(filter);
    if (nq && searchText) list = list.filter((r) => normalizeText(searchText(r)).includes(nq));
    return sortRows(list, columns, sort);
  }, [rows, q, filter, searchText, columns, sort]);

  const name = (r: T) => openLabel?.(r) ?? (textOf(cardTitle(r)) || "la fiche");

  const header = (
    <div className="flex flex-wrap items-center gap-2">
      {searchText && (
        <div className="relative min-w-0 flex-1 basis-56">
          <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <input type="search" aria-label={`Rechercher : ${label}`} placeholder={searchPlaceholder ?? "Rechercher…"} className={cn(nativeControlClass, "pl-9")} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      )}
      {toolbar}
    </div>
  );

  let body: ReactNode;
  if (loading) body = <LoadingState label="Chargement…" rows={4} />;
  else if (error) body = <ErrorState title={`Impossible de charger : ${label.toLowerCase()}`} onRetry={onRetry} />;
  else if (!visible.length) body = <EmptyState title={q ? "Aucun résultat" : emptyTitle} description={q ? "Aucune fiche ne correspond à la recherche." : emptyDescription} />;
  else if (wide)
    body = (
      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full border-collapse text-sm" aria-label={label}>
          <thead>
            <tr className="border-b text-left text-muted-foreground">
              {select && (
                <th scope="col" className="w-10 px-3 py-2">
                  <span className="sr-only">Sélection</span>
                </th>
              )}
              {columns.map((c) => {
                const active = sort?.id === c.id ? sort.dir : null;
                return (
                  <th key={c.id} scope="col" aria-sort={active === "asc" ? "ascending" : active === "desc" ? "descending" : undefined} className={cn("px-3 py-2 font-medium", c.className)}>
                    {c.sort ? (
                      <button
                        type="button"
                        className="-mx-1 inline-flex items-center gap-1 rounded px-1 outline-none hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring"
                        onClick={() => setSort((s) => (s?.id !== c.id ? { id: c.id, dir: "asc" } : s.dir === "asc" ? { id: c.id, dir: "desc" } : null))}
                      >
                        {c.header}
                        {active === "asc" ? <ArrowUp className="size-3.5" aria-hidden="true" /> : active === "desc" ? <ArrowDown className="size-3.5" aria-hidden="true" /> : <ArrowUpDown className="size-3.5 opacity-50" aria-hidden="true" />}
                      </button>
                    ) : (
                      c.header
                    )}
                  </th>
                );
              })}
              {actions.length > 0 && (
                <th scope="col" className="w-12 px-3 py-2">
                  <span className="sr-only">Actions</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {visible.map((r) => (
              <tr key={rowKey(r)} className={cn("border-b last:border-b-0 hover:bg-muted/50", select?.is(r) && "bg-muted/60")}>
                {select && (
                  <td className="px-3 py-2 align-middle">
                    {select.can(r) && <Checkbox checked={select.is(r)} onCheckedChange={(c) => select.onChange(r, c === true)} aria-label={`Sélectionner ${name(r)}`} />}
                  </td>
                )}
                {columns.map((c, i) => (
                  <td key={c.id} className={cn("px-3 py-2 align-middle", c.className)}>
                    {i === 0 && onOpen ? (
                      <button type="button" className="rounded text-left font-medium outline-none hover:underline focus-visible:ring-1 focus-visible:ring-ring" onClick={() => onOpen(r)} aria-label={`Ouvrir ${name(r)}`}>
                        {c.cell(r)}
                      </button>
                    ) : (
                      c.cell(r)
                    )}
                  </td>
                ))}
                {actions.length > 0 && (
                  <td className="px-2 py-1 text-right">
                    <RowMenu row={r} actions={actions} name={name(r)} />
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  else
    body = (
      <ul className="flex flex-col gap-2" aria-label={label}>
        {visible.map((r) => (
          <li key={rowKey(r)} className="flex items-start gap-2 rounded-xl border bg-card p-3">
            <button type="button" className="flex min-w-0 flex-1 flex-col gap-1 rounded text-left outline-none focus-visible:ring-1 focus-visible:ring-ring" onClick={() => onOpen?.(r)} disabled={!onOpen}>
              {/* Nom accessible = texte visible précédé de « Ouvrir » (WCAG 2.5.3). */}
              <span className="font-medium break-words">
                <span className="sr-only">Ouvrir </span>
                {cardTitle(r)}
              </span>
              {cardSubtitle && <span className="text-sm break-words text-muted-foreground">{cardSubtitle(r)}</span>}
              {pills && pills(r).length > 0 && (
                <span className="flex flex-wrap gap-1">
                  {pills(r).map((p) => (
                    <PillBadge key={p.label} pill={p} />
                  ))}
                </span>
              )}
            </button>
            {actions.length > 0 && <RowMenu row={r} actions={actions} name={name(r)} />}
          </li>
        ))}
      </ul>
    );

  return (
    <div className="flex flex-col gap-3">
      {header}
      {!loading && !error && rows && (
        <p className="sr-only" aria-live="polite">
          {visible.length} fiche{visible.length > 1 ? "s" : ""}
        </p>
      )}
      {body}
    </div>
  );
}
