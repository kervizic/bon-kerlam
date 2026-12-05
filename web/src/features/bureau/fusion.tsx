/**
 * Fusion réversible des doublons, Clients et Sites (port de front/ app.js
 * 4152-4345, beta.22) : feuille « Fusionner des clients / sites » avec
 * recherche, cases à cocher et fiche « Garder » ; « Fusionner N fiches dans la
 * gardée » ; toast « Fusion effectuée (N fiches). » avec « Annuler » (8 s) ;
 * bandeau « Doublons possibles (N) » (8 paires max) ; jamais automatique.
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Merge } from "lucide-react";
import { useState } from "react";
import { BrandButton } from "@/components/app/brand-button";
import { nativeControlClass } from "@/components/app/form-field";
import { Sheet } from "@/components/app/sheet";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { loadData } from "@/lib/api/queries";
import { notifyDeleted, notifyError, notifyInfo } from "@/lib/notify";
import { normalizeText } from "@/features/today/today-logic";

export type FusionKind = "clients" | "sites";

interface Row {
  id: string | number;
  merged_into_id?: unknown;
}

const SPECS = {
  clients: { titre: "Fusionner des clients", type: "client" },
  sites: { titre: "Fusionner des sites", type: "site" },
} as const;

/** Bouton « Fusionner N fiches dans la gardée » actif seulement avec 2 fiches ou plus et une gardée cochée. */
export function fusionReady(checked: ReadonlySet<string>, garde: string | null): boolean {
  return checked.size >= 2 && garde != null && checked.has(garde);
}

export function useFusion<T extends Row>({ kind, rows, label, sub, reload }: { kind: FusionKind; rows: T[] | undefined; label: (r: T) => string; sub: (r: T) => string; reload: () => Promise<unknown> }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [garde, setGarde] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const doublons = useQuery({
    queryKey: ["bureau", "doublons", kind],
    queryFn: async () => {
      const d = await loadData();
      return kind === "clients" ? d.listDoublonsClients() : d.listDoublonsSites();
    },
  });

  const start = (pre: (string | number)[] = []) => {
    const ids = pre.map(String);
    setChecked(new Set(ids));
    setGarde(ids[0] ?? null);
    setQ("");
    setOpen(true);
  };

  const toggle = (id: string, on: boolean) => {
    const next = new Set(checked);
    if (on) next.add(id);
    else next.delete(id);
    setChecked(next);
    if (on && !garde) setGarde(id);
    if (!on && garde === id) setGarde([...next][0] ?? null);
  };

  const confirmFusion = async () => {
    if (!fusionReady(checked, garde)) return;
    const others = [...checked].filter((id) => id !== garde).map(Number);
    setBusy(true);
    try {
      const d = await loadData();
      await (kind === "clients" ? d.rpcFusionnerClients(Number(garde), others) : d.rpcFusionnerSites(Number(garde), others));
      const fusions = await d.listFusions({ type: SPECS[kind].type, gardeId: Number(garde) }).catch(() => []);
      const undoIds = fusions.slice(0, others.length).map((f) => f.id);
      setOpen(false);
      await reload();
      void qc.invalidateQueries({ queryKey: ["bureau", "doublons", kind] });
      notifyDeleted(
        `Fusion effectuée (${others.length + 1} fiches).`,
        async () => {
          for (const id of undoIds) await d.rpcFusionAnnuler(id).catch(() => undefined);
          await reload();
          void qc.invalidateQueries({ queryKey: ["bureau", "doublons", kind] });
          notifyInfo("Fusion annulée.");
        },
        { duration: 8000 },
      );
    } catch (e) {
      notifyError(`Fusion impossible : ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const nq = normalizeText(q);
  const list = (rows ?? []).filter((r) => r.merged_into_id == null && (!nq || normalizeText(`${label(r)} ${sub(r)}`).includes(nq)));
  const ready = fusionReady(checked, garde);

  const button = (
    <Button variant="secondary" leadingIcon={Merge} onClick={() => start()}>
      Fusionner
    </Button>
  );

  const pairs = doublons.data ?? [];
  const banner = pairs.length ? (
    <section aria-labelledby={`doublons-${kind}`} className="flex flex-col gap-2 rounded-xl border border-status-soon/40 bg-status-soon-bg p-3">
      <h2 id={`doublons-${kind}`} className="text-sm font-semibold text-status-soon">
        Doublons possibles ({pairs.length})
      </h2>
      <ul className="flex flex-col gap-1">
        {pairs.slice(0, 8).map((p) => (
          <li key={`${p.id_a}-${p.id_b}`} className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="min-w-0 break-words">
              {p.nom_a} · {p.nom_b}
            </span>
            <Button variant="secondary" size="compact" onClick={() => start([p.id_a, p.id_b])}>
              Fusionner
            </Button>
          </li>
        ))}
      </ul>
    </section>
  ) : null;

  const sheet = (
    <Sheet
      open={open}
      onOpenChange={(o) => !o && setOpen(false)}
      title={SPECS[kind].titre}
      description="Cochez les fiches en double, puis choisissez celle à garder."
      size="lg"
      footer={
        <BrandButton leadingIcon={Merge} disabled={!ready} loading={busy} onClick={() => void confirmFusion()}>
          {ready ? `Fusionner ${checked.size} fiches dans la gardée` : "Fusionner"}
        </BrandButton>
      }
    >
      <input type="search" aria-label="Rechercher une fiche" placeholder="Rechercher…" className={nativeControlClass} value={q} onChange={(e) => setQ(e.target.value)} />
      <ul className="flex max-h-[50dvh] flex-col overflow-y-auto" aria-label="Fiches">
        {list.map((r) => {
          const id = String(r.id);
          const on = checked.has(id);
          return (
            <li key={id} className="flex items-center gap-3 border-b py-2 last:border-b-0">
              <label className="flex min-w-0 flex-1 items-center gap-3">
                <Checkbox checked={on} onCheckedChange={(c) => toggle(id, c === true)} aria-label={`Sélectionner ${label(r)}`} />
                <span className="flex min-w-0 flex-col">
                  <b className="font-medium break-words">{label(r)}</b>
                  <small className="text-xs break-words text-muted-foreground">{sub(r)}</small>
                </span>
              </label>
              <label className="flex shrink-0 items-center gap-1 text-sm">
                Garder
                <input type="radio" name={`garde-${kind}`} className="size-4 accent-[var(--color-brand)]" disabled={!on} checked={garde === id} onChange={() => setGarde(id)} aria-label={`Garder ${label(r)}`} />
              </label>
            </li>
          );
        })}
      </ul>
    </Sheet>
  );

  return { button, banner, sheet, start };
}
