/**
 * « Mes lettres de voiture » (accueil du chauffeur, port de front/ loadMesLv,
 * sélection, barre de sélection, glisser, suppression / annulation, corbeille).
 * Filtres en onglets segmentés (À signer / Signées / Corbeille, point L3).
 */
import { useQueryClient } from "@tanstack/react-query";
import { FileDown, Plus, RotateCcw, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { BrandButton } from "@/components/app/brand-button";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/app/page-state";
import { Sheet } from "@/components/app/sheet";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsItem } from "@/components/ui/tabs";
import { formatDateFr } from "@/lib/format";
import { filterLettresForView } from "@/lib/logic/lv-visibility";
import { notifyDeleted, notifyError, notifySuccess } from "@/lib/notify";
import { loadData, queryKeys, useChauffeurQuery, useClientsQuery, useCorbeilleQuery, useLettresQuery } from "@/lib/api/queries";
import type { LettreVoiture } from "@/lib/api/types";
import { COARSE_QUERY, useMediaQuery } from "@/lib/use-media-query";
import { useProfile } from "@/app/session";
import { useViewMode } from "@/app/view-mode";
import { exportLvPdf } from "@/features/pdf/lv-pdf";
import { startSignature } from "@/features/signature/sign-launcher";
import { deletionDoneText, describeSelectionDeletion, isSignable, lvRowTitle, plur, rowsForFilter, type MesLvFilter } from "./lv-list-logic";
import { LvRow } from "./lv-row";
import { normalizeText } from "@/features/today/today-logic";
import { nativeControlClass } from "@/components/app/form-field";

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

  const lettres = useLettresQuery();
  const corbeille = useCorbeilleQuery(filter === "corbeille");
  const clients = useClientsQuery();
  const chauffeur = useChauffeurQuery(profile?.email);

  const visible = useMemo(
    () => filterLettresForView(lettres.data ?? [], { mode, email: profile?.email ?? null }),
    [lettres.data, mode, profile?.email],
  );
  const [q, setQ] = useState("");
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
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <PageHeader
        title={bureau ? "Lettres de voiture" : "Mes lettres de voiture"}
        titleId="page-title"
        actions={
          <BrandButton leadingIcon={Plus} onClick={() => navigate("/today", { state: { nouvelle: true } })}>
            Nouvelle lettre de voiture
          </BrandButton>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs aria-label="Filtrer les lettres" selectedIndex={FILTERS.findIndex((f) => f.id === filter)} onSelect={(i) => changeFilter(FILTERS[i]!.id)}>
          {FILTERS.map((f, i) => (
            <TabsItem key={f.id} index={i} label={f.label} />
          ))}
        </Tabs>
        {bureau && filter !== "corbeille" && (
          <input type="search" aria-label="Rechercher une lettre" placeholder="Numéro, client…" className={`${nativeControlClass} max-w-xs`} value={q} onChange={(e) => setQ(e.target.value)} />
        )}
        {filter === "a-signer" && signables.length > 0 && (
          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={allChecked}
              indeterminate={!allChecked && selection.size > 0}
              onCheckedChange={(c) => setSelection(c ? new Map(signables.map((lv) => [lv.id, lv])) : new Map())}
            />
            Tout sélectionner
          </label>
        )}
      </div>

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
      ) : (
        <ul className={hasSelection ? "flex flex-col gap-2 pb-24 md:pb-0" : "flex flex-col gap-2"} aria-label={filter === "signees" ? "Lettres signées" : "Lettres à signer"}>
          {rows.map((lv) => (
            <LvRow
              key={lv.id}
              lv={lv}
              title={lvRowTitle(lv, refs)}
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
