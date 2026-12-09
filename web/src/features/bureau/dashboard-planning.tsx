import { CARTE, LIGNE, LIGNE_INTERIEUR, PILE_PAGE } from "@/components/app/surface";
import { Etiquette } from "@/components/app/etiquette";
import { ListToolbar } from "@/components/app/list-toolbar";
import { TextAction } from "@/components/app/text-action";
/**
 * Tableau de bord (port de front/ loadDashboard, app.js 1513-1570) et
 * Planning (loadPlanning, app.js 3961-4032).
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ClipboardList, NotebookPen, Send } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { useProfile } from "@/app/session";
import { AutoField } from "@/components/app/auto-field";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/app/page-state";
import { Checkbox } from "@/components/ui/checkbox";
import { loadData, useCamionsQuery, useClientsQuery, useProjetsQuery } from "@/lib/api/queries";
import type { LettreVoiture } from "@/lib/api/types";
import { formatDateFr } from "@/lib/format";
import { notifyError, notifySuccess } from "@/lib/notify";
import { patchRemote } from "@/lib/offline/sync";
import { cn } from "@/lib/utils";
import { alerteJours, dashboardAlertes } from "./bureau-logic";
import { useReglages } from "./use-reglages";
import { TYPO } from "@/lib/typo";

const data = loadData;
const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const plur = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

/* --------------------------------------------------------- Tableau de bord */
export function DashboardPage() {
  const profile = useProfile();
  const roles = profile?.roles ?? [];
  const bureau = roles.includes("bureau");
  const [today] = useState(todayIso);
  const lvToday = useQuery({ queryKey: ["bureau", "lv-jour", today], queryFn: async () => (await data()).listLettresVoiture({ date: today }), enabled: bureau });
  const camions = useCamionsQuery();
  const chauffeurs = useQuery({ queryKey: ["bureau", "chauffeurs"], queryFn: async () => (await data()).listChauffeurs(), enabled: bureau });
  const reglages = useReglages();
  const alertes = dashboardAlertes(camions.data ?? [], chauffeurs.data ?? [], alerteJours(reglages.data));
  const nom = profile?.nom || profile?.email || "";

  const tiles = [
    { n: lvToday.data?.length, label: "Lettres de voiture aujourd'hui" },
    { n: camions.data?.length, label: "Camions actifs" },
    { n: chauffeurs.data?.filter((c) => c.actif).length, label: "Chauffeurs actifs" },
  ];

  return (
    <div className={cn("mx-auto max-w-6xl", PILE_PAGE)}>
      <PageHeader title="Tableau de bord" titleId="page-title" description={nom ? `Bonjour ${nom}.` : undefined} />
      {roles.includes("chauffeur") && (
        <div className="grid gap-3 md:grid-cols-2">
          {[
            { to: "/today", icon: NotebookPen, title: "Lettre de voiture du jour", text: "Ouvrir la lettre de voiture d'aujourd'hui" },
            { to: "/mes-lv", icon: ClipboardList, title: "Mes lettres de voiture", text: "Historique de mes lettres de voiture" },
          ].map((c) => (
            <Link key={c.to} to={c.to} className={cn(CARTE, "flex items-start gap-3 outline-none hover:bg-hover focus-visible:ring-1 focus-visible:ring-[color:var(--focus-ring)]")}>
              <c.icon className="size-6 shrink-0" aria-hidden="true" />
              <span className="flex flex-col gap-0.5">
                <strong className="font-semibold">{c.title}</strong>
                <span className="text-sm text-muted-foreground">{c.text}</span>
              </span>
            </Link>
          ))}
        </div>
      )}
      {bureau && (
        <>
          <section aria-labelledby="dash-synthese" className="flex flex-col gap-3">
            <h2 id="dash-synthese" className={TYPO.titreSection}>
              Synthèse
            </h2>
            {/* Mobile : trois tuiles compactes côte à côte (au lieu de trois cartes hautes empilées). */}
            <div className="grid grid-cols-3 gap-2 sm:gap-3">
              {tiles.map((t) => (
                <div key={t.label} className={cn(CARTE, "flex flex-col gap-1 max-sm:p-3")}>
                  <strong className="text-2xl font-semibold tabular-nums sm:text-3xl">{t.n ?? "…"}</strong>
                  <span className="text-sm leading-snug text-muted-foreground">{t.label}</span>
                </div>
              ))}
            </div>
          </section>
          <section aria-labelledby="dash-alertes" className="flex flex-col gap-3">
            <h2 id="dash-alertes" className={TYPO.titreSection}>
              Alertes échéances
            </h2>
            {camions.isPending || chauffeurs.isPending ? (
              <p className="text-sm text-muted-foreground">Chargement…</p>
            ) : alertes.length === 0 ? (
              <p className="text-sm text-muted-foreground">Aucune échéance proche.</p>
            ) : (
              <ul className="flex flex-col gap-2" aria-label="Alertes échéances">
                {alertes.map((r) => {
                  const expired = r.j < 0;
                  return (
                    // Ligne de liste standard + étiquette d'état (plus de fond coloré ni de barre latérale).
                    <li
                      key={`${r.sujet}-${r.detail}`}
                      className={cn(LIGNE, LIGNE_INTERIEUR, "flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-2")}
                    >
                      <span className="flex flex-col">
                        <span className="font-medium">{r.sujet}</span>
                        <span className="text-sm text-muted-foreground">{r.detail}</span>
                      </span>
                      <Etiquette ton={expired ? "alerte" : "attention"}>
                        {expired ? "Expiré : " : ""}
                        {formatDateFr(r.date)} ({r.j} j)
                      </Etiquette>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ Planning */
export function PlanningPage() {
  const qc = useQueryClient();
  const key = ["bureau", "planning"];
  const rows = useQuery({ queryKey: key, queryFn: async () => (await data()).listPlanningLv(), structuralSharing: false });
  const camions = useCamionsQuery();
  const chauffeurs = useQuery({ queryKey: ["bureau", "chauffeurs"], queryFn: async () => (await data()).listChauffeurs() });
  const projets = useProjetsQuery();
  const clients = useClientsQuery();
  const [selection, setSelection] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);

  const clientOf = (lv: LettreVoiture) => {
    const p = projets.data?.find((x) => String(x.id) === String(lv.projet_id));
    return p ? clients.data?.find((c) => String(c.id) === String(p.client_id))?.raison_sociale : null;
  };
  const save = (lv: LettreVoiture, field: keyof LettreVoiture, value: unknown) =>
    patchRemote("lettres_voiture", lv.id, { [field]: value }).then(() => qc.setQueryData<LettreVoiture[]>(key, (r) => r?.map((x) => (x.id === lv.id ? { ...x, [field]: value } : x))));
  const toId = (v: unknown) => (v == null || v === "" ? null : Number(v));
  const opts = <T extends { id: string | number }>(list: T[] | undefined, label: (r: T) => string) => (list ?? []).map((r) => ({ value: String(r.id), label: label(r) }));

  const envoyer = async () => {
    const ids = [...selection];
    if (!ids.length) return;
    setBusy(true);
    try {
      const res = await (await data()).workerEnvoiGroupe(ids);
      const n = Array.isArray(res.lv) ? res.lv.length : ids.length;
      notifySuccess(`Envoi déclenché manuellement pour ${plur(n, "lettre de voiture", "lettres de voiture")}.`);
      setSelection(new Set());
      await qc.invalidateQueries({ queryKey: key });
    } catch (e) {
      notifyError(`Le service n'a pas répondu : ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={cn("mx-auto max-w-6xl", PILE_PAGE)}>
      <PageHeader title="Planning" titleId="page-title" description="Lettres de voiture préparées par le bureau, pas encore de tour." />
      {/* Barre d'outils de liste (modèle de la Liste) : état de la sélection, action en texte. */}
      <ListToolbar
        label="Sélection"
        className="flex-wrap gap-x-3 [&>div]:min-w-fit"
        search={
          <span className="text-sm whitespace-nowrap text-muted-foreground" aria-live="polite">
            {selection.size} sélectionnée(s)
          </span>
        }
        actions={
          <TextAction icon={Send} disabled={selection.size === 0 || busy} aria-busy={busy || undefined} onClick={() => void envoyer()}>
            Envoi groupé en signature
          </TextAction>
        }
      />
      {rows.isPending ? (
        <LoadingState label="Chargement…" rows={3} />
      ) : rows.isError ? (
        <ErrorState title="Impossible de charger le planning" onRetry={() => void rows.refetch()} />
      ) : !rows.data?.length ? (
        <EmptyState title="Aucune lettre de voiture préparée." />
      ) : (
        <ul className="flex flex-col gap-3" aria-label="Lettres préparées">
          {rows.data.map((lv) => {
            const title = lv.numero || `Lettre de voiture préparée - ${formatDateFr(lv.date_etablissement)}`;
            const id = String(lv.id);
            return (
              <li key={id} className={cn(CARTE, "flex flex-col gap-3")}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex flex-col">
                    <h2 className={TYPO.titreCarte}>{title}</h2>
                    <span className="text-sm text-muted-foreground">{clientOf(lv) || "Client non défini"}</span>
                  </div>
                  <label className="flex min-h-12 items-center gap-2 text-sm">
                    <Checkbox
                      checked={selection.has(id)}
                      aria-label={`Envoyer ${title}`}
                      onCheckedChange={(on) => {
                        const next = new Set(selection);
                        if (on) next.add(id);
                        else next.delete(id);
                        setSelection(next);
                      }}
                    />
                    Envoyer
                  </label>
                </div>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <AutoField label="Date" type="date" value={lv.date_etablissement} onSave={(v) => save(lv, "date_etablissement", v)} />
                  <AutoField label="Camion" type="select" value={lv.camion_id != null ? String(lv.camion_id) : null} options={opts(camions.data, (c) => c.immatriculation)} onSave={(v) => save(lv, "camion_id", toId(v))} />
                  <AutoField label="Chauffeur" type="select" value={lv.chauffeur_id != null ? String(lv.chauffeur_id) : null} options={opts(chauffeurs.data, (c) => c.nom)} onSave={(v) => save(lv, "chauffeur_id", toId(v))} />
                  <AutoField label="Projet" type="select" value={lv.projet_id != null ? String(lv.projet_id) : null} options={opts(projets.data, (p) => p.nom || p.ref_contrat || `Projet #${p.id}`)} onSave={(v) => save(lv, "projet_id", toId(v))} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
