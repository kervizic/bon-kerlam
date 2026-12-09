/**
 * « Mes lettres de voiture » (accueil du chauffeur, port de front/ loadMesLv,
 * sélection, barre de sélection, glisser, annulation avec motif).
 * États « À signer / Signées / Annulées » : trois interrupteurs indépendants, mémorisés
 * sur l'appareil (Manu 09/12/2026) ; barre d'outils de liste : tout cocher, recherche
 * toujours visible, annuler, « Signer N » (n'agit que sur les lettres à signer).
 */
import { correspond } from "@/lib/logic/recherche";
import { IconAction } from "@/components/app/icon-action";
import { InfoPopover } from "@/components/app/info-popover";
import { ListSearch, ListToolbar, StateToggles } from "@/components/app/list-toolbar";
import { TextAction } from "@/components/app/text-action";
import { readStorage, writeStorage } from "@/lib/safe-storage";
import { STORAGE } from "@/lib/storage-keys";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, FileDown, PenLine, Trash2 } from "lucide-react";
import { lazy, Suspense, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { BrandOutlineButton } from "@/components/app/brand-button";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/app/page-state";
import { Checkbox } from "@/components/ui/checkbox";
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
import { basculerEtat, deletionDoneText, estASigner, ETATS_LV, lireEtats, lvClientName, lvRowTitle, plur, rowsForEtats, signatureManageState, type MesLvFilter } from "./lv-list-logic";
import { AnnulationSheet } from "./annulation-sheet";
import { LvRow, LvStatusText } from "./lv-row";
import { TABLE_QUERY } from "./lv-tone";
// Tableau (DataTable @fluid) chargé seulement en vue Bureau sur ordinateur : le chauffeur ne le télécharge pas.
const EntityList = lazy(async () => ({ default: (await import("@/components/app/entity-list")).EntityList })) as unknown as typeof import("@/components/app/entity-list").EntityList;
import { lvBadge } from "@/lib/logic/status-labels";


/** `bureau` : écran « Lettres de voiture » de la vue Bureau (toutes les lettres, recherche). */
export function MesLvPage({ bureau = false }: { bureau?: boolean } = {}) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const profile = useProfile();
  const { mode } = useViewMode();
  const [etats, setEtats] = useState<MesLvFilter[]>(() => lireEtats(readStorage(STORAGE.local.lvEtats)));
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
  const annulees = useAnnuleesQuery(etats.includes("annulees"));
  const clients = useClientsQuery();
  const contacts = useContactsQuery();
  const chauffeur = useChauffeurQuery(profile?.email);

  const visible = useMemo(
    () => filterLettresForView(lettres.data ?? [], { mode, email: profile?.email ?? null }),
    [lettres.data, mode, profile?.email],
  );
  const [q, setQ] = useState("");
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
  const annuleesVues = useMemo(
    () => filterLettresForView(annulees.data ?? [], { mode, email: profile?.email ?? null }),
    [annulees.data, mode, profile?.email],
  );
  const rows = rowsForEtats(visible, annuleesVues, etats).filter((lv) => correspond(texteRecherche(lv), q));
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
  const signables = rows.filter(estASigner);
  const allChecked = signables.length > 0 && signables.every((lv) => selection.has(lv.id));

  const basculer = (id: MesLvFilter) => {
    const next = basculerEtat(etats, id);
    setEtats(next);
    writeStorage(STORAGE.local.lvEtats, JSON.stringify(next));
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
  const hasSelection = selected.length > 0;
  const seul = etats.length === 1 ? etats[0] : null;
  const listeLabel = seul === "signees" ? "Lettres signées" : seul === "annulees" ? "Lettres annulées" : seul === "a-signer" ? "Lettres à signer" : "Lettres";
  const chargement = lettres.isPending || (etats.includes("annulees") && annulees.isPending);
  const erreur = lettres.isError || (etats.includes("annulees") && annulees.isError);

  return (
    <div className={`mx-auto flex flex-col gap-4 ${bureau ? "max-w-6xl" : "max-w-2xl"}`}>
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

      {/* Ligne des états : trois interrupteurs indépendants, ⓘ tout à droite (Manu 09/12/2026). */}
      <div className="flex items-center justify-between gap-2">
        <StateToggles label="États affichés" items={ETATS_LV} actifs={etats} onBasculer={basculer} className="-ml-3 max-[379px]:-ml-2" />
        <InfoPopover label="Actions des lettres" side="bottom" className="max-[379px]:after:-left-1 max-[379px]:after:-right-4">
          {coarse
            ? "Glissez une lettre vers la gauche pour la signer, l'exporter en PDF ou l'annuler."
            : bureau && wide
              ? "Les icônes au bout de chaque ligne permettent d'annuler, d'exporter en PDF ou de signer."
              : "Survolez une lettre pour afficher ses actions : annuler, exporter en PDF, signer."}
        </InfoPopover>
      </div>

      {/* Barre d'outils DANS la page (rien de flottant) : tout cocher, recherche, annuler,
          « Signer N » ; n'agit que sur les lettres à signer. */}
      <ListToolbar
        label="Sélection"
        selectAll={
          bureau && wide ? undefined : (
            <Checkbox
              aria-label="Tout sélectionner"
              disabled={signables.length === 0}
              checked={allChecked}
              indeterminate={!allChecked && selection.size > 0}
              onCheckedChange={(c) => setSelection(c ? new Map(signables.map((lv) => [lv.id, lv])) : new Map())}
            />
          )
        }
        search={<ListSearch value={q} onChange={setQ} label="Rechercher une lettre" placeholder="Rechercher…" name="liste" />}
        actions={
          <>
            {selected.length === 1 && (
              <IconAction icon={FileDown} label="Exporter en PDF" onClick={() => void exportLvPdf(selected[0]!, chauffeur.data?.id ?? null)} />
            )}
            <IconAction icon={Trash2} label="Annuler la sélection" className="disabled:text-destructive" disabled={!hasSelection} onClick={() => openDeletion(selected)} tone="danger" />
            <TextAction
              icon={PenLine}
              disabled={!hasSelection}
              aria-label={hasSelection ? `Signer ${plur(selected.length, "lettre", "lettres")}` : "Signer"}
              className="px-2"
              onClick={() => sign(selected)}
            >
              {hasSelection ? `Signer ${selected.length}` : "Signer"}
            </TextAction>
          </>
        }
      />

      {chargement ? (
        <LoadingState />
      ) : erreur ? (
        <ErrorState title="Impossible de charger vos lettres" description="Vous êtes peut-être hors ligne. Réessayez quand le réseau revient." onRetry={() => void (lettres.refetch(), annulees.refetch())} />
      ) : rows.length === 0 ? (
        q.trim() ? (
          <EmptyState title="Aucune lettre trouvée" description="Essayez un autre mot, ou affichez d'autres états." />
        ) : seul === "annulees" ? (
          <EmptyState icon={Ban} title="Aucune lettre annulée" description="Une lettre annulée garde son numéro et reste consultable ici." />
        ) : (
          <EmptyState
            title={seul === "signees" ? "Aucune lettre signée" : seul === "a-signer" ? "Aucune lettre de voiture à signer" : "Aucune lettre de voiture"}
            description={seul === "signees" ? "Les lettres signées apparaîtront ici." : "Créez la lettre du jour avec « Nouvelle lettre de voiture »."}
          />
        )
      ) : bureau && wide ? (
        // Vue Bureau sur ordinateur : tableau (décision Manu), mêmes actions que les cartes.
        <div>
          <Suspense fallback={<LoadingState />}>
          <EntityList<LettreVoiture>
            label={listeLabel}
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
            select={{ can: estASigner, is: (lv) => selection.has(lv.id), onChange: (lv, c) => toggle(lv, c) }}
            // Même ordre que le glisser (Manu 09/12/2026) : annuler, PDF, signer à droite.
            actions={[
              { label: "Annuler la lettre", icon: Trash2, destructive: true, onSelect: (lv) => onAction(lv, "annuler"), hidden: (lv) => lv.statut === "signee" || lv.statut === "annulee" },
              { label: "Exporter en PDF", icon: FileDown, onSelect: (lv) => onAction(lv, "pdf"), hidden: (lv) => lv.statut === "annulee" },
              { label: "Signer", icon: PenLine, onSelect: (lv) => onAction(lv, "signer"), hidden: (lv) => !estASigner(lv) && !signatureManageState(lv) },
            ]}
            emptyTitle="Aucune lettre de voiture."
          />
          </Suspense>
        </div>
      ) : (
        <ul className="flex flex-col gap-2" aria-label={listeLabel}>
          {rows.map((lv, i) => (
            <LvRow
              key={lv.id}
              lv={lv}
              title={bureau ? (lv.numero ?? lvRowTitle(lv, refs)) : lvRowTitle(lv, refs)}
              // Bureau : le chauffeur sous le client (Manu 09/12/2026 : « on ne voit pas le chauffeur »).
              lines={bureau ? [lvClientName(lv, refs), chauffeurNom(lv)] : undefined}
              signable={estASigner(lv)}
              aCompleter={estASigner(lv) && aCompleter(lv)}
              selected={selection.has(lv.id)}
              onSelect={(c) => toggle(lv, c)}
              onOpen={() => navigate("/today", { state: { lvId: lv.id } })}
              onAction={(k) => onAction(lv, k)}
              swipeEnabled={coarse && lv.statut !== "annulee"}
              isOpen={openSwipe === lv.id}
              onSwipeOpenChange={(o) => setOpenSwipe(o ? lv.id : null)}
              hint={i === 0 && coarse && lv.statut !== "annulee"}
            />
          ))}
        </ul>
      )}

      <AnnulationSheet lvs={deletion} onClose={() => setDeletion(null)} onDone={annulationFaite} />
    </div>
  );
}
