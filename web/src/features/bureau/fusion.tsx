/**
 * Fusion réversible des doublons, Clients et Sites (port de front/ app.js
 * 4152-4345, beta.22) : feuille « Fusionner des clients / sites » avec
 * recherche, cases à cocher et fiche « Garder » ; « Fusionner N fiches dans la
 * gardée » ; toast « Fusion effectuée (N fiches). » avec « Annuler » (8 s) ;
 * bandeau « Doublons possibles (N) » (8 paires max) ; jamais automatique.
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, EyeOff, Merge, RotateCcw } from "lucide-react";
import { useState } from "react";
import { BrandButton } from "@/components/app/brand-button";
import { nativeControlClass } from "@/components/app/form-field";
import { SearchForm, searchInputProps } from "@/components/app/search-field";
import { Sheet } from "@/components/app/sheet";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { loadData } from "@/lib/api/queries";
import { notifyDeleted, notifyError, notifyInfo } from "@/lib/notify";
import { normalizeText } from "@/features/today/today-logic";
import { TYPO } from "@/lib/typo";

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

/** Paire renvoyée par les vues serveur api.doublons_clients / api.doublons_sites. */
export interface DoublonPair {
  id_a: string | number;
  nom_a: string;
  id_b: string | number;
  nom_b: string;
  score_nom: number;
  meme_adresse: boolean;
  meme_siren?: boolean;
  distance_m?: number | null;
}

/** Seuils des vues serveur (migration 0022) : similarité de noms et distance GPS. */
export const SEUIL_NOM = 0.45;
export const SEUIL_DISTANCE_M = 120;

const distanceText = (m: number) => (m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1).replace(".", ",")} km`);

/**
 * Raisons RÉELLES du rapprochement, telles que le serveur les calcule : même
 * SIREN (clients), même adresse, GPS à moins de 120 m (sites), noms proches
 * (similarité pg_trgm >= 0,45). `contexte` : distance connue mais non retenue.
 */
export function doublonRaisons(p: DoublonPair): { raisons: string[]; contexte: string | null } {
  const raisons: string[] = [];
  if (p.meme_siren) raisons.push("même SIREN");
  if (p.meme_adresse) raisons.push("même adresse");
  const d = p.distance_m;
  if (d != null && d < 1) raisons.push("même position GPS");
  else if (d != null && d < SEUIL_DISTANCE_M) raisons.push(`à ${distanceText(d)} l'un de l'autre (GPS)`);
  if (p.score_nom >= SEUIL_NOM) raisons.push(`noms proches (ressemblance ${Math.round(p.score_nom * 100)} %)`);
  const contexte = d != null && d >= SEUIL_DISTANCE_M ? `Distance GPS : ${distanceText(d)}.` : null;
  return { raisons, contexte };
}

export function useFusion<T extends Row>({
  kind,
  rows,
  label,
  sub,
  details,
  reload,
}: {
  kind: FusionKind;
  rows: T[] | undefined;
  label: (r: T) => string;
  sub: (r: T) => string;
  /** Lignes d'identification d'une fiche dans l'encadré (société, adresse…). */
  details?: (r: T) => string[];
  reload: () => Promise<unknown>;
}) {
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

  const type = kind === "clients" ? "client" : "site";
  const ecartees = useQuery({
    queryKey: ["bureau", "doublons-ecartes", kind],
    queryFn: async () => (await loadData()).listDoublonsEcartes(type),
  });
  const [voirEcartees, setVoirEcartees] = useState(false);
  const rafraichirDoublons = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ["bureau", "doublons", kind] }),
      qc.invalidateQueries({ queryKey: ["bureau", "doublons-ecartes", kind] }),
    ]);
  /** « Pas un doublon » (bureau) : la paire sort des alertes, rétablissable. */
  const ecarter = async (a: string | number, b: string | number) => {
    try {
      await (await loadData()).rpcDoublonEcarter(type, a, b);
      await rafraichirDoublons();
      notifyInfo("Paire écartée : elle ne sera plus proposée.");
    } catch {
      notifyError("Impossible d'écarter cette paire (réservé au bureau).");
    }
  };
  const retablir = async (a: string | number, b: string | number) => {
    try {
      await (await loadData()).rpcDoublonRetablir(type, a, b);
      await rafraichirDoublons();
      notifyInfo("Paire rétablie : elle redevient un doublon possible.");
    } catch {
      notifyError("Impossible de rétablir cette paire.");
    }
  };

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

  const pairs: DoublonPair[] = doublons.data ?? [];
  const byId = new Map((rows ?? []).map((r) => [String(r.id), r]));
  const fiche = (id: string | number, nom: string) => {
    const r = byId.get(String(id));
    const lines = r ? (details ? details(r) : [sub(r)]).filter(Boolean) : [];
    return (
      <div className="flex min-w-0 flex-col gap-0.5 rounded-lg border bg-card p-3">
        <span className="font-medium break-words">{r ? label(r) : nom}</span>
        {lines.map((l) => (
          <span key={l} className="text-sm break-words text-muted-foreground">
            {l}
          </span>
        ))}
        {r && !lines.length && <span className="text-sm text-muted-foreground italic">Adresse non renseignée</span>}
      </div>
    );
  };
  const alertes = pairs.length ? (
    <section aria-labelledby={`doublons-${kind}`} className="flex flex-col gap-3 rounded-xl border border-status-soon/40 bg-status-soon-bg p-3 md:p-4">
      <div className="flex flex-col gap-1">
        <h2 id={`doublons-${kind}`} className={`${TYPO.titreSection} text-status-soon`}>
          Doublons possibles ({pairs.length})
        </h2>
        <p className="text-sm text-foreground">
          {kind === "sites" ? "Ces fiches semblent désigner le même lieu." : "Ces fiches semblent désigner le même client."} Fusionnez seulement si c'est bien le cas ; une fusion est réversible.
        </p>
      </div>
      <ul className="flex flex-col gap-3">
        {pairs.slice(0, 8).map((p) => {
          const { raisons, contexte } = doublonRaisons(p);
          return (
            <li key={`${p.id_a}-${p.id_b}`} className="flex flex-col gap-2 border-t border-status-soon/30 pt-3 first:border-t-0 first:pt-0">
              <div className="grid gap-2 md:grid-cols-2">
                {fiche(p.id_a, p.nom_a)}
                {fiche(p.id_b, p.nom_b)}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="min-w-0 text-sm text-foreground">
                  <span className="font-semibold">Rapprochées car : </span>
                  {raisons.length ? raisons.join(", ") : "raison non transmise par le serveur"}.{contexte && ` ${contexte}`}
                </p>
                <span className="flex flex-wrap gap-2">
                  <Button variant="secondary" leadingIcon={EyeOff} onClick={() => void ecarter(p.id_a, p.id_b)}>
                    Pas un doublon
                  </Button>
                  <Button variant="secondary" leadingIcon={Merge} onClick={() => start([p.id_a, p.id_b])}>
                    Fusionner
                  </Button>
                </span>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  ) : null;

  // Paires écartées (« Pas un doublon », 0042) : repliées, chacune rétablissable.
  const liste = ecartees.data ?? [];
  const blocEcartees = liste.length ? (
    <section aria-labelledby={`ecartees-${kind}`} className="flex flex-col gap-2">
      <h2 id={`ecartees-${kind}`}>
        <button
          type="button"
          aria-expanded={voirEcartees}
          onClick={() => setVoirEcartees((v) => !v)}
          className="flex min-h-12 items-center gap-2 rounded-lg text-sm font-semibold text-muted-foreground outline-none hover:text-foreground focus-visible:ring-1 focus-visible:ring-[color:var(--focus-ring)]"
        >
          <ChevronRight aria-hidden="true" className={voirEcartees ? "size-4 rotate-90 transition-transform" : "size-4 transition-transform"} />
          Paires écartées ({liste.length})
        </button>
      </h2>
      {voirEcartees && (
        <ul className="flex flex-col gap-2" aria-label="Paires écartées">
          {liste.map((e) => (
            <li key={`${e.id_min}-${e.id_max}`} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card px-3 py-2">
              <span className="min-w-0 text-sm break-words">
                {e.nom_min ?? `#${e.id_min}`} · {e.nom_max ?? `#${e.id_max}`}
              </span>
              <Button variant="secondary" leadingIcon={RotateCcw} onClick={() => void retablir(e.id_min, e.id_max)}>
                Rétablir
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  ) : null;
  const banner = alertes || blocEcartees ? (
    <>
      {alertes}
      {blocEcartees}
    </>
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
      <SearchForm><input {...searchInputProps("fiche")} id="fiche_search" aria-label="Rechercher une fiche" placeholder="Rechercher…" className={nativeControlClass} value={q} onChange={(e) => setQ(e.target.value)} /></SearchForm>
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
                  <small className="text-sm break-words text-muted-foreground">{sub(r)}</small>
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
