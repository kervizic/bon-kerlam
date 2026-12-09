/**
 * « Mes lettres de voiture » (accueil du chauffeur, port de front/ loadMesLv,
 * sélection, barre de sélection, glisser, annulation avec motif).
 * Filtres en onglets segmentés (À signer / Signées / Annulées ; 0041 : plus de corbeille).
 */
import { correspond } from "@/lib/logic/recherche";
import { IconAction } from "@/components/app/icon-action";
import { InfoPopover } from "@/components/app/info-popover";
import { ONGLETS_SANS_PASTILLE } from "@/lib/tabs-style";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, FileDown, PenLine, Trash2 } from "lucide-react";
import { lazy, Suspense, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { BrandButton, BrandOutlineButton } from "@/components/app/brand-button";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/app/page-state";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsItem } from "@/components/ui/tabs";
import { formatDateFr } from "@/lib/format";
import { filterLettresForView } from "@/lib/logic/lv-visibility";
import { notifyInfo, notifySuccess } from "@/lib/notify";
import { loadData, queryKeys, useChauffeurQuery, useClientsQuery, useContactsQuery, useAnnuleesQuery, useLettresQuery, useCamionsQuery, useProjetsQuery } from "@/lib/api/queries";
import { lvCompleteness } from "@/lib/logic/completeness";
import type { LettreVoiture } from "@/lib/api/types";
import { COARSE_QUERY, useMediaQuery } from "@/lib/use-media-query";
import { useProfile } from "@/app/session";
import { useViewMode } from "@/app/view-mode";
import { exportLvPdf } from "@/features/pdf/lv-pdf";
import { startSignature } from "@/features/signature/sign-launcher";
import { deletionDoneText, isSignable, lvClientName, lvRowTitle, plur, rowsForFilter, signatureManageState, type MesLvFilter } from "./lv-list-logic";
import { AnnulationSheet } from "./annulation-sheet";
import { LvRow, LvStatusText } from "./lv-row";
import { useCollapsibleSearch } from "@/components/app/collapsible-search";
import { TABLE_QUERY } from "./lv-tone";
// Tableau (DataTable @fluid) chargé seulement en vue Bureau sur ordinateur : le chauffeur ne le télécharge pas.
const EntityList = lazy(async () => ({ default: (await import("@/components/app/entity-list")).EntityList })) as unknown as typeof import("@/components/app/entity-list").EntityList;
import { lvBadge } from "@/lib/logic/status-labels";

/** Statut -> teinte de pastille (mêmes familles que les cartes). */

const FILTERS: Array<{ id: MesLvFilter; label: string }> = [
  { id: "a-signer", label: "À signer" },
  { id: "signees", label: "Signées" },
  { id: "annulees", label: "Annulées" },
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
  const coarse = useMediaQuery(COARSE_QUERY);
  const wide = useMediaQuery(TABLE_QUERY);
  const camions = useCamionsQuery();
  const chauffeurs = useQuery({ queryKey: ["bureau", "chauffeurs"], queryFn: async () => (await loadData()).listChauffeurs(), enabled: bureau });
  // (cartes mobiles du bureau et tableau partagent ces deux libellés)
  const chauffeurNom = (lv: LettreVoiture) => chauffeurs.data?.find((c) => String(c.id) === String(lv.chauffeur_id))?.nom ?? "";
  const camionImmat = (lv: LettreVoiture) => camions.data?.find((c) => String(c.id) === String(lv.camion_id))?.immatriculation ?? "";

  const lettres = useLettresQuery();
  const annulees = useAnnuleesQuery(filter === "annulees");
  const clients = useClientsQuery();
  const contacts = useContactsQuery();
  const chauffeur = useChauffeurQuery(profile?.email);

  const visible = useMemo(
    () => filterLettresForView(lettres.data ?? [], { mode, email: profile?.email ?? null }),
    [lettres.data, mode, profile?.email],
  );
  const [q, setQ] = useState("");
  const search = useCollapsibleSearch({ value: q, onChange: setQ, label: "Rechercher une lettre", placeholder: "Chauffeur, client, numéro…", className: "max-w-xs" });
  const refsForSearch = { clients: clients.data ?? [] };
  const projets = useProjetsQuery();
  // Recherche par morceaux (Manu 09/12/2026) : chauffeur (bureau), client, numéro, date,
  // projet, contact, camion ; chaque morceau doit se retrouver quelque part.
  const texteRecherche = (lv: LettreVoiture) =>
    [
      bureau ? chauffeurNom(lv) : "",
      lvRowTitle(lv, refsForSearch),
      lvClientName(lv, refsForSearch),
      lv.numero ?? "",
      formatDateFr(lv.date_etablissement),
      lv.date_etablissement ?? "",
      projets.data?.find((p) => String(p.id) === String(lv.projet_id))?.nom ?? "",
      contacts.data?.find((c) => String(c.id) === String(lv.contact_id))?.nom ?? "",
      camionImmat(lv),
    ].join(" ");
  const rows = (filter === "annulees" ? [] : rowsForFilter(visible, filter)).filter((lv) => correspond(texteRecherche(lv), q));
  const annuleesVues = useMemo(
    () => filterLettresForView(annulees.data ?? [], { mode, email: profile?.email ?? null }),
    [annulees.data, mode, profile?.email],
  );
  // « Nouvelle lettre » seulement si le bon en cours a au moins un tour (0039 :
  // un seul bon vierge par chauffeur). On vérifie les tours des seules lettres
  // « en cours » non préparées du chauffeur (peu nombreuses).
  const enCours = bureau ? [] : visible.filter((lv) => lv.statut === "en_cours" && !lv.preparee && String(lv.chauffeur_id) === String(chauffeur.data?.id ?? ""));
  const bonVierge = useQuery({
    queryKey: ["bon-vierge", enCours.map((lv) => lv.id).join(",")],
    queryFn: async () => {
      const d = await loadData();
      for (const lv of enCours) if ((await d.getTours(lv.id)).length === 0) return true;
      return false;
    },
    enabled: !bureau && enCours.length > 0,
  });
  const vierge = !bureau && enCours.length > 0 && bonVierge.data === true;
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

  const refresh = () => qc.invalidateQueries({ queryKey: queryKeys.lettres });

  /**
   * Champs obligatoires pour signer (liste de la bêta, lib/logic/completeness).
   * Une lettre incomplète (terminée ou non) ne part pas en signature, même
   * groupée : elle est écartée et signalée, les autres partent (Manu 08/12/2026).
   */
  const aCompleter = (lv: LettreVoiture) =>
    !signatureManageState(lv) &&
    lvCompleteness({ ...lv } as unknown as Parameters<typeof lvCompleteness>[0], [], { clients: clients.data ?? [], contacts: contacts.data ?? [] } as unknown as Parameters<typeof lvCompleteness>[2]).length > 0;
  const sign = (lvs: LettreVoiture[]) => {
    const ecartees = lvs.filter(aCompleter);
    const prets = lvs.filter((lv) => !ecartees.includes(lv));
    if (ecartees.length) {
      const noms = ecartees.map((lv) => lv.numero ?? lvRowTitle(lv, refs)).join(", ");
      notifyInfo(
        `${noms} : à compléter avant la signature, ${ecartees.length > 1 ? "non envoyées" : "non envoyée"}. Ouvrez la lettre${ecartees.some((lv) => lv.statut === "a_signer") ? " puis « Rouvrir pour corriger »" : ""}.`,
      );
    }
    if (prets.length) startSignature(prets);
  };

  const onAction = (lv: LettreVoiture, key: "signer" | "pdf" | "annuler") => {
    if (key === "pdf") void exportLvPdf(lv, chauffeur.data?.id ?? null);
    else if (key === "signer") sign([lv]);
    else openDeletion([lv]);
  };

  const openDeletion = (lvs: LettreVoiture[]) => setDeletion(lvs);

  const annulationFaite = async (res: { annulee?: number; ignore_signee?: number }) => {
    setDeletion(null);
    setSelection(new Map());
    await refresh();
    notifySuccess(deletionDoneText(res));
  };

  const selected = [...selection.values()];
  const hasSelection = selected.length > 0 && filter === "a-signer";

  return (
    <div className={`mx-auto flex flex-col gap-4 ${bureau ? "max-w-6xl" : "max-w-3xl"}`}>
      <PageHeader
        title={bureau ? "Lettres de voiture" : "Liste"}
        titleId="page-title"
        hideTitle={!bureau}
        actions={
          vierge ? undefined : (
            <BrandOutlineButton onClick={() => navigate("/today", { state: { nouvelle: true } })}>
              Nouvelle lettre de voiture
            </BrandOutlineButton>
          )
        }
      />

      {/* 360 px (bureau : onglets + loupe + ⓘ sur une ligne, Manu 09/12/2026) : marges
          internes des onglets et espacements réduits sous 380 px ; la zone tactile du ⓘ
          s'étend vers la droite sans sortir de l'écran ni empiéter sur la loupe (40 × 48 px). */}
      <div className="flex flex-wrap items-center justify-between gap-3 max-[379px]:gap-1">
        <Tabs className={`${ONGLETS_SANS_PASTILLE} max-[379px]:[&_[role=tab]]:!px-2`} aria-label="Filtrer les lettres" selectedIndex={FILTERS.findIndex((f) => f.id === filter)} onSelect={(i) => changeFilter(FILTERS[i]!.id)}>
          {FILTERS.map((f, i) => (
            <TabsItem key={f.id} index={i} label={f.label} />
          ))}
        </Tabs>
        <span className="ml-auto flex items-center gap-3 max-[379px]:gap-1">
          {bureau && filter !== "annulees" && wide && search.trigger}
          {bureau && filter !== "annulees" && !wide && search.trigger}
          {/* Aide du geste, en permanence (Manu 09/12/2026), tout à droite de la ligne des onglets. */}
          <InfoPopover label="Actions des lettres" side="bottom" className="max-[379px]:after:-left-1 max-[379px]:after:-right-4">
            {coarse
              ? "Glissez une lettre vers la gauche pour la signer, l'exporter en PDF ou l'annuler."
              : bureau && wide
                ? "Les icônes au bout de chaque ligne permettent d'annuler, d'exporter en PDF ou de signer."
                : "Survolez une lettre pour afficher ses actions : annuler, exporter en PDF, signer."}
          </InfoPopover>
        </span>
      </div>
      {bureau && filter !== "annulees" && search.panel}

      {filter === "a-signer" && signables.length > 0 && (
        // Sélection DANS la page, au-dessus de la liste (Manu 08/12/2026 : rien de
        // flottant). Toujours présente quand on peut signer : cocher une lettre ne
        // fait pas bouger la liste sous le doigt ; actions inactives sans sélection.
        // Passe impeccable : « Tout sélectionner » rangé DANS la barre (une ligne de
        // moins avant les lettres) ; tableau du bureau : sa propre case d'en-tête.
        <div role="region" aria-label="Sélection" className="flex min-h-12 items-center gap-2 rounded-xl border bg-card py-1.5 pr-2 pl-4">
          {!(bureau && wide) && (
            <Checkbox
              aria-label="Tout sélectionner"
              checked={allChecked}
              indeterminate={!allChecked && selection.size > 0}
              onCheckedChange={(c) => setSelection(c ? new Map(signables.map((lv) => [lv.id, lv])) : new Map())}
            />
          )}
          <span className="min-w-0 text-sm leading-tight text-muted-foreground">{selected.length ? plur(selected.length, "lettre sélectionnée", "lettres sélectionnées") : "Aucune lettre sélectionnée"}</span>
          <span className="ml-auto flex items-center gap-1">
            {selected.length === 1 && (
              <IconAction icon={FileDown} label="Exporter en PDF" onClick={() => void exportLvPdf(selected[0]!, chauffeur.data?.id ?? null)} />
            )}
            <IconAction icon={Trash2} label="Annuler la sélection" className="disabled:text-destructive" disabled={!hasSelection} onClick={() => openDeletion(selected)} tone="danger" />
            {/* Même forme grisée et active : contour, sans fond plein (passe impeccable). */}
            <BrandButton leadingIcon={PenLine} disabled={!hasSelection} className="disabled:bg-card" onClick={() => sign(selected)}>Signer</BrandButton>
          </span>
        </div>
      )}

      {filter === "annulees" ? (
        annulees.isPending ? (
          <LoadingState rows={2} />
        ) : annulees.isError ? (
          <ErrorState title="Impossible de charger les lettres annulées" onRetry={() => void annulees.refetch()} />
        ) : annuleesVues.length === 0 ? (
          <EmptyState icon={Ban} title="Aucune lettre annulée" description="Une lettre annulée garde son numéro et reste consultable ici." />
        ) : (
          <ul className="flex flex-col gap-2" aria-label="Lettres annulées">
            {annuleesVues.map((lv) => (
              <li key={lv.id}>
                <button
                  type="button"
                  onClick={() => navigate("/today", { state: { lvId: lv.id } })}
                  className="flex min-h-12 w-full flex-col gap-0.5 rounded-xl border bg-card px-4 py-3 text-left outline-none hover:bg-hover focus-visible:ring-1 focus-visible:ring-[color:var(--focus-ring)]"
                >
                  <span className="flex w-full items-baseline justify-between gap-3">
                    <span className="font-medium">{lv.numero ?? lvRowTitle(lv, refs)}</span>
                    <span className="text-sm text-muted-foreground tabular-nums">{formatDateFr(lv.date_etablissement)}</span>
                  </span>
                  <span className="text-sm">{lvClientName(lv, refs)}</span>
                  <span className="text-sm text-muted-foreground italic">
                    {/* Manu 09/12/2026 : le texte du motif s'il existe, rien sinon. */}
                    Annulée{lv.annulation_motif ? ` : ${lv.annulation_motif}` : ""}
                  </span>
                </button>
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
        <div>
          <Suspense fallback={<LoadingState />}>
          <EntityList<LettreVoiture>
            label={filter === "signees" ? "Lettres signées" : "Lettres à signer"}
            rows={rows}
            rowKey={(lv) => lv.id}
            columns={[
              { id: "numero", header: "N°", cell: (lv) => lv.numero ?? lvRowTitle(lv, refs), sort: (lv) => lv.numero ?? "", className: "whitespace-nowrap" },
              { id: "date", header: "Date", cell: (lv) => formatDateFr(lv.date_etablissement), sort: (lv) => lv.date_etablissement ?? "", className: "tabular-nums whitespace-nowrap" },
              { id: "client", header: "Client", cell: (lv) => lvClientName(lv, refs), sort: (lv) => lvClientName(lv, refs), grow: true },
              { id: "chauffeur", header: "Chauffeur", cell: chauffeurNom, sort: chauffeurNom },
              { id: "camion", header: "Camion", cell: camionImmat, sort: camionImmat, className: "whitespace-nowrap" },
              { id: "statut", header: "Statut", cell: (lv) => <LvStatusText lv={lv} />, sort: (lv) => lvBadge(lv).label, className: "whitespace-nowrap" },
            ]}
            cardTitle={(lv) => lvRowTitle(lv, refs)}
            onOpen={(lv) => navigate("/today", { state: { lvId: lv.id } })}
            openLabel={(lv) => lvRowTitle(lv, refs)}
            select={{ can: (lv) => filter === "a-signer" && isSignable(lv), is: (lv) => selection.has(lv.id), onChange: (lv, c) => toggle(lv, c) }}
            // Même ordre que le glisser (Manu 09/12/2026) : annuler, PDF, signer à droite.
            actions={[
              { label: "Annuler la lettre", icon: Trash2, destructive: true, onSelect: (lv) => onAction(lv, "annuler"), hidden: (lv) => lv.statut === "signee" },
              { label: "Exporter en PDF", icon: FileDown, onSelect: (lv) => onAction(lv, "pdf") },
              { label: "Signer", icon: PenLine, onSelect: (lv) => onAction(lv, "signer"), hidden: (lv) => !(filter === "a-signer" && isSignable(lv)) && !signatureManageState(lv) },
            ]}
            emptyTitle="Aucune lettre de voiture."
          />
          </Suspense>
        </div>
      ) : (
        <ul className="flex flex-col gap-2" aria-label={filter === "signees" ? "Lettres signées" : "Lettres à signer"}>
          {rows.map((lv, i) => (
            <LvRow
              key={lv.id}
              lv={lv}
              title={bureau ? (lv.numero ?? lvRowTitle(lv, refs)) : lvRowTitle(lv, refs)}
              // Bureau : le chauffeur sous le client (Manu 09/12/2026 : « on ne voit pas le chauffeur »).
              lines={bureau ? [lvClientName(lv, refs), chauffeurNom(lv)] : undefined}
              signable={filter === "a-signer" && isSignable(lv)}
              aCompleter={filter === "a-signer" && aCompleter(lv)}
              selected={selection.has(lv.id)}
              onSelect={(c) => toggle(lv, c)}
              onOpen={() => navigate("/today", { state: { lvId: lv.id } })}
              onAction={(k) => onAction(lv, k)}
              swipeEnabled={coarse}
              isOpen={openSwipe === lv.id}
              onSwipeOpenChange={(o) => setOpenSwipe(o ? lv.id : null)}
              hint={i === 0 && coarse}
            />
          ))}
        </ul>
      )}

      <AnnulationSheet lvs={deletion} onClose={() => setDeletion(null)} onDone={annulationFaite} />
    </div>
  );
}
