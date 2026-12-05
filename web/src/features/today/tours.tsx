/**
 * Tours Aller / Retour et lignes d'articles (port de front/ beta.37-38) :
 * - un tour vide « Tour n°1 » d'office, enregistré seulement au premier choix
 *   de lieu ou à la première ligne remplie (une seule création) ;
 * - tours affichés du plus récent au plus ancien, numérotés chronologiquement ;
 * - nouveau tour : chargement = livraison du précédent (ou son départ s'il
 *   avait un retour), calculé par le serveur à la création ;
 * - choisir un lieu de chargement reprend les lignes du dernier chargement à ce
 *   lieu (si les lignes du sens sont vides) ;
 * - inversion chargement / livraison ; « + Retour chargé : B → A » ;
 * - ligne d'article d'office, unité « benne » par défaut, quantité à virgule.
 * Sélecteur de lieu simplifié (projets de la lettre, sites, adresse saisie) :
 * la recherche d'adresses BAN, « Ici », « Près de moi » et « Garder comme site »
 * restent à porter.
 */
import { useQueryClient } from "@tanstack/react-query";
import { ArrowDownUp, MapPin, Navigation, Plus, Trash2, Undo2, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { confirm } from "@/components/app/confirm";
import { nativeControlClass } from "@/components/app/form-field";
import { Sheet } from "@/components/app/sheet";
import { Button } from "@/components/ui/button";
import { loadData } from "@/lib/api/queries";
import type { Article, LettreVoiture, Projet, Site, Tour, TourLigne } from "@/lib/api/types";
import { addressPatch, endpointLabel, sitePatch, swapPatch, type Which } from "@/lib/logic/tour-address";
import { lieuDeChargement, lignesDuSens, lignesReprises, peutReprendre, UNITE_PAR_DEFAUT, type Sens } from "@/lib/logic/tour-prefill";
import { siteNavUrl } from "@/lib/nav-app";
import { notifyDeleted, notifyError } from "@/lib/notify";
import { patchRemote } from "@/lib/offline/sync";
import { trackSave } from "@/lib/sync-status";
import { normalizeText, projetLabel } from "./today-logic";
import { PhotoButton, PhotoStrip } from "@/features/photos/line-photos";
import { linePhotos } from "@/features/photos/line-photos-store";

export const UNITES: ReadonlyArray<{ value: string; label: string }> = [
  { value: "t", label: "t" },
  { value: "m3", label: "m³" },
  { value: "unite", label: "unité" },
  { value: "big_bag", label: "big bag" },
  { value: "benne", label: "benne" },
];

/** Quantités : virgule française affichée et acceptée (front frQty / parseFrFloat). */
export const frQty = (v: number | null | undefined) => (v == null ? "" : String(v).replace(".", ","));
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
  readOnly: boolean;
  ensureLv: () => Promise<LettreVoiture["id"]>;
  articles: Article[];
  sites: Site[];
  projets: Projet[];
}

export function Tours({ lv, readOnly, ensureLv, articles, sites, projets }: ToursProps) {
  const qc = useQueryClient();
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [picker, setPicker] = useState<{ index: number | "draft"; which: Which } | null>(null);
  const lvId = lv?.id ?? null;

  const load = useCallback(async () => {
    if (lvId == null) return setEntries([]);
    const d = await loadData();
    const tours = await d.getTours(lvId);
    const withLignes = await Promise.all(tours.map(async (tour) => ({ tour, lignes: await d.getLignes(tour.id).catch(() => [] as TourLigne[]) })));
    setEntries(withLignes);
  }, [lvId]);

  useEffect(() => {
    // Chargement des tours de la lettre ouverte.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const siteLabel = useCallback((id: string | number) => sites.find((s) => String(s.id) === String(id))?.nom ?? null, [sites]);

  if (entries === null) return null;

  const createTour = async (patch: Partial<Tour> = {}) => {
    const id = await ensureLv();
    const d = await loadData();
    const tour = await trackSave(d.createTour({ lv_id: id, ...patch }));
    // Ligne d'article d'office (unité benne par défaut).
    const ligne = await d.createLigne({ tour_id: tour.id, unite: UNITE_PAR_DEFAUT, sens: "aller" });
    const fresh = await d.getTours(id);
    const created = fresh.find((t) => String(t.id) === String(tour.id)) ?? tour;
    setEntries((prev) => [...(prev ?? []), { tour: created, lignes: [ligne] }]);
    void qc.invalidateQueries({ queryKey: ["lettres-voiture"] });
    return created;
  };

  const addTour = async () => {
    try {
      await createTour();
    } catch {
      notifyError("Impossible de créer le tour pour le moment (hors ligne ?). La création nécessite le réseau.");
    }
  };

  const updateTour = async (index: number, patch: Partial<Tour>) => {
    const e = entries[index];
    if (!e) return;
    try {
      await patchRemote("tours", e.tour.id, patch as Record<string, unknown>);
      setEntries((prev) => prev!.map((x, i) => (i === index ? { ...x, tour: { ...x.tour, ...patch } } : x)));
    } catch {
      notifyError("Enregistrement impossible. Vérifiez le réseau puis réessayez.");
    }
  };

  /** Lieu choisi (tour existant ou tour vide à créer), avec reprise des lignes du dernier chargement. */
  const applyLieu = async (target: number | "draft", which: Which, patch: Partial<Tour>) => {
    try {
      let index = target;
      if (target === "draft") {
        const t = await createTour(patch);
        index = (entries?.length ?? 0);
        void t;
      } else {
        await updateTour(target, patch);
      }
      if (which !== "chargement" || typeof index !== "number") return;
      const d = await loadData();
      const current = (await d.getTours(lvId ?? (await ensureLv()))).at(index) ?? null;
      if (!current) return;
      const lignes = await d.getLignes(current.id);
      if (!peutReprendre(lignesDuSens(lignes, "aller"))) return;
      const lieu = lieuDeChargement(current, "aller");
      const rows = await d.rpcDernierChargementLignes(lieu.siteId, lieu.adresse, current.id).catch(() => []);
      const reprises = lignesReprises(rows);
      if (!reprises.length) return;
      // Les lignes vides du sens sont remplacées par les lignes reprises.
      for (const l of lignesDuSens(lignes, "aller")) await d.deleteLigne(l.id);
      for (const r of reprises) await d.createLigne({ tour_id: current.id, sens: "aller", ...r } as Partial<TourLigne>);
      await load();
    } catch {
      notifyError("Enregistrement impossible. Vérifiez le réseau puis réessayez.");
    }
  };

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

  return (
    <section aria-labelledby="tours-title" className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 id="tours-title" className="text-base font-semibold">
          Tours
        </h2>
        {!readOnly && (
          <Button variant="secondary" leadingIcon={Plus} onClick={() => void addTour()}>
            Ajouter un tour
          </Button>
        )}
      </div>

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
            await createTour();
          }}
        />
      )}

      {ordered.map(({ e, i }) => (
        <TourCard
          key={e.tour.id}
          numero={i + 1}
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
        />
      ))}

      <LieuSheet
        open={picker !== null}
        which={picker?.which ?? "chargement"}
        projets={projets}
        sites={sites}
        onClose={() => setPicker(null)}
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
}

function TourCard({ numero, tour, lignes, readOnly, articles, sites, siteLabel, onPick, onSwap, onUpdate, onDelete, onLignesChanged, onFirstLine }: TourCardProps) {
  const label = (which: Which) => endpointLabel(tour, which, siteLabel, "Choisir…");
  const filled = (which: Which) => !!tour && (tour[`site_${which}_id`] != null || !!tour[`${which}_adresse`]);
  const both = filled("chargement") && filled("dechargement");
  const short = (which: Which) => label(which).split(",")[0];

  const navUrl = (which: Which) => {
    if (!tour) return null;
    const lat = tour[`${which}_lat`] ?? sites.find((s) => String(s.id) === String(tour[`site_${which}_id`]))?.lat ?? null;
    const lon = tour[`${which}_lon`] ?? sites.find((s) => String(s.id) === String(tour[`site_${which}_id`]))?.lon ?? null;
    return siteNavUrl({ lat, lon });
  };

  const removeRetour = async () => {
    const retour = lignesDuSens(lignes, "retour");
    const used = retour.some((l) => l.article_id != null || l.quantite != null);
    if (used && !(await confirm({ title: "Supprimer le retour et ses lignes ?", confirmLabel: "Supprimer", destructive: true }))) return;
    const d = await loadData();
    for (const l of retour) await d.deleteLigne(l.id);
    onUpdate({ avec_retour: false });
    onLignesChanged();
  };

  const addRetour = async () => {
    if (!tour) return;
    const d = await loadData();
    onUpdate({ avec_retour: true });
    await d.createLigne({ tour_id: tour.id, sens: "retour", unite: UNITE_PAR_DEFAUT });
    onLignesChanged();
  };

  return (
    <article aria-label={`Tour n°${numero}`} className="flex scroll-mt-20 flex-col gap-4 rounded-xl border bg-card p-4 md:p-5">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold">Tour n°{numero}</h3>
        {!readOnly && tour && (
          <Button variant="ghost" size="icon" aria-label={`Supprimer le tour n°${numero}`} className="text-destructive" onClick={onDelete}>
            <Trash2 />
          </Button>
        )}
      </div>

      {tour?.avec_retour && <p className="text-sm font-medium text-muted-foreground">Aller : {short("chargement")} → {short("dechargement")}</p>}

      <div className="grid grid-cols-[1fr_auto] items-end gap-2">
        <div className="flex flex-col gap-3">
          {(["chargement", "dechargement"] as const).map((which) => {
            const url = navUrl(which);
            return (
              <div key={which} className="flex flex-col gap-1.5">
                <span className="text-sm text-muted-foreground">{which === "chargement" ? "Chargement" : "Déchargement"}</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={readOnly}
                    onClick={() => onPick(which)}
                    aria-label={`${which === "chargement" ? "Lieu de chargement" : "Lieu de déchargement"} : ${label(which)}`}
                    className={`${nativeControlClass} flex h-auto min-h-9 items-center gap-2 py-1.5 text-left ${filled(which) ? "" : "text-muted-foreground"}`}
                  >
                    <MapPin className="size-4 shrink-0" aria-hidden="true" />
                    <span className="min-w-0 flex-1 break-words">{label(which)}</span>
                  </button>
                  {url ? (
                    <Button variant="ghost" size="icon" asChild>
                      <a href={url} target="_blank" rel="noreferrer" aria-label="Ouvrir dans l'app de navigation">
                        <Navigation />
                      </a>
                    </Button>
                  ) : (
                    <span className="w-9 shrink-0" aria-hidden="true" />
                  )}
                </div>
              </div>
            );
          })}
        </div>
        {!readOnly && tour && (
          <Button variant="ghost" size="icon" aria-label="Inverser chargement et livraison" onClick={onSwap} className="mb-6">
            <ArrowDownUp />
          </Button>
        )}
      </div>

      <Lignes tourId={tour?.id ?? null} sens="aller" lignes={tour ? lignesDuSens(lignes, "aller") : []} readOnly={readOnly} articles={articles} onChanged={onLignesChanged} onFirstLine={onFirstLine} />

      {tour?.avec_retour ? (
        <div className="flex flex-col gap-3 border-t pt-3">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-muted-foreground">
              Retour : {short("dechargement")} → {short("chargement")}
            </p>
            {!readOnly && (
              <Button variant="ghost" size="icon" aria-label="Supprimer le retour" onClick={() => void removeRetour()}>
                <X />
              </Button>
            )}
          </div>
          <Lignes tourId={tour.id} sens="retour" lignes={lignesDuSens(lignes, "retour")} readOnly={readOnly} articles={articles} onChanged={onLignesChanged} />
        </div>
      ) : (
        !readOnly &&
        tour && (
          <Button
            variant="tertiary"
            leadingIcon={Undo2}
            // Noms de lieux longs : le libellé revient à la ligne au lieu de déborder.
            className="h-auto min-h-9 w-full py-2 whitespace-normal text-left"
            disabled={!both}
            title={both ? undefined : "Remplir d'abord le chargement et le déchargement"}
            onClick={() => void addRetour()}
          >
            {both ? `Retour chargé : ${short("dechargement")} → ${short("chargement")}` : "Retour chargé (vers le lieu de départ)"}
          </Button>
        )
      )}
    </article>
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
}: {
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
      await patchRemote("tour_lignes", ligne.id, patch as Record<string, unknown>);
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
      await d.createLigne({ tour_id: ligne.tour_id, sens: ligne.sens, article_id: ligne.article_id, quantite: ligne.quantite, unite: ligne.unite });
      onChanged();
    });
  };

  return (
    <div className="flex flex-col gap-2">
      <ul className="flex flex-col gap-2" aria-label={sens === "retour" ? "Marchandises du retour" : "Marchandises"}>
        {rows.map((l, i) => (
          <LigneRow key={l?.id ?? `draft-${i}`} ensureLine={async () => (save(null, {}), null)} ligne={l} index={i} readOnly={readOnly} articles={articles} onSave={(p) => void save(l, p)} onDelete={l && rows.length > 1 ? () => void remove(l) : undefined} />
        ))}
      </ul>
      {!readOnly && tourId != null && (
        <Button variant="ghost" leadingIcon={Plus} className="self-start" onClick={() => void add()}>
          Ajouter une ligne
        </Button>
      )}
    </div>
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
}: {
  ensureLine?: () => Promise<{ ligneId: string | number; tourId: string | number } | null>;
  ligne: TourLigne | null;
  index: number;
  readOnly: boolean;
  articles: Article[];
  onSave: (patch: Partial<TourLigne>) => void;
  onDelete?: () => void;
}) {
  const [qte, setQte] = useState(frQty(ligne?.quantite));
  const options = useMemo(() => articles.filter((a) => a.actif !== false), [articles]);
  const n = index + 1;
  return (
    <li className="flex flex-col gap-2">
      <div className="grid grid-cols-[minmax(0,1fr)_5.5rem_5.5rem_auto_auto] items-center gap-2 max-[420px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto_auto] max-[420px]:[&>select:first-child]:col-span-4">
      <select aria-label={`Article de la ligne ${n}`} className={nativeControlClass} disabled={readOnly} defaultValue={ligne?.article_id != null ? String(ligne.article_id) : ""} onChange={(e) => onSave({ article_id: e.target.value ? Number(e.target.value) : null })}>
        <option value="">Article…</option>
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
        className={nativeControlClass}
        disabled={readOnly}
        value={qte}
        onChange={(e) => setQte(e.target.value)}
        onBlur={() => onSave({ quantite: parseFrFloat(qte) })}
      />
      <select aria-label={`Unité de la ligne ${n}`} className={nativeControlClass} disabled={readOnly} defaultValue={ligne?.unite || UNITE_PAR_DEFAUT} onChange={(e) => onSave({ unite: e.target.value })}>
        {UNITES.map((u) => (
          <option key={u.value} value={u.value}>
            {u.label}
          </option>
        ))}
      </select>
      {onDelete && !readOnly ? (
        <Button variant="ghost" size="icon" aria-label={`Supprimer la ligne ${n}`} onClick={onDelete}>
          <X />
        </Button>
      ) : (
        <span className="w-9" />
      )}
      <PhotoButton
        label={`Photos de la ligne ${n}`}
        target={ligne ? { ligneId: ligne.id, tourId: ligne.tour_id } : null}
        ensure={ensureLine}
      />
      </div>
      <PhotoStrip ligneId={ligne?.id ?? null} />
    </li>
  );
}

/** Choix d'un lieu (version simplifiée) : projets de la lettre avec adresse, sites, adresse saisie. */
function LieuSheet({
  open,
  which,
  projets,
  sites,
  onClose,
  onChoose,
}: {
  open: boolean;
  which: Which;
  projets: Projet[];
  sites: Site[];
  onClose: () => void;
  onChoose: (patch: Partial<Tour>) => void;
}) {
  const [q, setQ] = useState("");
  const nq = normalizeText(q);
  const proj = projets.filter((p) => (p.adresse ?? "").trim() && normalizeText(`${projetLabel(p)} ${p.adresse}`).includes(nq));
  const st = sites.filter((s) => normalizeText(`${s.nom} ${s.adresse ?? ""}`).includes(nq)).sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
  const choose = (patch: Partial<Tour>) => {
    setQ("");
    onChoose(patch);
  };
  return (
    <Sheet open={open} onOpenChange={(o) => !o && (setQ(""), onClose())} title={which === "chargement" ? "Lieu de chargement" : "Lieu de déchargement"}>
      <input type="search" enterKeyHint="go" aria-label="Rechercher ou saisir une adresse" placeholder="Rechercher ou saisir une adresse…" className={nativeControlClass} value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="flex max-h-[55dvh] flex-col gap-3 overflow-y-auto pb-2">
        {q.trim() && (
          <button type="button" className="rounded-lg px-3 py-2 text-left hover:bg-hover" onClick={() => choose(addressPatch(which, { adresse: q.trim() }) as Partial<Tour>)}>
            <span className="block font-medium">{q.trim()}</span>
            <span className="text-sm text-muted-foreground">Utiliser cette adresse</span>
          </button>
        )}
        {proj.length > 0 && (
          <LieuGroup title="Projets de la lettre">
            {proj.map((p) => (
              <LieuItem key={`p${p.id}`} title={projetLabel(p)} subtitle={p.adresse ?? ""} onClick={() => choose({ ...(addressPatch(which, { adresse: p.adresse ?? "", lat: p.lat, lon: p.lon }) as Partial<Tour>), projet_id: p.id })} />
            ))}
          </LieuGroup>
        )}
        <LieuGroup title="Sites">
          {st.length ? (
            st.map((s) => <LieuItem key={`s${s.id}`} title={s.nom} subtitle={s.adresse ?? ""} onClick={() => choose(sitePatch(which, s.id) as Partial<Tour>)} />)
          ) : (
            <p className="px-3 text-sm text-muted-foreground">Tapez une adresse ci-dessus.</p>
          )}
        </LieuGroup>
      </div>
    </Sheet>
  );
}

function LieuGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <h3 className="px-3 text-xs font-medium text-muted-foreground">{title}</h3>
      <ul className="flex flex-col">{children}</ul>
    </div>
  );
}

function LieuItem({ title, subtitle, onClick }: { title: string; subtitle: string; onClick: () => void }) {
  return (
    <li>
      <button type="button" className="w-full rounded-lg px-3 py-2 text-left outline-none hover:bg-hover focus-visible:ring-1 focus-visible:ring-[color:var(--focus-ring)]" onClick={onClick}>
        <span className="block font-medium">{title}</span>
        {subtitle && <span className="block text-sm text-muted-foreground">{subtitle}</span>}
      </button>
    </li>
  );
}
