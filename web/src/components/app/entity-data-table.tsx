/** Tableau des listes bureau sur ordinateur (DataTable @fluid, sans retouche). */
import type { ReactNode } from "react";
import type { Column as TanColumn } from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { DataTable, useDataTable, type ColumnDef } from "@/components/ui/data-table";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import type { Column, EntityListProps, RowAction } from "./entity-list";

/**
 * Tableau sur ordinateur : DataTable @fluid (registre, sans retouche). Le tri
 * initial suit l'ordre reçu (déjà filtré par la recherche) ; l'en-tête trie et
 * propose le menu de colonne @fluid ; sélection et menu de ligne @fluid.
 */
export function EntityDataTable<T>({
  label,
  rows,
  rowKey,
  columns,
  onOpen,
  name,
  actions,
  select,
}: {
  label: string;
  rows: T[];
  rowKey: (row: T) => string | number;
  columns: Column<T>[];
  onOpen?: (row: T) => void;
  name: (row: T) => string;
  actions: RowAction<T>[];
  select?: EntityListProps<T>["select"];
}) {
  "use no memo";
  const defs: ColumnDef<T>[] = [
    // Cases de sélection TOUJOURS visibles (pas le révélé au survol du registre), libellés français.
    ...(select ? [{ id: "select", enableSorting: false, enableHiding: false, enableResizing: false, size: 36, header: SelectAllCell as ColumnDef<T>["header"], cell: SelectRowCell as ColumnDef<T>["cell"], meta: { className: "w-0 pl-2 pr-1" } } as ColumnDef<T>] : []),
    ...columns.map(
      (c, i): ColumnDef<T> => ({
        id: c.id,
        accessorFn: (r) => c.sort?.(r) ?? null,
        enableSorting: !!c.sort,
        sortUndefined: "last",
        // Rendus STABLES (module) : une fonction recréée à chaque rendu ferait remonter les cellules.
        header: EntityHeaderCell as ColumnDef<T>["header"],
        cell: EntityBodyCell as ColumnDef<T>["cell"],
        meta: { className: cn(c.className, (c.grow ?? (i === 0 && !columns.some((x) => x.grow))) && "w-full"), entity: { title: c.header, sortable: !!c.sort, render: c.cell, open: i === 0 ? onOpen : undefined, name } } as ColumnDef<T>["meta"],
      }),
    ),
    // Actions de ligne : icônes DANS la ligne (Manu 08/12/2026 : plus de menu « ⋮ »
    // flottant dans les listes), nom accessible = libellé de l'action + fiche.
    ...(actions.length
      ? [
          {
            id: "actions",
            enableSorting: false,
            enableHiding: false,
            header: EntityHeaderCell as ColumnDef<T>["header"],
            cell: EntityBodyCell as ColumnDef<T>["cell"],
            meta: {
              className: "w-0 whitespace-nowrap",
              entity: {
                title: <span className="sr-only">Actions</span>,
                sortable: false,
                name,
                render: (row: T) => <InlineRowActions row={row} actions={actions} name={name(row)} />,
              },
            },
          } as ColumnDef<T>,
        ]
      : []),
  ];
  const rowSelection = select ? Object.fromEntries(rows.filter((r) => select.is(r)).map((r) => [String(rowKey(r)), true])) : {};
  const table = useDataTable<T>({
    data: rows,
    columns: defs,
    // Manu 08/12/2026 : rien de collant hors bandeau et navigation : pas de
    // colonnes épinglées (cases et menu de ligne défilent avec le tableau).
    enableColumnPinning: false,
    getRowId: (r) => String(rowKey(r)),
    pageSize: Math.max(rows.length, 10),
    // Aucune colonne figée ; le menu de ligne est la dernière colonne, dans le flux.
    initialState: { columnPinning: { left: [], right: [] } },
    enableRowSelection: select ? (row) => select.can(row.original) : false,
    state: { rowSelection },
    onRowSelectionChange: (updater) => {
      if (!select) return;
      const next = typeof updater === "function" ? updater(rowSelection) : updater;
      for (const r of rows) {
        const id = String(rowKey(r));
        const was = !!rowSelection[id];
        const now = !!next[id];
        if (was !== now) select.onChange(r, now);
      }
    },
  });
  return (
    // Rôle dense de l'échelle (impeccable) : cellules de tableau à 14 px sur ordinateur.
    <div role="region" aria-label={label} className="[--fs-body:var(--fs-caption,14px)] [--lh-body:var(--lh-caption,20px)]">
      <DataTable table={table} onRowClick={onOpen ? (row) => onOpen(row.original) : undefined} />
    </div>
  );
}

interface EntityCellMeta {
  className?: string;
  entity: { title: ReactNode; sortable: boolean; render: (row: never) => ReactNode; open?: (row: never) => void; name: (row: never) => string };
}

/** En-tête en français : tri direct au clic (croissant / décroissant), flèche d'état ; aria-sort posé par le tableau. */
function EntityHeaderCell({ column }: { column: TanColumn<unknown, unknown> }) {
  const m = (column.columnDef.meta as EntityCellMeta).entity;
  if (!m.sortable) return <>{m.title}</>;
  const sorted = column.getIsSorted();
  const Icon = sorted === "asc" ? ArrowUp : sorted === "desc" ? ArrowDown : ArrowUpDown;
  return (
    <button
      type="button"
      // Trois états : croissant, décroissant, puis retour à l'ordre par défaut.
      onClick={() => (sorted === "asc" ? column.toggleSorting(true) : sorted === "desc" ? column.clearSorting() : column.toggleSorting(false))}
      title={sorted === "asc" ? "Trier par ordre décroissant" : sorted === "desc" ? "Revenir à l'ordre par défaut" : "Trier par ordre croissant"}
      className="-mx-1 inline-flex items-center gap-1 rounded px-1 outline-none hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring"
    >
      {m.title}
      <Icon aria-hidden="true" className={cn("size-3.5", !sorted && "opacity-50")} />
    </button>
  );
}

interface SelTable {
  getRowModel: () => { rows: { getCanSelect: () => boolean; getIsSelected: () => boolean; toggleSelected: (v: boolean) => void }[] };
}

function SelectAllCell({ table }: { table: SelTable }) {
  const rows = table.getRowModel().rows.filter((r) => r.getCanSelect());
  if (!rows.length) return null;
  const all = rows.every((r) => r.getIsSelected());
  return <Checkbox checked={all} indeterminate={!all && rows.some((r) => r.getIsSelected())} aria-label="Tout sélectionner" onCheckedChange={(v) => rows.forEach((r) => r.toggleSelected(v))} />;
}

function SelectRowCell({ row }: { row: { getCanSelect: () => boolean; getIsSelected: () => boolean; toggleSelected: (v: boolean) => void } }) {
  if (!row.getCanSelect()) return null;
  return <Checkbox checked={row.getIsSelected()} aria-label="Sélectionner la ligne" onCheckedChange={(v) => row.toggleSelected(v)} />;
}

function EntityBodyCell({ row, column }: { row: { original: unknown }; column: TanColumn<unknown, unknown> }) {
  const m = (column.columnDef.meta as EntityCellMeta).entity;
  const r = row.original as never;
  const content = m.render(r);
  if (!m.open) return <>{content}</>;
  const open = m.open;
  return (
    <button type="button" className="rounded text-left font-medium outline-none hover:underline focus-visible:ring-1 focus-visible:ring-ring" onClick={() => open(r)} aria-label={`Ouvrir ${m.name(r)}`}>
      {content}
    </button>
  );
}

/** Actions d'une ligne du tableau, en icônes visibles (pas de menu). */
function InlineRowActions<T>({ row, actions, name }: { row: T; actions: RowAction<T>[]; name: string }) {
  const list = actions.filter((a) => !a.hidden?.(row));
  return (
    <span className="flex items-center justify-end gap-1">
      {list.map((a) => (
        <Button
          key={a.label}
          variant="ghost"
          size="icon"
          aria-label={`${a.label} : ${name}`}
          title={a.label}
          className={a.destructive ? "text-destructive" : undefined}
          onClick={() => a.onSelect(row)}
        >
          {a.icon ? <a.icon /> : null}
        </Button>
      ))}
    </span>
  );
}
