import { SecondaryButton } from "@/components/app/secondary-button";
/**
 * Choix d'un lieu de chargement / déchargement (port de front/ app.js
 * 5226-5786 + tour-address.js) :
 * - sans frappe : projets de la lettre, « Chantiers récents » du client
 *   (30 jours, 5 max), sites (ordre alphabétique, ou par distance avec
 *   « Près de moi »), invite « Nouvelle adresse » ;
 * - en frappe : le texte tel quel « Utiliser cette adresse », puis complétion
 *   locale (projets, chantiers du client, autres chantiers, sites) et
 *   suggestions d'adresses BAN (≥ 3 caractères, 300 ms ; hors ligne ignorées ;
 *   en démo, jeu d'adresses fictif sans appel réseau) ;
 * - « Ici » : position GPS -> adresse (géocodage inverse) placée dans la
 *   recherche, modifiable, SANS valider ; « Près de moi » : tri par distance ;
 * - étoile « Garder comme site » sur une adresse de chantier ; « + Créer un site ».
 */
import { AddTextButton } from "@/components/app/add-text-button";
import { IconAction } from "@/components/app/icon-action";
import { ChevronRight, LocateFixed, Navigation2, Pencil, Star, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { nativeControlClass } from "@/components/app/form-field";
import { SearchForm, searchInputProps } from "@/components/app/search-field";
import { Sheet } from "@/components/app/sheet";
import { loadData, useSiteSocietesQuery, useUsagesHabituels } from "@/lib/api/queries";
import { plusUtilises } from "@/lib/logic/usages";
import { useProfile } from "@/app/session";
import { peutModifier } from "@/lib/logic/droits";
import { stripSocietePrefix } from "@/lib/logic/site-label";
import { cn } from "@/lib/utils";
import type { Projet, Site, Tour } from "@/lib/api/types";
import { addressPatch, buildCompletion, sitePatch, type BanResult, type ChantierUsage, type Which } from "@/lib/logic/tour-address";
import { aideRefusIci, demanderPosition, messageEchecPosition, type GeoResultat } from "@/lib/logic/geoloc";
import { notifyError, notifySuccess } from "@/lib/notify";
import { projetLabel } from "./today-logic";
import { openQuickCreate } from "./quick-create-host";
import { TYPO } from "@/lib/typo";

/** Distance à vol d'oiseau (haversine, R = 6 371 000 m). */
export function haversine(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const R = 6_371_000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** « N m » sous 1000 m, sinon « N.N km » (front/). */
export function formatDistance(m: number): string {
  return m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`;
}

interface Props {
  open: boolean;
  which: Which;
  projets: Projet[];
  sites: Site[];
  clientId: number | null;
  /** Chauffeur de la lettre : référence des « plus utilisés » (au bureau). */
  chauffeurId?: number | string | null;
  /** Adresse déjà posée de ce côté : préremplie dans la recherche. */
  current?: string | null;
  /** Numéro du tour concerné (titre de la fiche). */
  numero?: number;
  /** Après « Modifier » (site / projet) : rouvrir la fiche de choix. */
  onEdited?: () => void;
  onClose: () => void;
  onChoose: (patch: Partial<Tour>) => void;
}

const AUCUNE_ADRESSE_LIBRE: ChantierUsage[] = [];

export function LieuSheet({ open, which, projets, sites, clientId, chauffeurId = null, current, numero, onEdited, onClose, onChoose }: Props) {
  const profile = useProfile();
  const [q, setQ] = useState(current ?? "");
  const [ban, setBan] = useState<BanResult[]>([]);
  // Adresses posées sans chantier : propres à leur bon, jamais reproposées (Manu 09/12/2026).
  const usages = AUCUNE_ADRESSE_LIBRE;
  // « Les plus utilisés » pour ce client (compteurs 0050 ; chauffeur de la lettre au bureau).
  const habitudes = useUsagesHabituels(open ? chauffeurId : undefined);
  const [near, setNear] = useState<{ lat: number; lon: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  // Suggestions BAN : à partir de 3 caractères, 300 ms après la frappe.
  useEffect(() => {
    const text = q.trim();
    if (text.length < 3) return;
    let alive = true;
    const t = setTimeout(() => {
      void loadData()
        .then((d) => d.searchAddress(text))
        .then((r) => alive && setBan(r.slice(0, 5)))
        .catch(() => alive && setBan([])); // hors ligne : ignoré silencieusement
    }, 300);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [q]);

  const typed = q.trim();
  const items = useMemo(
    () =>
      typed
        ? buildCompletion({ query: typed, usages, clientId, sites, siteLabel: (s) => s.nom, banResults: typed.length >= 3 ? ban : [], projets })
        : [],
    [typed, usages, clientId, sites, ban, projets],
  );
  // Horodatage pris à l'ouverture (fonction impure hors du rendu).
  const plusUtilisesIds = typed ? [] : plusUtilises(habitudes.data, which, clientId);
  const plusUtilisesSites = plusUtilisesIds.map((id) => sites.find((x) => String(x.id) === id)).filter((x): x is Site => !!x);
  // Projets de la lettre, AVEC ou sans adresse (sans : « Adresse à compléter »).
  const projetsAdr = [...projets.filter((p) => (p.adresse ?? "").trim()), ...projets.filter((p) => !(p.adresse ?? "").trim())];
  const societes = useSiteSocietesQuery().data;
  const [openSoc, setOpenSoc] = useState<string | null>(null);
  // Sites proposés : ni terminés ni fusionnés, sociétés inactives exclues ;
  // groupés par société (une société à une seule adresse se choisit directement).
  const siteGroups = useMemo(() => groupSites(sites, societes ?? [], near), [sites, societes, near]);

  const choose = (patch: Partial<Tour>) => {
    setQ("");
    input.current?.blur(); // ferme le clavier
    onChoose(patch);
  };

  /**
   * « Modifier » un site ou un projet : fiche rapide existante en modification
   * (mêmes appels que le bureau : updateSite / updateProjet, nom + adresse).
   * La fiche de choix se ferme le temps de la modification, puis se rouvre ;
   * `ensuite` remplace la réouverture (projet sans adresse : choisi une fois
   * l'adresse enregistrée).
   */
  const modifier = (entity: "site" | "projet", row: { id: string | number; nom?: string | null; adresse?: string | null }, ensuite?: () => Promise<void>) => {
    setQ("");
    onClose();
    void openQuickCreate({ entity, clientId, edit: { id: row.id, values: { nom: row.nom ?? null, adresse: row.adresse ?? null } } }).then(async () => {
      if (ensuite) await ensuite();
      else onEdited?.();
    });
  };
  const crayon = (entity: "site" | "projet", row: { id: string | number; nom?: string | null; adresse?: string | null; created_by?: string | null }, nom: string) =>
    peutModifier(row, profile) ? (
      <IconAction icon={Pencil} label={`Modifier le ${entity} ${nom}`} onClick={() => modifier(entity, row)} />
    ) : undefined;
  const choisirProjet = (p: Projet) =>
    choose({ ...(addressPatch(which, { adresse: p.adresse ?? "", lat: p.lat, lon: p.lon }) as Partial<Tour>), projet_id: p.id as number });

  /** Échec de position : aide du seul appareil sur refus réel (code 1), sinon message court. */
  const echecPosition = (r: Extract<GeoResultat, { ok: false }>, suite?: string) => {
    const aide = r.raison === "refus" ? aideRefusIci() : null;
    notifyError([messageEchecPosition(r.raison), suite].filter(Boolean).join(" "), {
      description: aide ? `${aide.appareil} : ${aide.etapes.join(" ")}` : r.raison === "absent" ? undefined : "Réessayez dans un instant.",
    });
  };

  const ici = async () => {
    if (!navigator.geolocation) return notifyError("Géolocalisation indisponible sur cet appareil.");
    setLocating(true);
    try {
      const r = await demanderPosition();
      if (!r.ok) return echecPosition(r);
      const pos = r.pos;
      const adr = await (await loadData()).reverseAddress(pos.lat, pos.lng).catch(() => null);
      if (!adr) return notifyError("Adresse introuvable à cette position.");
      setQ(adr.label); // modifiable, sans valider
      input.current?.focus();
    } finally {
      setLocating(false);
    }
  };

  /**
   * Chantier nommé sans adresse (Manu 09/12/2026) : « Ici » enregistre l'adresse de la
   * position SUR le chantier (pour tout le monde), puis le choisit pour ce tour.
   */
  const iciPourChantier = async (p: Projet) => {
    if (!navigator.geolocation) return notifyError("Géolocalisation indisponible sur cet appareil.");
    setLocating(true);
    try {
      const r = await demanderPosition();
      if (!r.ok) return echecPosition(r);
      const pos = r.pos;
      const adr = await (await loadData()).reverseAddress(pos.lat, pos.lng).catch(() => null);
      if (!adr) return notifyError("Adresse introuvable à cette position.");
      await (await loadData()).updateProjet(p.id, { adresse: adr.label, lat: pos.lat, lon: pos.lng } as Partial<Projet>);
      notifySuccess(`Adresse enregistrée pour ${projetLabel(p)}.`);
      onChoose({ ...(addressPatch(which, { adresse: adr.label, lat: pos.lat, lon: pos.lng }) as Partial<Tour>), projet_id: p.id as number });
    } catch {
      notifyError("Enregistrement impossible. Vérifiez le réseau puis réessayez.");
    } finally {
      setLocating(false);
    }
  };

  const toggleNear = async () => {
    if (near) return setNear(null);
    if (!navigator.geolocation) return notifyError("Géolocalisation indisponible sur cet appareil.");
    const r = await demanderPosition();
    if (!r.ok) return echecPosition(r, "Tri par distance indisponible.");
    setNear({ lat: r.pos.lat, lon: r.pos.lng });
  };

  const garder = async (adresse: string, lat?: number | null, lon?: number | null) => {
    try {
      const site = await (await loadData()).createSite({
        nom: adresse.split(",")[0]!.trim(),
        adresse,
        lat: lat ?? null,
        lon: lon ?? null,
        statut: "actif",
        portee: clientId != null ? "chantier" : "commun",
        client_id: clientId,
      } as never);
      notifySuccess("Adresse gardée comme site.");
      choose(sitePatch(which, site.id) as Partial<Tour>);
    } catch {
      notifyError("Impossible de garder comme site. Réessayez dans un instant.");
    }
  };

  const siteRow = (s: Site, short?: string) => (
    <LieuItem
      key={`s${s.id}`}
      title={short ?? s.nom}
      subtitle={[s.adresse, near && s.lat != null && s.lon != null ? formatDistance(haversine(near, { lat: s.lat, lon: s.lon })) : null].filter(Boolean).join(" · ")}
      onClick={() => choose(sitePatch(which, s.id) as Partial<Tour>)}
      // Fiche complète (les suggestions de saisie ne portent pas created_by).
      action={crayon("site", sites.find((x) => String(x.id) === String(s.id)) ?? s, short ?? s.nom)}
    />
  );
  const chantierRow = (adresse: string, lat: number | null | undefined, lon: number | null | undefined, key: string) => (
    <LieuItem
      key={key}
      title={adresse}
      onClick={() => choose(addressPatch(which, { adresse, lat, lon }) as Partial<Tour>)}
      action={
        <IconAction icon={Star} label="Garder comme site" onClick={() => void garder(adresse, lat, lon)} />
      }
    />
  );

  return (
    <Sheet
      open={open}
      onOpenChange={(o) => !o && (setQ(""), onClose())}
      title={`${which === "chargement" ? "Chargement" : "Déchargement"}${numero ? ` - tour n°${numero}` : ""}`}
      description={which === "chargement" ? "Où chargez-vous ?" : "Où déchargez-vous ?"}
      fill
    >
      <SearchForm className="flex shrink-0 items-center gap-1">
        <div className="relative min-w-0 flex-1">
          {/* Recherche, pas un formulaire de coordonnées (cf. search-field.tsx) :
              formulaire « search » isolé de la page, name / id en « _search »,
              aucun mot d'adresse dans l'indication ni le libellé. */}
          <input
            ref={input}
            {...searchInputProps("lieu")}
            id="lieu_search"
            aria-label="Rechercher un lieu"
            placeholder="Rechercher…"
            className={`${nativeControlClass} [&::-webkit-search-cancel-button]:hidden`}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        {q && (
          <IconAction icon={X} label="Effacer la recherche" onClick={() => (setQ(""), input.current?.focus())} />
        )}
      </SearchForm>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <SecondaryButton leadingIcon={LocateFixed} loading={locating} title="Remplir avec l'adresse de votre position" onClick={() => void ici()}>
          Ici
        </SecondaryButton>
        <SecondaryButton leadingIcon={Navigation2} aria-pressed={!!near} title="Trier les sites du plus proche au plus loin" onClick={() => void toggleNear()}>
          Près de moi
        </SecondaryButton>
        <AddTextButton
          className="ml-auto"
          onClick={() => {
            const text = typed;
            setQ(""); // la recherche ne doit pas rester remplie à la réouverture
            onClose();
            void openQuickCreate({ entity: "site", text, clientId }).then((id) => id != null && onChoose(sitePatch(which, id as number) as Partial<Tour>));
          }}
        >
          Créer un site
        </AddTextButton>
      </div>
      <div data-lieu-liste className="-mx-1 flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain px-1 pb-2" onScroll={() => input.current?.blur()}>
        {typed ? (
          <>
            <LieuGroup title="Adresse saisie">
              <LieuItem title={typed} subtitle="Utiliser cette adresse" onClick={() => choose(addressPatch(which, { adresse: typed }) as Partial<Tour>)} />
            </LieuGroup>
            {(["projet", "client", "autre", "site", "ban"] as const).map((kind) => {
              const group = items.filter((it) => it.kind === kind);
              if (!group.length) return null;
              const title = { projet: "Projets du client", client: "Chantiers", autre: "Autres chantiers", site: "Sites", ban: "Adresses" }[kind];
              return (
                <LieuGroup key={kind} title={title}>
                  {group.map((it, i) =>
                    it.kind === "site"
                      ? siteRow(it.site as Site)
                      : it.kind === "projet"
                        ? (
                            <LieuItem
                              key={`p${i}`}
                              title={it.label}
                              subtitle={it.adresse}
                              onClick={() => choose({ ...(addressPatch(which, { adresse: it.adresse, lat: it.lat, lon: it.lon }) as Partial<Tour>), projet_id: (it.projet.id as number | undefined) ?? null })}
                            />
                          )
                        : chantierRow(it.adresse, it.lat, it.lon, `${kind}${i}`),
                  )}
                </LieuGroup>
              );
            })}
          </>
        ) : (
          <>
            {plusUtilisesSites.length > 0 && (
              <LieuGroup title="Les plus utilisés">{plusUtilisesSites.map((x) => siteRow(x))}</LieuGroup>
            )}
            {projetsAdr.length > 0 && (
              <LieuGroup title="Projets de la lettre">
                {projetsAdr.map((p) => {
                  const sansAdresse = !(p.adresse ?? "").trim();
                  const droit = peutModifier(p, profile);
                  if (!sansAdresse)
                    return <LieuItem key={`p${p.id}`} title={projetLabel(p)} subtitle={p.adresse ?? ""} onClick={() => choisirProjet(p)} action={crayon("projet", p, projetLabel(p))} />;
                  // Sans adresse : à compléter (fiche de modification, puis choisi) ;
                  // sans droit, visible mais non sélectionnable.
                  return (
                    <LieuItem
                      key={`p${p.id}`}
                      title={projetLabel(p)}
                      subtitle={droit ? "Adresse à compléter" : "Adresse à faire compléter par le bureau"}
                      subtitleClassName={droit ? "font-medium text-brand-text" : "italic"}
                      disabled={!droit}
                      action={
                        droit ? (
                          <IconAction icon={LocateFixed} label={`Ici : adresse de votre position pour ${projetLabel(p)}`} onClick={() => void iciPourChantier(p)} />
                        ) : undefined
                      }
                      onClick={() =>
                        modifier("projet", p, async () => {
                          const frais = (await (await loadData()).listProjets()).find((x) => String(x.id) === String(p.id));
                          if (frais && (frais.adresse ?? "").trim()) onChoose({ ...(addressPatch(which, { adresse: frais.adresse ?? "", lat: frais.lat, lon: frais.lon }) as Partial<Tour>), projet_id: frais.id as number });
                          else onEdited?.();
                        })
                      }
                    />
                  );
                })}
              </LieuGroup>
            )}

            <LieuGroup title="Sites">
              {siteGroups.map((g) =>
                g.sites.length === 1 ? (
                  siteRow(g.sites[0]!, g.societe ? `${g.societe.nom} · ${stripSocietePrefix(g.sites[0]!.nom, g.societe.nom)}` : undefined)
                ) : (
                  <li key={`soc${g.societe!.id}`} className="flex flex-col">
                    <button
                      type="button"
                      aria-expanded={openSoc === String(g.societe!.id)}
                      onClick={() => setOpenSoc((o) => (o === String(g.societe!.id) ? null : String(g.societe!.id)))}
                      className="flex min-h-12 w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left outline-none hover:bg-hover focus-visible:ring-1 focus-visible:ring-ring"
                    >
                      <span className="flex min-w-0 flex-col">
                        <span className="font-medium break-words">{g.societe!.nom}</span>
                        <span className="sr-only"> - </span>
                        <span className="text-sm text-muted-foreground">{g.sites.length} adresses</span>
                      </span>
                      <ChevronRight aria-hidden="true" className={cn("size-4 shrink-0 transition-transform", openSoc === String(g.societe!.id) && "rotate-90")} />
                    </button>
                    {openSoc === String(g.societe!.id) && <ul aria-label={`Adresses ${g.societe!.nom}`} className="ml-4 flex flex-col border-l-2 border-field-border pl-2">{g.sites.map((s) => siteRow(s, stripSocietePrefix(s.nom, g.societe!.nom)))}</ul>}
                  </li>
                ),
              )}
            </LieuGroup>
            <LieuGroup title="Nouvelle adresse">
              <li className="px-3 text-sm text-muted-foreground">Tapez une adresse ci-dessus, ou touchez « Ici » pour votre position.</li>
            </LieuGroup>
          </>
        )}
      </div>
    </Sheet>
  );
}

function LieuGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <h3 className={`px-3 pt-1 text-foreground ${TYPO.intertitreListe}`}>{title}</h3>
      <ul className="flex flex-col">{children}</ul>
    </div>
  );
}

function LieuItem({ title, subtitle, onClick, action, disabled, subtitleClassName }: { title: string; subtitle?: string; onClick: () => void; action?: ReactNode; disabled?: boolean; subtitleClassName?: string }) {
  return (
    <li className="flex items-center gap-1">
      <button type="button" disabled={disabled} className="min-h-12 min-w-0 flex-1 rounded-lg px-3 py-2 text-left outline-none hover:bg-hover focus-visible:ring-1 focus-visible:ring-[color:var(--focus-ring)] disabled:cursor-not-allowed disabled:hover:bg-transparent" onClick={onClick}>
        <span className={cn("block font-medium break-words", disabled && "text-muted-foreground")}>{title}</span>
        {subtitle && <span className={cn("block text-sm break-words text-muted-foreground", subtitleClassName)}>{subtitle}</span>}
      </button>
      {action}
    </li>
  );
}

interface SiteGroup {
  key: string;
  societe: { id: string | number; nom: string } | null;
  sites: Site[];
}

/** Sites actifs groupés par société (tri alphabétique, ou distance avec « Près de moi »). */
export function groupSites(sites: Site[], societes: { id: string | number; nom: string; actif?: boolean | null; merged_into_id?: unknown }[], near: { lat: number; lon: number } | null): SiteGroup[] {
  const socById = new Map(societes.map((x) => [String(x.id), x]));
  const dist = (s: Site) => (near && s.lat != null && s.lon != null ? haversine(near, { lat: s.lat, lon: s.lon }) : Infinity);
  const groups = new Map<string, SiteGroup>();
  for (const s of sites) {
    if (s.statut === "termine" || s.merged_into_id != null) continue;
    const soc = s.societe_id != null ? socById.get(String(s.societe_id)) : undefined;
    if (soc && (soc.actif === false || soc.merged_into_id != null)) continue;
    const key = soc ? `soc${soc.id}` : `site${s.id}`;
    const g = groups.get(key) ?? { key, societe: soc ? { id: soc.id, nom: soc.nom } : null, sites: [] };
    g.sites.push(s);
    groups.set(key, g);
  }
  const list = [...groups.values()];
  for (const g of list) g.sites.sort((a, b) => (near ? dist(a) - dist(b) : a.nom.localeCompare(b.nom, "fr")));
  const name = (g: SiteGroup) => g.societe?.nom ?? g.sites[0]!.nom;
  return list.sort((a, b) => (near ? dist(a.sites[0]!) - dist(b.sites[0]!) : name(a).localeCompare(name(b), "fr")));
}
