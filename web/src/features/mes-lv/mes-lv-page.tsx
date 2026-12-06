/**
 * « Mes lettres de voiture » (accueil du chauffeur, port de front/ loadMesLv,
 * sélection, barre de sélection, glisser, suppression / annulation, corbeille).
 * Filtres en onglets segmentés (À signer / Signées / Corbeille, point L3).
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { FileDown, PenLine, RotateCcw, Trash2 } from "lucide-react";
import { lazy, Suspense, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { BrandButton, BrandOutlineButton } from "@/components/app/brand-button";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/app/page-state";
import { Sheet } from "@/components/app/sheet";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsItem } from "@/components/ui/tabs";
import { formatDateFr } from "@/lib/format";
import { filterLettresForView } from "@/lib/logic/lv-visibility";
import { notifyDeleted, notifyError, notifySuccess } from "@/lib/notify";
import { loadData, queryKeys, useChauffeurQuery, useClientsQuery, useCorbeilleQuery, useLettresQuery, useCamionsQuery } from "@/lib/api/queries";
import type { LettreVoiture } from "@/lib/api/types";
import { COARSE_QUERY, useMediaQuery } from "@/lib/use-media-query";
import { useProfile } from "@/app/session";
import { useViewMode } from "@/app/view-mode";
import { exportLvPdf } from "@/features/pdf/lv-pdf";
import { startSignature } from "@/features/signature/sign-launcher";
import { deletionDoneText, describeSelectionDeletion, isSignable, lvClientName, lvRowTitle, plur, rowsForFilter, signatureManageState, type MesLvFilter } from "./lv-list-logic";
import { LvRow } from "./lv-row";
import { useCollapsibleSearch } from "@/components/app/collapsible-search";
import { TABLE_QUERY, TONE_CLASS_LITE, type Tone } from "./lv-tone";
// Tableau (DataTable @fluid) chargé seulement en vue Bureau sur ordinateur : le chauffeur ne le télécharge pas.
const EntityList = lazy(async () => ({ default: (await import("@/components/app/entity-list")).EntityList })) as unknown as typeof import("@/components/app/entity-list").EntityList;
import { lvBadge } from "@/lib/logic/status-labels";

/** Statut -> teinte de pastille (mêmes familles que les cartes). */
const STATUT_TONE: Record<string, Tone> = { brouillon: "neutral", preparee: "neutral", en_cours: "neutral", a_signer: "soon", envoyee: "soon", signee: "ok", echec: "expired", annulee: "neutral" };
import { normalizeText } from "@/features/today/today-logic";

const FILTERS: Array<{ id: MesLvFilter; label: string }> = [
  { id: "a-signer", label: "À signer" },
  { id: "signees", label: "Signées" },
  { id: "corbeille", label: "Corbeille" },
];

const MOTIFS = [
  { value: "doublon", label: "Doublon" },
  { value: "erreur", label: "Erreur" },
  { value: "autre", label: "Autre" },
];

/** `bureau` : écran « Lettres de voiture » de la vue Bureau (toutes les lettres, recherche). */
export function MesLvPage({ bureau = false }: { bureau?: boolean } = {}) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const profile = useProfile();
  const { mode } = useViewMode();
  const [filter, setFilter] = useState<MesLvFilter>("a-signer");
  const [selection, setSelection] = useState<Map<LettreVoiture["id"], LettreVoiture>>(new Map());
  const [openSwipe, setOpenSwipe] = useState<LettreVoiture["id"] | null>(null);
  const [deletion, setDeletion] = useState<LettreVoiture[] | null>(null);
  const [motif, setMotif] = useState("doublon");
  const [busy, setBusy] = useState(false);
  const coarse = useMediaQuery(COARSE_QUERY);
  const wide = useMediaQuery(TABLE_QUERY);
  const camions = useCamionsQuery();
  const chauffeurs = useQuery({ queryKey: ["bureau", "chauffeurs"], queryFn: async () => (await loadData()).listChauffeurs(), enabled: bureau });
  // (cartes mobiles du bureau et tableau partagent ces deux libellés)
  const chauffeurNom = (lv: LettreVoiture) => chauffeurs.data?.find((c) => String(c.id) === String(lv.chauffeur_id))?.nom ?? "";
  const camionImmat = (lv: LettreVoiture) => camions.data?.find((c) => String(c.id) === String(lv.camion_id))?.immatriculation ?? "";

  const lettres = useLettresQuery();
  const corbeille = useCorbeilleQuery(filter === "corbeille");
  const clients = useClientsQuery();
  const chauffeur = useChauffeurQuery(profile?.email);

  const visible = useMemo(
    () => filterLettresForView(lettres.data ?? [], { mode, email: profile?.email ?? null }),
    [lettres.data, mode, profile?.email],
  );
  const [q, setQ] = useState("");
  const search = useCollapsibleSearch({ value: q, onChange: setQ, label: "Rechercher une lettre", placeholder: "Numéro, client…", className: "max-w-xs" });
  const refsForSearch = { clients: clients.data ?? [] };
  const nq = normalizeText(q);
  const rows = (filter === "corbeille" ? [] : rowsForFilter(visible, filter)).filter((lv) => !nq || normalizeText(`${lvRowTitle(lv, refsForSearch)} ${lv.numero ?? ""}`).includes(nq));
  const trash = useMemo(
    () => filterLettresForView(corbeille.data ?? [], { mode, email: profile?.email ?? null }),
    [corbeille.data, mode, profile?.email],
  );
  const refs = { clients: clients.data ?? [] };
  const signables = rows.filter(isSignable);
  const allChecked = signables.length > 0 && signables.every((lv) => selection.has(lv.id));

  const changeFilter = (f: MesLvFilter) => {
    setFilter(f);
    setSelection(new Map()); // recharger la liste vide la sélection
    setOpenSwipe(null);
  };

  const toggle = (lv: LettreVoiture, checked: boolean) =>
    setSelection((prev) => {
      const next = new Map(prev);
      if (checked) next.set(lv.id, lv);
      else next.delete(lv.id);
      return next;
    });

  const refresh = () => qc.invalidateQueries({ queryKey: queryKeys.lettres }).then(() => qc.invalidateQueries({ queryKey: queryKeys.corbeille }));

  const sign = (lvs: LettreVoiture[]) => {
    startSignature(lvs);
  };

  const onAction = (lv: LettreVoiture, key: "signer" | "pdf" | "corbeille") => {
    if (key === "pdf") void exportLvPdf(lv, chauffeur.data?.id ?? null);
    else if (key === "signer") sign([lv]);
    else openDeletion([lv]);
  };

  const openDeletion = (lvs: LettreVoiture[]) => {
    setMotif("doublon");
    setDeletion(lvs);
  };

  const plan = deletion ? describeSelectionDeletion(deletion) : null;

  const confirmDeletion = async () => {
    if (!deletion || !plan?.actionable) return setDeletion(null);
    setBusy(true);
    try {
      const data = await loadData();
      const ids = deletion.map((lv) => lv.id);
      const res = await data.rpcLvSupprimerLot(ids, plan.needsMotif ? motif : null, null);
      setDeletion(null);
      setSelection(new Map());
      await refresh();
      const text = deletionDoneText(res);
      const restorable = plan.corbeille.map((lv) => lv.id);
      if (restorable.length && !plan.annulee.length) {
        // Brouillons seulement : annulation possible (restauration depuis la corbeille).
        notifyDeleted(text, async () => {
          try {
            for (const id of restorable) await data.rpcLvRestaurer(id);
            await refresh();
          } catch {
            notifyError("Restauration impossible. Réessayez depuis la corbeille.");
          }
        });
      } else {
        notifySuccess(text);
      }
    } catch {
      notifyError("Suppression impossible. Vérifiez le réseau puis réessayez.");
    } finally {
      setBusy(false);
    }
  };

  const restore = async (lv: LettreVoiture) => {
    try {
      await (await loadData()).rpcLvRestaurer(lv.id);
      await refresh();
      notifySuccess("Brouillon restauré.");
    } catch {
      notifyError("Restauration impossible. Vérifiez le réseau puis réessayez.");
    }
  };

  const selected = [...selection.values()];
  const hasSelection = selected.length > 0 && filter === "a-signer";

  return (
    <div className={`mx-auto flex flex-col gap-4 ${bureau ? "max-w-6xl" : "max-w-3xl"}`}>
      <PageHeader
        title={bureau ? "Lettres de voiture" : "Mes lettres de voiture"}
        titleId="page-title"
        actions={
          <BrandOutlineButton onClick={() => navigate("/today", { state: { nouvelle: true } })}>
            Nouvelle lettre de voiture
          </BrandOutlineButton>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs aria-label="Filtrer les lettres" selectedIndex={FILTERS.findIndex((f) => f.id === filter)} onSelect={(i) => changeFilter(FILTERS[i]!.id)}>
          {FILTERS.map((f, i) => (
            <TabsItem key={f.id} index={i} label={f.label} />
          ))}
        </Tabs>
        {bureau && filter !== "corbeille" && wide && search.trigger}
        {filter === "a-signer" && signables.length > 0 && !(bureau && wide) && (
          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={allChecked}
              indeterminate={!allChecked && selection.size > 0}
              onCheckedChange={(c) => setSelection(c ? new Map(signables.map((lv) => [lv.id, lv])) : new Map())}
            />
            Tout sélectionner
          </label>
        )}
        {bureau && filter !== "corbeille" && !wide && search.trigger}
      </div>
      {bureau && filter !== "corbeille" && search.panel}

      {filter === "corbeille" ? (
        corbeille.isPending ? (
          <LoadingState rows={2} />
        ) : corbeille.isError ? (
          <ErrorState title="Impossible de charger la corbeille" onRetry={() => void corbeille.refetch()} />
        ) : trash.length === 0 ? (
          <EmptyState icon={Trash2} title="Corbeille vide" description="Les brouillons supprimés restent restaurables 30 jours." />
        ) : (
          <ul className="flex flex-col gap-2" aria-label="Corbeille">
            {trash.map((lv) => (
              <li key={lv.id} className="flex items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{lvRowTitle(lv, refs)}</span>
                  <span className="text-sm text-muted-foreground">{formatDateFr(lv.date_etablissement)}</span>
                </span>
                <Button variant="secondary" leadingIcon={RotateCcw} onClick={() => void restore(lv)}>
                  Restaurer
                </Button>
              </li>
            ))}
          </ul>
        )
      ) : lettres.isPending ? (
        <LoadingState />
      ) : lettres.isError ? (
        <ErrorState title="Impossible de charger vos lettres" description="Vous êtes peut-être hors ligne. Réessayez quand le réseau revient." onRetry={() => void lettres.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState
          title={filter === "signees" ? "Aucune lettre signée" : "Aucune lettre de voiture à signer"}
          description={filter === "signees" ? "Les lettres signées apparaîtront ici." : "Créez la lettre du jour avec « Nouvelle lettre de voiture »."}
        />
      ) : bureau && wide ? (
        // Vue Bureau sur ordinateur : tableau (décision Manu), mêmes actions que les cartes.
        <div className={hasSelection ? "pb-24 md:pb-0" : undefined}>
          <Suspense fallback={<LoadingState />}>
          <EntityList<LettreVoiture>
            label={filter === "signees" ? "Lettres signées" : "Lettres à signer"}
            rows={rows}
            rowKey={(lv) => lv.id}
            columns={[
              { id: "numero", header: "N°", cell: (lv) => lv.numero ?? "Brouillon", sort: (lv) => lv.numero ?? "", className: "whitespace-nowrap" },
              { id: "date", header: "Date", cell: (lv) => formatDateFr(lv.date_etablissement), sort: (lv) => lv.date_etablissement ?? "", className: "tabular-nums whitespace-nowrap" },
              { id: "client", header: "Client", cell: (lv) => lvClientName(lv, refs), sort: (lv) => lvClientName(lv, refs), grow: true },
              { id: "chauffeur", header: "Chauffeur", cell: chauffeurNom, sort: chauffeurNom },
              { id: "camion", header: "Camion", cell: camionImmat, sort: camionImmat, className: "whitespace-nowrap" },
              { id: "statut", header: "Statut", cell: (lv) => <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${TONE_CLASS_LITE[STATUT_TONE[lvBadge(lv).cls ?? ""] ?? "neutral"]}`}>{lvBadge(lv).label}</span>, sort: (lv) => lvBadge(lv).label, className: "whitespace-nowrap" },
            ]}
            cardTitle={(lv) => lvRowTitle(lv, refs)}
            onOpen={(lv) => navigate("/today", { state: { lvId: lv.id } })}
            openLabel={(lv) => lvRowTitle(lv, refs)}
            select={{ can: (lv) => filter === "a-signer" && isSignable(lv), is: (lv) => selection.has(lv.id), onChange: (lv, c) => toggle(lv, c) }}
            actions={[
              { label: "Signer", icon: PenLine, onSelect: (lv) => onAction(lv, "signer"), hidden: (lv) => !(filter === "a-signer" && isSignable(lv)) && !signatureManageState(lv) },
              { label: "Exporter en PDF", icon: FileDown, onSelect: (lv) => onAction(lv, "pdf") },
              { label: "Supprimer", icon: Trash2, destructive: true, onSelect: (lv) => onAction(lv, "corbeille"), hidden: (lv) => lv.statut === "signee" },
            ]}
            emptyTitle="Aucune lettre de voiture."
          />
          </Suspense>
        </div>
      ) : (
        <ul className={hasSelection ? "flex flex-col gap-2 pb-24 md:pb-0" : "flex flex-col gap-2"} aria-label={filter === "signees" ? "Lettres signées" : "Lettres à signer"}>
          {rows.map((lv) => (
            <LvRow
              key={lv.id}
              lv={lv}
              title={bureau ? (lv.numero ?? "Brouillon") : lvRowTitle(lv, refs)}
              lines={bureau ? [lvClientName(lv, refs), [chauffeurNom(lv), camionImmat(lv)].filter(Boolean).join(" · ")] : undefined}
              signable={filter === "a-signer" && isSignable(lv)}
              selected={selection.has(lv.id)}
              onSelect={(c) => toggle(lv, c)}
              onOpen={() => navigate("/today", { state: { lvId: lv.id } })}
              onAction={(k) => onAction(lv, k)}
              swipeEnabled={coarse}
              isOpen={openSwipe === lv.id}
              onSwipeOpenChange={(o) => setOpenSwipe(o ? lv.id : null)}
            />
          ))}
        </ul>
      )}

      {hasSelection && (
        <div
          role="region"
          aria-label="Sélection"
          className="fixed inset-x-0 bottom-0 z-[35] flex items-center gap-2 border-t bg-surface-3 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:sticky md:bottom-4 md:rounded-xl md:border md:shadow-lg"
        >
          <span className="text-sm text-muted-foreground">{plur(selected.length, "lettre sélectionnée", "lettres sélectionnées")}</span>
          <span className="ml-auto flex items-center gap-1">
            {selected.length === 1 && (
              <Button variant="ghost" size="icon" aria-label="Exporter en PDF" onClick={() => void exportLvPdf(selected[0]!, chauffeur.data?.id ?? null)}>
                <FileDown />
              </Button>
            )}
            <Button variant="ghost" size="icon" aria-label="Supprimer la sélection" className="text-destructive" onClick={() => openDeletion(selected)}>
              <Trash2 />
            </Button>
            <BrandButton onClick={() => sign(selected)}>Signer</BrandButton>
          </span>
        </div>
      )}

      <Sheet
        open={deletion !== null}
        onOpenChange={(o) => !o && setDeletion(null)}
        title={plan && plan.annulee.length && !plan.corbeille.length ? "Annuler la lettre" : "Supprimer"}
        description={plan?.text}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeletion(null)}>
              Garder
            </Button>
            <Button variant="destructive" className="text-destructive" disabled={!plan?.actionable} loading={busy} onClick={() => void confirmDeletion()}>
              {plan?.needsMotif ? "Annuler la lettre" : "Supprimer"}
            </Button>
          </>
        }
      >
        {plan?.needsMotif && (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-sm font-medium">Motif de l'annulation</legend>
            <p className="text-sm text-muted-foreground">Une lettre numérotée n'est jamais effacée : elle est annulée et reste tracée.</p>
            <div className="flex flex-wrap gap-2">
              {MOTIFS.map((m) => (
                <Button key={m.value} variant={motif === m.value ? "primary" : "secondary"} aria-pressed={motif === m.value} onClick={() => setMotif(m.value)}>
                  {m.label}
                </Button>
              ))}
            </div>
          </fieldset>
        )}
      </Sheet>
    </div>
  );
}
