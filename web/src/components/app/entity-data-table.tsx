/** Tableau des listes bureau sur ordinateur (DataTable @fluid, sans retouche). */
import type { ReactNode } from "react";
import type { Column as TanColumn } from "@tanstack/react-table";
import { DataTable, DataTableColumnHeader, rowActionsColumn, selectColumn, useDataTable, type ColumnDef } from "@/components/ui/data-table";
import { MenuItem } from "@/components/ui/menu-item";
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
    ...(select ? [selectColumn<T>()] : []),
    ...columns.map(
      (c, i): ColumnDef<T> => ({
        id: c.id,
        accessorFn: (r) => c.sort?.(r) ?? null,
        enableSorting: !!c.sort,
        sortUndefined: "last",
        // Rendus STABLES (module) : une fonction recréée à chaque rendu ferait remonter les cellules.
        header: EntityHeaderCell as ColumnDef<T>["header"],
        cell: EntityBodyCell as ColumnDef<T>["cell"],
        meta: { className: c.className, entity: { title: c.header, sortable: !!c.sort, render: c.cell, open: i === 0 ? onOpen : undefined, name } } as ColumnDef<T>["meta"],
      }),
    ),
    ...(actions.length
      ? [
          rowActionsColumn<T>(
            (row) =>
              actions
                .filter((a) => !a.hidden?.(row.original))
                .map((a, k) => <MenuItem key={a.label} index={k} icon={a.icon} label={a.label} destructive={a.destructive} onSelect={() => a.onSelect(row.original)} />),
            { label: "Actions" },
          ),
        ]
      : []),
  ];
  const rowSelection = select ? Object.fromEntries(rows.filter((r) => select.is(r)).map((r) => [String(rowKey(r)), true])) : {};
  const table = useDataTable<T>({
    data: rows,
    columns: defs,
    getRowId: (r) => String(rowKey(r)),
    pageSize: Math.max(rows.length, 10),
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
    <div role="region" aria-label={label}>
      <DataTable table={table} onRowClick={onOpen ? (row) => onOpen(row.original) : undefined} />
    </div>
  );
}

interface EntityCellMeta {
  className?: string;
  entity: { title: string; sortable: boolean; render: (row: never) => ReactNode; open?: (row: never) => void; name: (row: never) => string };
}

function EntityHeaderCell({ column }: { column: TanColumn<unknown, unknown> }) {
  const m = (column.columnDef.meta as EntityCellMeta).entity;
  return m.sortable ? <DataTableColumnHeader column={column} title={m.title} /> : <>{m.title}</>;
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
