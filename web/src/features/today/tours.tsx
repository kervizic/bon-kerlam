/**
 * Tours Aller / Retour et lignes d'articles (port de front/ beta.37-38) :
 * - un tour vide « Tour n°1 » d'office, enregistré seulement au premier choix
 *   de lieu ou à la première ligne remplie (une seule création) ;
 * - tours affichés du plus récent au plus ancien, numérotés chronologiquement ;
 * - nouveau tour : chargement = livraison du précédent (ou son départ s'il
 *   avait un retour), calculé par le serveur à la création ;
 * - choisir un lieu de chargement reprend les lignes du dernier chargement à ce
 *   lieu (si les lignes du sens sont vides) ;
 * - inversion chargement / livraison ; « ↩ Ajouter un retour chargé vers A » (après un filet) ;
 * - ligne d'article d'office, unité « benne » par défaut, quantité à virgule.
 * Sélecteur de lieu simplifié (projets de la lettre, sites, adresse saisie) :
 * la recherche d'adresses BAN, « Ici », « Près de moi » et « Garder comme site »
 * restent à porter.
 */
import { SectionHeader } from "@/components/app/section-header";
import { IconAction } from "@/components/app/icon-action";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDownUp,
  ChevronDown,
  ChevronRight,
  CircleDot,
  History,
  MapPin,
  Navigation,
  Trash2,
  Undo2,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { confirm } from "@/components/app/confirm";
import { nativeControlClass } from "@/components/app/form-field";
import { AddTextButton } from "@/components/app/add-text-button";
import { TextAction } from "@/components/app/text-action";
import { RowDeleteButton } from "@/components/app/row-delete-button";
import { loadData } from "@/lib/api/queries";
import type {
  Article,
  LettreVoiture,
  Projet,
  Site,
  Tour,
  TourLigne,
} from "@/lib/api/types";
import { endpointLabel, swapPatch, type Which } from "@/lib/logic/tour-address";
import {
  lieuxDuTourSuivant,
  lieuDeDechargement,
  cleDechargement,
  cleChargement,
  uniteLabel,
  lieuDeChargement,
  lignesDuSens,
  lignesReprises,
  peutReprendre,
  tourPrecedent,
  UNITE_PAR_DEFAUT,
  type Sens,
} from "@/lib/logic/tour-prefill";
import { siteNavUrl } from "@/lib/nav-app";
import { cn } from "@/lib/utils";
import { notifyDeleted, notifyError } from "@/lib/notify";
import { patchRemote } from "@/lib/offline/sync";
import { surEnvoiDuBon } from "@/lib/offline/bon-evenements";
import { isDemoMode } from "@/lib/demo";
import { trackSave } from "@/lib/sync-status";
import { LieuSheet } from "./lieu-sheet";
import { HELP } from "@/lib/help-texts";
import { openQuickCreate } from "./quick-create-host";
import { PhotoButton, PhotoStrip } from "@/features/photos/line-photos";
import { linePhotos, useLinePhotos } from "@/features/photos/line-photos-store";
import { TYPO } from "@/lib/typo";

const NEW_ARTICLE = "__nouvel_article__";

/*
 * État de reprise au niveau du module : la première saisie crée la lettre, ce qui
 * remonte <Tours> ; une reprise lancée juste avant doit survivre et faire
 * recharger l'instance affichée.
 */
const repriseIds = new Set<string>(); // lignes reprises non modifiées (remplaçables)
const repriseHints = new Map<string, string>(); // « <tour>:<sens> » -> indice
const toursBus = new EventTarget();
/** Chauffeur de la lettre ouverte (mémoire de la dernière unité). */
const currentChauffeur: { id: number | null } = { id: null };
const markReprise = (l: TourLigne): TourLigne =>
  repriseIds.has(String(l.id)) ? ({ ...l, _reprise: true } as TourLigne) : l;

export const UNITES: ReadonlyArray<{ value: string; label: string }> = [
  { value: "t", label: "t" },
  { value: "m3", label: "m³" },
  { value: "unite", label: "unité" },
  { value: "big_bag", label: "big bag" },
  { value: "benne", label: "benne" },
];

/** Quantités : virgule française affichée et acceptée (front frQty / parseFrFloat). */
export const frQty = (v: number | null | undefined) =>
  v == null ? "" : String(v).replace(".", ",");
export function parseFrFloat(v: string): number | null {
  const s = v.replace(",", ".").trim();
  if (s === "") return null;
  const n = parseFloat(s);
  return Number.isNaN(n) ? null : n;
}

interface Entry {
  tour: Tour;
  lignes: TourLigne[];
}

interface ToursProps {
  lv: LettreVoiture | null;
  clientId: number | null;
  readOnly: boolean;
  ensureLv: () => Promise<LettreVoiture["id"]>;
  /** Après la création d'un tour : le serveur numérote la lettre au premier tour. */
  onTourCreated?: (lvId: LettreVoiture["id"]) => void;
  /** Nombre de tours enregistrés (« Terminer le bon » exige au moins un tour). */
  onCountChange?: (n: number) => void;
  articles: Article[];
  sites: Site[];
  projets: Projet[];
}

export function Tours({
  lv,
  clientId,
  readOnly,
  ensureLv,
  onTourCreated,
  onCountChange,
  articles,
  sites,
  projets,
}: ToursProps) {
  const qc = useQueryClient();
  const [entries, setEntries] = useState<Entry[] | null>(null);

  useEffect(() => {
    if (entries) onCountChange?.(entries.length);
  }, [entries, onCountChange]);
  const [picker, setPicker] = useState<{
    index: number | "draft";
    which: Which;
  } | null>(null);
  const lvId = lv?.id ?? null;
  useEffect(() => {
    currentChauffeur.id = (lv?.chauffeur_id as number | null | undefined) ?? null;
  }, [lv?.chauffeur_id]);

  const load = useCallback(async () => {
    if (lvId == null) return setEntries([]);
    const d = await loadData();
    const tours = await d.getTours(lvId);
    const withLignes = await Promise.all(
      tours.map(async (tour) => ({
        tour,
        lignes: (await d.getLignes(tour.id).catch(() => [] as TourLigne[])).map(
          markReprise,
        ),
      })),
    );
    setEntries(withLignes);
  }, [lvId]);

  useEffect(() => {
    // Chargement des tours de la lettre ouverte.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  useEffect(() => {
    const reload = () => void load();
    toursBus.addEventListener("changed", reload);
    // Bon sur le téléphone (13/12/2026) : saisies parties ou identifiants provisoires remplacés
    // par ceux du serveur : relecture (copie du téléphone, immédiate).
    const quitter = isDemoMode() ? () => {} : surEnvoiDuBon(() => reload());
    return () => {
      toursBus.removeEventListener("changed", reload);
      quitter();
    };
  }, [load]);

  const siteLabel = useCallback(
    (id: string | number) =>
      sites.find((s) => String(s.id) === String(id))?.nom ?? null,
    [sites],
  );

  // Lettre neuve : le tour vide propose le chargement du dernier tour de la dernière lettre du
  // chauffeur (Manu 09/12/2026) ; enregistré avec le tour au premier choix.
  const brouillonQ = useQuery({
    queryKey: ["dernier-chargement", lv?.chauffeur_id ?? null, lv?.id ?? null],
    queryFn: async () => (await loadData()).dernierChargementChauffeur(lv!.chauffeur_id as number, lv?.id ?? null),
    enabled: entries !== null && entries.length === 0 && !readOnly && lv?.chauffeur_id != null,
    staleTime: 60_000,
  });

  if (entries === null) return null;

  const createTour = async (patch: Partial<Tour> = {}) => {
    const id = await ensureLv();
    const d = await loadData();
    const tour = await trackSave(d.createTour({ lv_id: id, ...patch }));
    onTourCreated?.(id);
    // Ligne d'article d'office (unité benne par défaut).
    const ligne = await d.createLigne({
      tour_id: tour.id,
      unite: UNITE_PAR_DEFAUT,
      sens: "aller",
    });
    const fresh = await d.getTours(id);
    const created = fresh.find((t) => String(t.id) === String(tour.id)) ?? tour;
    setEntries((prev) => [...(prev ?? []), { tour: created, lignes: [ligne] }]);
    void qc.invalidateQueries({ queryKey: ["lettres-voiture"] });
    return created;
  };

  const addTour = async () => {
    try {
      // Lieux du tour précédent (Manu 10/12/2026) : avec retour, ceux de l'aller ; sans retour,
      // inversés. Les articles suivent la règle du site de déchargement (reprendre « aller »).
      const patch = lieuxDuTourSuivant(tourPrecedent(entries));
      const created = await createTour((patch ?? {}) as Partial<Tour>);
      if (patch) void reprendre(created.id, "aller");
    } catch {
      notifyError(
        "Impossible de créer le tour pour le moment (hors ligne ?). La création nécessite le réseau.",
      );
    }
  };

  const updateTour = async (index: number, patch: Partial<Tour>) => {
    const e = entries[index];
    if (!e) return;
    try {
      await patchRemote("tours", e.tour.id, patch as Record<string, unknown>);
      setEntries((prev) =>
        prev!.map((x, i) =>
          i === index ? { ...x, tour: { ...x.tour, ...patch } } : x,
        ),
      );
    } catch {
      notifyError(
        "Enregistrement impossible. Vérifiez le réseau puis réessayez.",
      );
    }
  };

  /** Lieu choisi (tour existant ou tour vide à créer), avec reprise des lignes du dernier chargement. */
  const applyLieu = async (
    target: number | "draft",
    which: Which,
    patch: Partial<Tour>,
  ) => {
    try {
      let index = target;
      if (target === "draft") {
        const t = await createTour({ ...(brouillon ?? {}), ...patch });
        index = entries?.length ?? 0;
        void t;
      } else {
        await updateTour(target, patch);
      }
      if (typeof index !== "number") return;
      const current =
        entries[index]?.tour ??
        (await (await loadData()).getTours(lvId ?? (await ensureLv()))).at(
          index,
        );
      if (!current) return;
      // Règle des articles (Manu 09/12/2026) : ceux du dernier aller vers le site de
      // DÉCHARGEMENT choisi ; changer ce site les remplace par ceux du nouveau site.
      if (which === "dechargement") {
        await reprendre(current.id, "aller");
        // Le camion recharge en B pour revenir : la reprise du retour suit B.
        if (current.avec_retour) await reprendre(current.id, "retour");
      }
      return;
    } catch {
      notifyError(
        "Enregistrement impossible. Vérifiez le réseau puis réessayez.",
      );
    }
  };

  /**
   * Reprise des lignes du dernier chargement au même lieu (port de front/
   * maybeReprendreChargement) : seulement si les lignes du sens sont vides ou
   * des reprises non modifiées, sans photo ; revérifiée après la requête (lieu
   * changé ou saisie entre-temps = abandon) ; si tout échoue, ligne vide d'office.
   */
  const reprendre = async (tourId: Tour["id"], sens: Sens) => {
    const d = await loadData();
    const snapshot = async () => {
      const tour =
        (await d.getTours(lvId ?? (await ensureLv()))).find(
          (t) => String(t.id) === String(tourId),
        ) ?? null;
      const lignes = tour
        ? lignesDuSens((await d.getLignes(tour.id)).map(markReprise), sens)
        : [];
      return { tour, lignes };
    };
    const remplacable = (x: { tour: Tour | null; lignes: TourLigne[] }) =>
      !!x.tour &&
      (sens === "aller" || !!x.tour.avec_retour) &&
      peutReprendre(x.lignes) &&
      !x.lignes.some((l) => linePhotos.photosOf(l.id).length > 0);
    const before = await snapshot();
    if (!remplacable(before)) return;
    const aller = sens === "aller";
    const lieu = aller ? { ...lieuDeDechargement(before.tour), which: "dechargement" as const } : lieuDeChargement(before.tour, sens);
    if (lieu.siteId == null && !lieu.adresse) return;
    const cleDe = (t: Tour | null) => (aller ? cleDechargement(t) : cleChargement(t, sens));
    const cle = cleDe(before.tour);
    const rows = await (aller
      ? d.dernierAllerVersLignes(lieu.siteId as Tour["id"] | null, lieu.adresse, tourId) // articles, quantité et unité (rétabli le 09/12/2026)
      : d.rpcDernierChargementLignes(lieu.siteId as Tour["id"] | null, lieu.adresse, tourId)
    ).catch(() => []);
    const reprises = lignesReprises(rows);
    if (!reprises.length) return;
    const after = await snapshot();
    if (!remplacable(after) || cleDe(after.tour) !== cle) return;
    for (const l of after.lignes) {
      await d.deleteLigne(l.id).catch(() => undefined);
      repriseIds.delete(String(l.id));
    }
    let n = 0;
    for (const r of reprises) {
      try {
        // Les lignes reprises gardent leur unité et leur quantité d'origine ;
        // source SANS quantité en benne (ligne saisie avant la règle du 06/12, ou
        // quantité effacée) : « 1 » automatique, comme une ligne neuve (Manu
        // 07/12/2026). L'article étant connu, ce 1 est enregistré ; il s'efface
        // si l'unité change avant toute saisie.
        const autoUn = r.quantite == null && r.unite === UNITE_PAR_DEFAUT;
        const ligne = await d.createLigne({
          tour_id: tourId,
          sens,
          ...r,
          ...(autoUn ? { quantite: 1 } : {}),
        } as Partial<TourLigne>);
        repriseIds.add(String(ligne.id));
        if (autoUn) autoQtyIds.add(String(ligne.id));
        n += 1;
      } catch {
        // une ligne en échec ne bloque pas les autres
      }
    }
    if (n) {
      const which =
        lieu.which === "dechargement" ? "dechargement" : "chargement";
      const nom =
        endpointLabel(after.tour, which, siteLabel, "").split(",")[0]?.trim() ??
        "";
      repriseHints.set(
        `${tourId}:${sens}`,
        aller
          ? nom ? `Articles du dernier aller vers ${nom}` : "Articles du dernier aller"
          : nom ? `Repris du dernier chargement à ${nom}` : "Repris du dernier chargement",
      );
    } else {
      await d
        .createLigne({ tour_id: tourId, sens, unite: UNITE_PAR_DEFAUT })
        .catch(() => undefined);
    }
    toursBus.dispatchEvent(new Event("changed"));
  };

  /** Toute édition manuelle verrouille la ligne (plus jamais remplacée par une reprise). */
  const touch = (id: TourLigne["id"]) => repriseIds.delete(String(id));

  const deleteTour = async (index: number) => {
    const e = entries[index];
    if (!e) return;
    try {
      const d = await loadData();
      await d.deleteTour(e.tour.id);
      setEntries((prev) => prev!.filter((_, i) => i !== index));
      notifyDeleted("Tour supprimé", async () => {
        await patchRemote("tours", e.tour.id, { deleted_at: null });
        await load();
      });
    } catch {
      notifyError("Suppression impossible. Vérifiez le réseau puis réessayez.");
    }
  };

  // Tours du plus récent au plus ancien ; numéro chronologique.
  const ordered = entries.map((e, i) => ({ e, i })).reverse();
  const showDraft = entries.length === 0 && !readOnly;
  const brouillon = showDraft ? (brouillonQ.data ?? null) : null;

  return (
    <section aria-labelledby="tours-title" className="flex flex-col gap-3">
      <SectionHeader
        id="tours-title"
        title="Tours"
        info={{ label: "Tours", text: HELP.tours }}
        action={
          // Manu 08/12/2026 : « on a déjà le + » : l'ajout reste ici, mobile compris.
          !readOnly && (
          // Manu 08/12/2026 : texte orange du bouton « Signer », ni contour ni fond
          // (modèle commun de tous les « ajouter », components/app/add-text-button).
          <AddTextButton className="-mr-3" onClick={() => void addTour()}>
            Ajouter un tour
          </AddTextButton>
        )
        }
      />

      {showDraft && (
        <TourCard
          numero={1}
          tour={null}
          lignes={[]}
          readOnly={false}
          articles={articles}
          siteLabel={siteLabel}
          sites={sites}
          onPick={(which) => setPicker({ index: "draft", which })}
          onSwap={() => {}}
          onUpdate={() => {}}
          onDelete={() => {}}
          onLignesChanged={() => {}}
          onFirstLine={async () => {
            await createTour((brouillon ?? {}) as Partial<Tour>);
          }}
          brouillon={brouillon}
        />
      )}

      {ordered.map(({ e, i }) => (
        <TourCard
          key={e.tour.id}
          numero={i + 1}
          dernier={i === entries.length - 1}
          tour={e.tour}
          lignes={e.lignes}
          readOnly={readOnly}
          articles={articles}
          siteLabel={siteLabel}
          sites={sites}
          onPick={(which) => setPicker({ index: i, which })}
          onSwap={() => void updateTour(i, swapPatch(e.tour) as Partial<Tour>)}
          onUpdate={(patch) => void updateTour(i, patch)}
          onDelete={() => void deleteTour(i)}
          onLignesChanged={() => void load()}
          onRetourAdded={() => void reprendre(e.tour.id, "retour")}
          hints={{
            aller: repriseHints.get(`${e.tour.id}:aller`),
            retour: repriseHints.get(`${e.tour.id}:retour`),
          }}
          onTouched={touch}
        />
      ))}

      <LieuSheet
        open={picker !== null}
        which={picker?.which ?? "chargement"}
        numero={picker ? (picker.index === "draft" ? 1 : picker.index + 1) : undefined}
        projets={projets}
        sites={sites}
        clientId={clientId}
        chauffeurId={(lv?.chauffeur_id as number | null | undefined) ?? null}
        current={
          picker && typeof picker.index === "number"
            ? (entries[picker.index]?.tour[`${picker.which}_adresse`] ?? null)
            : null
        }
        onClose={() => setPicker(null)}
        // Après « Modifier » un site / projet : la fiche de choix se rouvre au même endroit.
        onEdited={() => picker && setPicker(picker)}
        onChoose={(patch) => {
          const p = picker;
          setPicker(null);
          if (p) void applyLieu(p.index, p.which, patch);
        }}
      />
    </section>
  );
}

interface TourCardProps {
  numero: number;
  /** Dernier tour créé : seul ouvert par défaut. */
  dernier?: boolean;
  tour: Tour | null;
  lignes: TourLigne[];
  readOnly: boolean;
  articles: Article[];
  sites: Site[];
  siteLabel: (id: string | number) => string | null;
  onPick: (which: Which) => void;
  onSwap: () => void;
  onUpdate: (patch: Partial<Tour>) => void;
  onDelete: () => void;
  onLignesChanged: () => void;
  onFirstLine?: () => Promise<void>;
  onRetourAdded?: () => void;
  hints?: { aller?: string; retour?: string };
  onTouched?: (id: TourLigne["id"]) => void;
  /** Tour vide d'ouverture : lieux déjà proposés (dernier chargement du chauffeur), non enregistrés. */
  brouillon?: Partial<Tour> | null;
}

function TourCard({
  numero,
  dernier,
  tour,
  lignes,
  readOnly,
  articles,
  sites,
  siteLabel,
  onPick,
  onSwap,
  onUpdate,
  onDelete,
  onLignesChanged,
  onFirstLine,
  onRetourAdded,
  hints,
  onTouched,
  brouillon,
}: TourCardProps) {
  const label = (which: Which) =>
    endpointLabel((tour ?? brouillon ?? null) as Tour | null, which, siteLabel, "Choisir…");
  const filled = (which: Which) =>
    !!tour && (tour[`site_${which}_id`] != null || !!tour[`${which}_adresse`]);
  const both = filled("chargement") && filled("dechargement");
  const short = (which: Which) => label(which).split(",")[0];
  // Anciens tours repliés en une ligne, seul le dernier ouvert (Manu 07/12/2026) ;
  // un toucher déplie. Le choix de l'utilisateur vaut tant que le tour garde son
  // rang (un nouveau tour replie l'ancien dernier).
  const [choix, setChoix] = useState<{ dernier: boolean; replie: boolean } | null>(null);
  const collapsed = !!tour && (choix && choix.dernier === !!dernier ? choix.replie : !dernier);
  const setCollapsed = (f: (c: boolean) => boolean) => setChoix({ dernier: !!dernier, replie: f(collapsed) });
  useLinePhotos(null); // rafraîchit le compteur de photos du résumé
  const photos = tour ? linePhotos.countForTour(tour.id) : 0;
  // Passe impeccable (08/12/2026) : un lieu manquant se dit (« Lieux à choisir »,
  // « Chargement à choisir ») au lieu de « Choisir… », et l'article distingue les tours.
  const lieu = (which: Which) => (filled(which) ? short(which) : null);
  const lieux = (() => {
    const a = lieu("chargement");
    const b = lieu("dechargement");
    if (!a && !b) return "Lieux à choisir";
    const aller = `${a ?? "Chargement à choisir"} → ${b ?? "Déchargement à choisir"}`;
    return tour?.avec_retour && a ? `${aller} → ${a}` : aller;
  })();
  const marchandises = lignes
    .filter((l) => l.article_id != null || l.quantite != null)
    .map((l) => {
      const nom = l.article_id != null ? articles.find((x) => String(x.id) === String(l.article_id))?.nom : null;
      const q = l.quantite != null ? `${frQty(l.quantite)} ${uniteLabel(l.unite, l.quantite)}` : "";
      return [nom, q].filter(Boolean).join(" ");
    })
    .join(", ");
  const summary = [lieux, marchandises, photos ? `${photos} photo${photos > 1 ? "s" : ""}` : ""]
    .filter(Boolean)
    .join(" · ");

  const navUrl = (which: Which) => {
    if (!tour) return null;
    const lat =
      tour[`${which}_lat`] ??
      sites.find((s) => String(s.id) === String(tour[`site_${which}_id`]))
        ?.lat ??
      null;
    const lon =
      tour[`${which}_lon`] ??
      sites.find((s) => String(s.id) === String(tour[`site_${which}_id`]))
        ?.lon ??
      null;
    return siteNavUrl({ lat, lon });
  };

  const removeRetour = async () => {
    const retour = lignesDuSens(lignes, "retour");
    const used = retour.some((l) => l.article_id != null || l.quantite != null);
    if (
      used &&
      !(await confirm({
        title: "Supprimer le retour et ses lignes ?",
        confirmLabel: "Supprimer",
        destructive: true,
      }))
    )
      return;
    const d = await loadData();
    for (const l of retour) await d.deleteLigne(l.id);
    onUpdate({ avec_retour: false });
    onLignesChanged();
  };

  const addRetour = async () => {
    if (!tour) return;
    const d = await loadData();
    onUpdate({ avec_retour: true });
    await d.createLigne({
      tour_id: tour.id,
      sens: "retour",
      unite: UNITE_PAR_DEFAUT,
    });
    onLignesChanged();
    onRetourAdded?.();
  };

  return (
    <article
      aria-label={`Tour n°${numero}`}
      className={cn(
        "flex scroll-mt-20 flex-col rounded-xl border bg-card",
        // Replié : titre puis résumé complet en dessous (plus de troncature).
        collapsed && tour ? "px-4 py-1" : "gap-4 p-4",
      )}
    >
      <div className="flex min-w-0 items-start justify-between gap-2">
        {/* Titre de carte au même niveau que les titres de section (passe impeccable). */}
        <h3 className={`min-w-0 flex-1 ${TYPO.titreCarte}`}>
          {tour ? (
            <button
              type="button"
              aria-expanded={!collapsed}
              aria-label={`Tour n°${numero} : replier ou déplier`}
              onClick={() => setCollapsed((c) => !c)}
              className={cn(
                "-ml-1 flex min-h-12 w-full min-w-0 flex-wrap items-center gap-x-1 rounded-md px-1 text-left outline-none focus-visible:ring-1 focus-visible:ring-ring",
                collapsed && "py-2",
              )}
            >
              <ChevronDown
                aria-hidden="true"
                className={cn(
                  "size-4 shrink-0 transition-transform",
                  collapsed && "-rotate-90",
                )}
              />
              <span className="shrink-0">Tour n°{numero}</span>
              {/* Replié (Manu 08/12/2026, « Enrobé … » tronqué sur iPhone) : le résumé
                  passe SOUS le titre, en entier, sur autant de lignes qu'il faut. */}
              {collapsed && (
                <span className="basis-full pl-5 text-sm font-normal text-pretty text-muted-foreground">{summary}</span>
              )}
            </button>
          ) : (
            <>Tour n°{numero}</>
          )}
        </h3>
        {!readOnly && tour && (
          <IconAction icon={Trash2} label={`Supprimer le tour n°${numero}`} className="size-12" onClick={onDelete} tone="danger" />
        )}
      </div>

      {collapsed && tour ? null : (
        <>
          <div className="flex flex-col gap-3">
            {/* Plus de titre « Aller » (Manu 09/12/2026) : Chargement / Déchargement directement
                sous « Tour n°N ». « Inverser » : icône seule à droite de « Chargement » (Manu :
                « elle prend de la place pour rien ! au pire mets juste le logo à côté »). */}
            <ol className="flex flex-col gap-3" aria-label={`Itinéraire du tour n°${numero}`}>
              {(["chargement", "dechargement"] as const).map((which) => {
                const url = navUrl(which);
                const nom = which === "chargement" ? "Chargement" : "Déchargement";
                return (
                  <Etape
                    key={which}
                    which={which}
                    last={which === "dechargement"}
                    action={
                      which === "chargement" && !readOnly && tour ? (
                        <IconAction icon={ArrowDownUp} label="Inverser chargement et déchargement" className="-my-3 -mr-3" onClick={onSwap} />
                      ) : undefined
                    }
                  >
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={readOnly}
                        onClick={() => onPick(which)}
                        aria-label={`Lieu de ${which === "chargement" ? "chargement" : "déchargement"} : ${label(which)}`}
                        className={`${nativeControlClass} flex h-auto min-h-12 items-center gap-2 py-2 text-left text-base ${filled(which) ? "" : "text-muted-foreground"}`}
                      >
                        <span className="min-w-0 flex-1 break-words">
                          {label(which)}
                        </span>
                        {!readOnly && (
                          <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                        )}
                      </button>
                      {url && (
                        <IconAction asChild className="size-12 shrink-0" label={`Itinéraire vers le lieu de ${nom.toLowerCase()} (ouvre l'app de navigation)`}>
                          <a href={url} target="_blank" rel="noreferrer">
                            <Navigation />
                          </a>
                        </IconAction>
                      )}
                    </div>
                  </Etape>
                );
              })}
            </ol>
            <Lignes
              tourId={tour?.id ?? null}
              sens="aller"
              lignes={tour ? lignesDuSens(lignes, "aller") : []}
              readOnly={readOnly}
              articles={articles}
              onChanged={onLignesChanged}
              onFirstLine={onFirstLine}
              hint={hints?.aller}
              onTouched={onTouched}
            />
          </div>

          {tour?.avec_retour ? (
            // Retour : seconde étape du MÊME tour, symétrique de l'aller (même surface,
            // mêmes champs actifs), séparée par un filet pleine largeur et un en-tête
            // identique. Plus de fond gris plein : il se lisait « désactivé » en clair.
            <div className="-mx-4 flex flex-col gap-3 border-t border-border px-4 pt-5 md:-mx-5">
              <div className="flex min-h-12 items-center justify-between gap-2">
                <h4 className={`flex items-center gap-2 ${TYPO.titreCarte}`}>
                  <Undo2 className="size-5 text-brand-text" aria-hidden="true" />
                  Retour
                </h4>
                {!readOnly && (
                  <IconAction icon={Trash2} className="size-12" label="Supprimer le retour" onClick={() => void removeRetour()} tone="danger" />
                )}
              </div>
              <ol className="flex flex-col gap-3" aria-label="Itinéraire du retour">
                <Etape which="chargement">
                  <p className="text-base break-words">{short("dechargement")}</p>
                </Etape>
                <Etape which="dechargement" last>
                  <p className="text-base break-words">{short("chargement")}</p>
                </Etape>
              </ol>
              <Lignes
                tourId={tour.id}
                sens="retour"
                lignes={lignesDuSens(lignes, "retour")}
                readOnly={readOnly}
                articles={articles}
                onChanged={onLignesChanged}
                hint={hints?.retour}
                onTouched={onTouched}
              />
            </div>
          ) : (
            // Manu 09/12/2026 : action en texte, MASQUÉE tant que chargement et déchargement ne
            // sont pas tous deux remplis. v2 (Manu : « l'icône retour était mieux que le plus »,
            // « pourquoi pas une ligne de séparation comme pour après le retour ? ») : même filet
            // pleine largeur que le bloc Retour, icône de retour devant. Nom long : retour à la ligne propre.
            !readOnly &&
            tour &&
            both && (
              <div data-filet-retour="" className="-mx-4 flex flex-col border-t border-border px-4 pt-3 md:-mx-5">
                <TextAction icon={Undo2} className="-ml-3 h-auto min-h-12 self-start py-2 text-left whitespace-normal [&_svg]:mt-0.5 [&_svg]:shrink-0 [&>span:last-child]:items-start" onClick={() => void addRetour()}>
                  {`Ajouter un retour chargé vers ${short("chargement")}`}
                </TextAction>
              </div>
            )
          )}
        </>
      )}
    </article>
  );
}

/**
 * Étape d'itinéraire : repère (rond plein = chargement, épingle = déchargement)
 * relié par un trait, libellé « Chargement » / « Déchargement » en gras et en
 * couleur du texte (l'information principale d'un tour), puis le contenu.
 */
function Etape({
  which,
  last,
  action,
  children,
}: {
  which: Which;
  last?: boolean;
  /** Action en icône à droite du titre (« Inverser » sur Chargement). */
  action?: ReactNode;
  children: ReactNode;
}) {
  const Icon = which === "chargement" ? CircleDot : MapPin;
  return (
    <li className="relative grid grid-cols-[1.5rem_minmax(0,1fr)] gap-x-2">
      <Icon className="mt-0.5 size-5 text-brand-text" aria-hidden="true" />
      {!last && (
        <span
          aria-hidden="true"
          className="absolute top-7 -bottom-3 left-3 w-0 -translate-x-1/2 border-l-2 border-dotted border-field-border"
        />
      )}
      <div className="flex min-w-0 flex-col gap-1">
        <span className="flex items-center justify-between gap-2">
          <span className="text-base leading-6 font-semibold text-foreground">{which === "chargement" ? "Chargement" : "Déchargement"}</span>
          {action}
        </span>
        {children}
      </div>
    </li>
  );
}

function Lignes({
  tourId,
  sens,
  lignes,
  readOnly,
  articles,
  onChanged,
  onFirstLine,
  hint,
  onTouched,
}: {
  hint?: string;
  onTouched?: (id: TourLigne["id"]) => void;
  tourId: Tour["id"] | null;
  sens: Sens;
  lignes: TourLigne[];
  readOnly: boolean;
  articles: Article[];
  onChanged: () => void;
  onFirstLine?: () => Promise<void>;
}) {
  // Tour vide : une ligne brouillon affichée ; la 1re valeur crée le tour (et sa ligne).
  const rows: Array<TourLigne | null> = lignes.length ? lignes : [null];

  const save = async (ligne: TourLigne | null, patch: Partial<TourLigne>) => {
    try {
      if (!ligne) {
        if (onFirstLine) await onFirstLine();
        return;
      }
      onTouched?.(ligne.id);
      // Mémoire de la dernière unité par chauffeur et par article (front/ rpcSetDerniereUnite).
      if (patch.unite && ligne.article_id != null && currentChauffeur.id != null) {
        void loadData()
          .then((d) => d.rpcSetDerniereUnite(currentChauffeur.id!, ligne.article_id!, patch.unite!))
          .catch(() => undefined);
      }
      await patchRemote(
        "tour_lignes",
        ligne.id,
        patch as Record<string, unknown>,
      );
      onChanged(); // résumé du tour replié et complétude à jour
    } catch {
      notifyError("Ligne non enregistrée pour le moment (hors ligne ?).");
    }
  };

  const add = async () => {
    if (tourId == null) return;
    const d = await loadData();
    await d.createLigne({ tour_id: tourId, sens, unite: UNITE_PAR_DEFAUT });
    onChanged();
  };

  const remove = async (ligne: TourLigne) => {
    const d = await loadData();
    await d.deleteLigne(ligne.id);
    await linePhotos.removeLine(ligne.id); // les photos partent avec la ligne
    onChanged();
    notifyDeleted("Ligne supprimée", async () => {
      await d.createLigne({
        tour_id: ligne.tour_id,
        sens: ligne.sens,
        article_id: ligne.article_id,
        quantite: ligne.quantite,
        unite: ligne.unite,
      });
      onChanged();
    });
  };

  return (
    <div className="flex flex-col gap-2">
      <ul
        className="flex flex-col gap-2"
        aria-label={
          sens === "retour" ? "Marchandises du retour" : "Marchandises"
        }
      >
        {rows.map((l, i) => (
          <LigneRow
            key={l?.id ?? `draft-${i}`}
            ensureLine={async () => (save(null, {}), null)}
            ligne={l}
            index={i}
            readOnly={readOnly}
            articles={articles}
            onSave={(p) => void save(l, p)}
            onDelete={l && rows.length > 1 ? () => void remove(l) : undefined}
            hint={
              l && (l as TourLigne & { _reprise?: boolean })._reprise
                ? hint
                : undefined
            }
          />
        ))}
      </ul>
      {!readOnly && tourId != null && (
        <AddTextButton className="-ml-3 self-start" onClick={() => void add()}>
          Ajouter une ligne
        </AddTextButton>
      )}
    </div>
  );
}

/** Lignes dont la quantité est le « 1 » automatique (pas encore touchée). */
const autoQtyIds = new Set<string>();

/** Ligne neuve en benne, sans article ni quantité : reçoit le « 1 » automatique. */
export function isAutoQtyLine(
  ligne: Pick<TourLigne, "article_id" | "quantite" | "unite"> | null,
): boolean {
  if (!ligne) return true; // ligne brouillon du tour vide (unité benne)
  return (
    ligne.article_id == null &&
    ligne.quantite == null &&
    (ligne.unite || UNITE_PAR_DEFAUT) === "benne"
  );
}

function LigneRow({
  ligne,
  index,
  readOnly,
  articles,
  onSave,
  onDelete,
  ensureLine,
  hint,
}: {
  /** « Repris du dernier chargement à … » : affiché sous la ligne concernée. */
  hint?: string;
  ensureLine?: () => Promise<{
    ligneId: string | number;
    tourId: string | number;
  } | null>;
  ligne: TourLigne | null;
  index: number;
  readOnly: boolean;
  articles: Article[];
  onSave: (patch: Partial<TourLigne>) => void;
  onDelete?: () => void;
}) {
  // Quantité 1 par défaut en benne (Manu 06/12/2026) sur une ligne neuve (ni
  // article ni quantité). Ce « 1 » n'est ENREGISTRÉ qu'avec l'article : une ligne
  // sans article reste vide en base, donc ni comptée ni imprimée (le PDF imprime
  // une ligne dès qu'elle a un article OU une quantité). Il s'efface si l'unité
  // change avant toute saisie ; une quantité tapée n'est jamais touchée.
  const [autoQty, setAutoQtyState] = useState(
    () => isAutoQtyLine(ligne) || (!!ligne && autoQtyIds.has(String(ligne.id))),
  );
  // Mémorisé par ligne (le repli du tour démonte la ligne) : un « 1 » enregistré
  // avec l'article reste « automatique » jusqu'à une saisie ou un changement d'unité.
  const setAutoQty = (on: boolean) => {
    setAutoQtyState(on);
    if (ligne && !on) autoQtyIds.delete(String(ligne.id));
  };
  const [qte, setQte] = useState(autoQty ? "1" : frQty(ligne?.quantite));
  if (autoQty && ligne) autoQtyIds.add(String(ligne.id));
  const [unite, setUnite] = useState(ligne?.unite || UNITE_PAR_DEFAUT);
  // Dernière mesure (0043) : unité + quantité du chauffeur pour chaque article.
  const mesures = useQuery({
    queryKey: ["dernieres-mesures", currentChauffeur.id],
    queryFn: async () => (await loadData()).rpcDernieresMesures(currentChauffeur.id!),
    enabled: currentChauffeur.id != null && !readOnly,
  });
  /**
   * Choix de l'article sur une ligne encore « automatique » (ni quantité saisie,
   * ni unité changée ; jamais une reprise du dernier chargement, prioritaire) :
   * unité ET quantité de la dernière mesure du chauffeur pour cet article ; à
   * défaut, 1 benne (règle du 06/12). Enregistrées avec l'article ; article
   * retiré : la quantité repart (sinon ligne imprimée sans nature).
   */
  const withAutoQty = async (patch: Partial<TourLigne>): Promise<Partial<TourLigne>> => {
    if (!autoQty || !("article_id" in patch)) return patch;
    if (patch.article_id == null) return { ...patch, quantite: null };
    // Relue au choix de l'article : elle change à chaque ligne enregistrée.
    const liste = (await mesures.refetch()).data ?? mesures.data;
    const m = liste?.find((x) => String(x.article_id) === String(patch.article_id));
    if (!m) return { ...patch, quantite: unite === UNITE_PAR_DEFAUT ? 1 : null };
    const q = m.quantite != null && m.quantite !== "" ? Number(m.quantite) : m.unite === UNITE_PAR_DEFAUT ? 1 : null;
    setUnite(m.unite);
    setQte(q != null ? frQty(q) : "");
    return { ...patch, unite: m.unite, quantite: q };
  };
  const [articleId, setArticleId] = useState(
    ligne?.article_id != null ? String(ligne.article_id) : "",
  );
  const options = useMemo(
    () => articles.filter((a) => a.actif !== false),
    [articles],
  );
  const n = index + 1;
  const articleNom = options.find((a) => String(a.id) === articleId)?.nom;
  return (
    <li className="flex flex-col gap-2">
      <div className="grid grid-cols-[minmax(0,1fr)_5.5rem_7rem_3rem_3rem] items-center gap-2 max-[420px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_3rem] max-[420px]:[&>select:first-child]:col-span-2">
        <select
          aria-label={`Article de la ligne ${n}`}
          className={nativeControlClass}
          disabled={readOnly}
          value={articleId}
          onChange={(e) => {
            if (e.target.value === NEW_ARTICLE) {
              // Création libre d'un article par le chauffeur (fiche rapide).
              void openQuickCreate({ entity: "article" }).then((id) => {
                if (id == null) return;
                setArticleId(String(id));
                void withAutoQty({ article_id: Number(id) }).then(onSave);
              });
              return;
            }
            setArticleId(e.target.value);
            void withAutoQty({
              article_id: e.target.value ? Number(e.target.value) : null,
            }).then(onSave);
          }}
        >
          <option value="">Article…</option>
          <option value={NEW_ARTICLE}>+ Créer un article…</option>
          {options.map((a) => (
            <option key={a.id} value={String(a.id)}>
              {a.nom}
            </option>
          ))}
        </select>
        <input
          aria-label={`Quantité de la ligne ${n}`}
          inputMode="decimal"
          placeholder="Quantité"
          className={`${nativeControlClass} max-[420px]:col-start-1`}
          disabled={readOnly}
          value={qte}
          onChange={(e) => {
            setAutoQty(false); // saisie de l'utilisateur : plus jamais effacée
            setQte(e.target.value);
          }}
          onBlur={() => {
            if (autoQty) return; // « 1 » automatique : enregistré avec l'article
            onSave({ quantite: parseFrFloat(qte) });
          }}
          enterKeyHint="done"
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        />
        <select
          aria-label={`Unité de la ligne ${n}`}
          className={nativeControlClass}
          disabled={readOnly}
          value={unite}
          onChange={(e) => {
            setUnite(e.target.value);
            if (autoQty) {
              // Unité changée sans quantité saisie : le « 1 » automatique s'efface.
              setAutoQty(false);
              setQte("");
              onSave({ unite: e.target.value, quantite: null });
              return;
            }
            onSave({ unite: e.target.value });
          }}
        >
          {UNITES.map((u) => (
            <option key={u.value} value={u.value}>
              {u.label}
            </option>
          ))}
        </select>
        <PhotoButton
          label={`Photos de la ligne ${n}`}
          target={ligne ? { ligneId: ligne.id, tourId: ligne.tour_id } : null}
          ensure={ensureLine}
        />
        {/* Suppression toujours à l'extrémité droite ; en mobile, sur la rangée de
            l'article (les photos restent dessous, dans la même colonne). */}
        {onDelete && !readOnly && (
          <RowDeleteButton
            label={`Supprimer la ligne ${n}${articleNom ? ` (${articleNom})` : ""}`}
            className="max-[420px]:col-start-3 max-[420px]:row-start-1"
            onClick={onDelete}
          />
        )}
      </div>
      {hint && (
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <History className="size-4 shrink-0" aria-hidden="true" />
          {hint}
        </p>
      )}
      <PhotoStrip ligneId={ligne?.id ?? null} />
    </li>
  );
}
