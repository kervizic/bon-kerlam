/**
 * Liste partagée des écrans bureau : TABLEAU sur ordinateur (colonnes, tri,
 * recherche) et CARTES sur mobile (sous 900 px), états chargement / vide /
 * erreur, menu d'actions par ligne. Composition des composants @fluid déjà
 * installés (Button, DropdownMenu, MenuItem, Badge) sur un <table> sémantique ;
 * remplaçable par DataTable @fluid si Manu accepte ses dépendances (DECISIONS.md).
 */
import { Ellipsis, type LucideIcon } from "lucide-react";
import { lazy, Suspense, useMemo, useState, type ReactNode } from "react";
import { Etiquette, type TonEtiquette } from "@/components/app/etiquette";
import { ListSearch, ListToolbar } from "@/components/app/list-toolbar";
import { EmptyState, ErrorState, LoadingState } from "@/components/app/page-state";
import { HoverActions, SwipeRow, type RowAction as RowActionSwipe } from "@/components/app/swipe-row";
import { correspond } from "@/lib/logic/recherche";
import { useMediaQuery } from "@/lib/use-media-query";

/** Point de rupture du tableau (datatable) : cartes en dessous. */
export const TABLE_QUERY = "(min-width: 900px)";

// DataTable @fluid (gros module) chargé seulement quand le tableau s'affiche.
const EntityDataTable = lazy(async () => ({ default: (await import("./entity-data-table")).EntityDataTable })) as unknown as typeof import("./entity-data-table").EntityDataTable;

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
  /** Colonne principale : prend la largeur restante (par défaut, la première). */
  grow?: boolean;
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
  /** Recherche fournie par l'en-tête de section (pages du bureau) : la liste n'affiche pas son propre champ. */
  recherche?: string;
}

/** Ton des données -> ton de l'étiquette d'état unique (plus de pastille, 09/12/2026). */
const TON_ETIQUETTE: Record<Tone, TonEtiquette> = { neutral: "neutre", ok: "ok", soon: "attention", expired: "alerte", brand: "neutre" };

export function PillBadge({ pill }: { pill: Pill }) {
  return (
    <Etiquette ton={TON_ETIQUETTE[pill.tone]} title={pill.title} className="whitespace-nowrap">
      {pill.label}
    </Etiquette>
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

/** Actions d'une carte au format des lignes à glisser (une seule ouverte à la fois). */
function swipeActions<T>(row: T, actions: RowAction<T>[], name: string): RowActionSwipe[] {
  // Destructif à gauche, principal au bord droit (Manu 09/12/2026).
  return actions
    .filter((a) => !a.hidden?.(row))
    .map((a, i): RowActionSwipe => ({ key: String(i), label: a.label, ariaLabel: `${a.label} : ${name}`, icon: a.icon ?? Ellipsis, tone: a.destructive ? "danger" : "neutre" }))
    .sort((a, b) => Number(b.tone === "danger") - Number(a.tone === "danger"));
}

const textOf = (n: ReactNode): string => (typeof n === "string" || typeof n === "number" ? String(n) : "");

export function EntityList<T>(props: EntityListProps<T>) {
  const { label, rows, loading, error, onRetry, rowKey, columns, searchText, searchPlaceholder, cardTitle, cardSubtitle, pills, onOpen, openLabel, actions = [], emptyTitle, emptyDescription, toolbar, filter, select, recherche } = props;
  const wide = useMediaQuery(TABLE_QUERY);
  const coarse = useMediaQuery("(pointer: coarse)");
  const [openKey, setOpenKey] = useState<string | number | null>(null);
  const [qLocale, setQ] = useState("");
  // Recherche venue de l'en-tête de section (pages du bureau) ou champ propre à la liste.
  const q = recherche ?? qLocale;

  const visible = useMemo(() => {
    let list = rows ?? [];
    if (filter) list = list.filter(filter);
    // Recherche par morceaux, comme celle des lettres : chaque mot doit se retrouver quelque part.
    if (q.trim() && searchText) list = list.filter((r) => correspond(searchText(r), q));
    return list; // tri : en-têtes du DataTable (ordinateur)
  }, [rows, q, filter, searchText]);

  const name = (r: T) => openLabel?.(r) ?? (textOf(cardTitle(r)) || "la fiche");

  // Modèle de la Liste (09/12/2026) : ligne des filtres, puis barre d'outils avec la
  // recherche toujours visible.
  const header = (
    <>
      {toolbar && <div className="flex flex-wrap items-center gap-x-2 gap-y-1">{toolbar}</div>}
      {searchText && recherche === undefined && (
        <ListToolbar label={`Outils : ${label}`} search={<ListSearch value={q} onChange={setQ} label={`Rechercher : ${label}`} placeholder={searchPlaceholder} />} />
      )}
    </>
  );

  let body: ReactNode;
  if (loading) body = <LoadingState label="Chargement…" rows={4} />;
  else if (error) body = <ErrorState title={`Impossible de charger : ${label.toLowerCase()}`} onRetry={onRetry} />;
  else if (!visible.length) body = <EmptyState title={q ? "Aucun résultat" : emptyTitle} description={q ? "Aucune fiche ne correspond à la recherche." : emptyDescription} />;
  else if (wide)
    body = (
      <Suspense fallback={<LoadingState label="Chargement…" rows={4} />}>
      <EntityDataTable<T>
        label={label}
        rows={visible}
        rowKey={rowKey}
        columns={columns}
        onOpen={onOpen}
        name={name}
        actions={actions}
        select={select}
      />
      </Suspense>
    );
  else
    body = (
      <ul className="flex flex-col gap-2" aria-label={label}>
        {visible.map((r, i) => (
          <EntityCard key={rowKey(r)} hint={i === 0} row={r} {...{ cardTitle, cardSubtitle, pills, onOpen }} name={name(r)} actions={actions} coarse={coarse} isOpen={openKey === rowKey(r)} onOpenChange={(o) => setOpenKey(o ? rowKey(r) : null)} />
        ))}
      </ul>
    );

  return (
    <div className="flex flex-col gap-4">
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


/**
 * Carte mobile : toucher = ouvrir la fiche ; actions par glisser vers la gauche
 * (téléphone) ou icônes au survol (petite fenêtre d'ordinateur). Plus de « ⋮ ».
 */
function EntityCard<T>({
  row,
  cardTitle,
  cardSubtitle,
  pills,
  onOpen,
  name,
  actions,
  coarse,
  isOpen,
  onOpenChange,
  hint,
}: Pick<EntityListProps<T>, "cardTitle" | "cardSubtitle" | "pills" | "onOpen"> & {
  hint?: boolean;
  row: T;
  name: string;
  actions: RowAction<T>[];
  coarse: boolean;
  isOpen: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const list = swipeActions(row, actions, name);
  const run = (key: string) => actions.filter((a) => !a.hidden?.(row))[Number(key)]?.onSelect(row);
  return (
    <SwipeRow actions={list} onAction={run} enabled={coarse && list.length > 0} isOpen={isOpen} onOpenChange={onOpenChange} hint={hint}>
      {({ consumeDrag }) => (
        <div className="flex items-start gap-2 px-4 py-3">
          <button
            type="button"
            className="flex min-h-12 min-w-0 flex-1 flex-col justify-center gap-1 rounded text-left outline-none focus-visible:ring-1 focus-visible:ring-ring"
            onClick={() => {
              if (consumeDrag()) return;
              if (isOpen) return onOpenChange(false);
              onOpen?.(row);
            }}
            disabled={!onOpen}
          >
            {/* Nom accessible = texte visible précédé de « Ouvrir » (WCAG 2.5.3). */}
            <span className="font-medium break-words">
              <span className="sr-only">Ouvrir </span>
              {cardTitle(row)}
            </span>
            {cardSubtitle && <span className="text-sm break-words text-muted-foreground">{cardSubtitle(row)}</span>}
            {pills && pills(row).length > 0 && (
              <span className="flex flex-wrap gap-1">
                {pills(row).map((p) => (
                  <PillBadge key={p.label} pill={p} />
                ))}
              </span>
            )}
          </button>
          {list.length > 0 && <HoverActions actions={list} onAction={run} />}
        </div>
      )}
    </SwipeRow>
  );
}
