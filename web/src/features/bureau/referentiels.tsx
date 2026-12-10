import { SecondaryButton } from "@/components/app/secondary-button";
/**
 * Écrans bureau des référentiels (port de front/ app.js 4035-5226, 5786-5877) :
 * Projets, Camions, Chauffeurs, Articles, Prestations, Utilisateurs. Mêmes
 * champs, mêmes libellés, enregistrement à la volée.
 */
import { useQuery } from "@tanstack/react-query";
import { LogOut } from "lucide-react";
import { useProfile } from "@/app/session";
import { confirm } from "@/components/app/confirm";
import { Checkbox } from "@/components/ui/checkbox";
import { loadData, useCamionsQuery, useClientsQuery, useContactsQuery, useMaterielsQuery } from "@/lib/api/queries";
import type { Article, Camion, Chauffeur, Prestation, Projet, Utilisateur } from "@/lib/api/types";
import { formatDateFr } from "@/lib/format";
import { entityMissingFields } from "@/lib/logic/completeness";
import { notifyError, notifyInfo, notifySuccess } from "@/lib/notify";
import { nativeControlClass } from "@/components/app/form-field";
import { useState } from "react";
import { clientDisplayName } from "@/features/today/today-logic";
import { ChauffeurDocuments } from "./chauffeur-documents";
import { alerteJours, echeancePill, editableRoles, rolePrincipal, toggleRole } from "./bureau-logic";
import { EntityScreen, toId, type EntitySpec } from "./entity-screen";

const data = loadData;
const opt = <T extends { id: string | number }>(rows: T[] | undefined, label: (r: T) => string) => (rows ?? []).map((r) => ({ value: String(r.id), label: label(r) }));
const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));

export { useReglages } from "./use-reglages";
import { useReglages } from "./use-reglages";
import { TYPO } from "@/lib/typo";

/* ------------------------------------------------------------------ Projets */
const PROJET_STATUTS: Record<string, string> = { actif: "Actif", termine: "Terminé", suspendu: "Suspendu" };
export function useProjetsSpec(): EntitySpec<Projet> {
  const clients = useClientsQuery();
  const contacts = useContactsQuery();
  const clientNom = (p: Projet) => {
    const c = clients.data?.find((x) => String(x.id) === String(p.client_id));
    return c ? clientDisplayName(c) : "-";
  };
  const spec: EntitySpec<Projet> = {
    title: "Projets",
    queryKey: ["bureau", "projets"],
    related: [["projets"]],
    list: async () => (await data()).listProjets(),
    update: async (id, p) => (await data()).updateProjet(id, p),
    create: {
      label: "Ajouter un projet",
      guard: () => (clients.data?.length ? null : "Créez d'abord un client."),
      make: async () => (await data()).createProjet({ client_id: clients.data![0]!.id, nom: "Nouveau projet", statut: "actif" }),
    },
    columns: [
      { id: "nom", header: "Projet", cell: (p) => p.nom || p.ref_contrat || `Projet #${p.id}`, sort: (p) => p.nom ?? "" },
      { id: "client", header: "Client", cell: clientNom, sort: clientNom },
      { id: "ref", header: "Référence contrat", cell: (p) => p.ref_contrat ?? "", sort: (p) => p.ref_contrat ?? "" },
      { id: "fin", header: "Fin", cell: (p) => formatDateFr(p.date_fin), sort: (p) => p.date_fin ?? "" },
    ],
    searchText: (p) => `${p.nom ?? ""} ${p.ref_contrat ?? ""} ${clientNom(p)}`,
    cardTitle: (p) => p.nom || p.ref_contrat || `Projet #${p.id}`,
    cardSubtitle: clientNom,
    pills: (p) => [{ label: PROJET_STATUTS[p.statut ?? "actif"] ?? String(p.statut), tone: p.statut === "termine" ? "neutral" : p.statut === "suspendu" ? "soon" : "ok" }],
    missing: (p) => entityMissingFields("projets", p as unknown as Record<string, unknown>),
    fields: [
      { key: "nom", label: "Nom du projet", missingAs: "Nom" },
      { key: "adresse", label: "Adresse" },
      { key: "client_id", label: "Client", type: "select", options: opt(clients.data, (c) => c.raison_sociale), toValue: toId },
      { key: "ref_contrat", label: "Référence contrat" },
      { key: "ref_ordre_mission", label: "Référence ordre de mission" },
      { key: "ligne_regie", label: "Ligne de régie" },
      { key: "tarif", label: "Tarif", type: "decimal" },
      { key: "contact_id", label: "Contact par défaut", type: "select", options: (p) => opt(contacts.data?.filter((c) => String(c.client_id) === String(p.client_id)), (c) => c.nom), toValue: toId },
      { key: "date_debut", label: "Date de début", type: "date" },
      { key: "date_fin", label: "Date de fin", type: "date" },
      { key: "statut", label: "Statut", type: "select", options: [{ value: "actif", label: "Actif" }, { value: "termine", label: "Terminé" }, { value: "suspendu", label: "Suspendu" }] },
    ],
    emptyTitle: "Aucun projet.",
  };
  return spec;
}

export function ProjetsPage({ section, integre }: { section?: { page: string; id: string }; integre?: { recherche: string; principal?: boolean } } = {}) {
  return <EntityScreen spec={useProjetsSpec()} section={section} integre={integre} />;
}

/* ------------------------------------------------------------------ Camions */
export function useCamionsSpec(): EntitySpec<Camion> {
  const reglages = useReglages();
  const materiels = useMaterielsQuery();
  const seuil = alerteJours(reglages.data);
  const spec: EntitySpec<Camion> = {
    title: "Camions",
    queryKey: ["bureau", "camions"],
    related: [["camions"]],
    list: async () => (await data()).listCamions(),
    update: async (id, p) => (await data()).updateCamion(id, p),
    create: { label: "Ajouter un camion", ask: { label: "Immatriculation du nouveau camion", uppercase: true }, make: async (v) => (await data()).createCamion({ immatriculation: (v ?? "").toUpperCase(), actif: true }) },
    columns: [
      { id: "immat", header: "Immatriculation", cell: (c) => c.immatriculation, sort: (c) => c.immatriculation },
      { id: "type", header: "Type", cell: (c) => c.type ?? "", sort: (c) => c.type ?? "" },
      { id: "ptac", header: "PTAC (kg)", cell: (c) => (c.ptac_kg != null ? c.ptac_kg.toLocaleString("fr-FR") : ""), sort: (c) => c.ptac_kg ?? null, className: "tabular-nums" },
      { id: "chrono", header: "Chronotachygraphe", cell: (c) => formatDateFr(c.chrono_echeance), sort: (c) => c.chrono_echeance ?? "" },
    ],
    searchText: (c) => `${c.immatriculation} ${c.type ?? ""}`,
    cardTitle: (c) => c.immatriculation,
    cardSubtitle: (c) => c.type ?? "",
    pills: (c) => [...(echeancePill(c.ct_echeance, seuil) ? [{ ...echeancePill(c.ct_echeance, seuil)!, label: `CT : ${echeancePill(c.ct_echeance, seuil)!.label}` }] : []), ...(c.actif ? [] : [{ label: "Inactif", tone: "expired" as const }])],
    fields: [
      { key: "immatriculation", label: "Immatriculation", uppercase: true },
      { key: "type", label: "Type" },
      { key: "ptac_kg", label: "PTAC (kg)", type: "number" },
      { key: "poids_vide_kg", label: "Poids à vide (kg)", type: "number" },
      { key: "volume_benne_m3", label: "Volume benne (m³)", type: "decimal" },
      { key: "materiel_id", label: "Matériel", type: "select", options: opt(materiels.data, (m) => m.libelle), toValue: toId },
      { key: "ct_echeance", label: "Échéance contrôle technique", type: "date" },
      { key: "chrono_echeance", label: "Échéance chronotachygraphe", type: "date" },
      { key: "actif", label: "Camion en service", type: "checkbox", wide: true },
    ],
    emptyTitle: "Aucun camion.",
  };
  return spec;
}

export function CamionsPage({ section }: { section?: { page: string; id: string } } = {}) {
  return <EntityScreen spec={useCamionsSpec()} section={section} />;
}

/* --------------------------------------------------------------- Chauffeurs */
export function useChauffeursSpec(): EntitySpec<Chauffeur> {
  const camions = useCamionsQuery();
  const profile = useProfile();
  const roles = profile?.roles ?? [];
  const camionImmat = (c: Chauffeur) => camions.data?.find((x) => String(x.id) === String(c.camion_id))?.immatriculation ?? "";
  const spec: EntitySpec<Chauffeur> = {
    title: "Chauffeurs",
    queryKey: ["bureau", "chauffeurs"],
    related: [["chauffeurs"]],
    list: async () => (await data()).listChauffeurs(),
    update: async (id, p) => (await data()).updateChauffeur(id, p),
    create: { label: "Ajouter un chauffeur", ask: { label: "Nom du nouveau chauffeur" }, make: async (v) => (await data()).createChauffeur({ nom: v ?? "", actif: true }) },
    columns: [
      { id: "nom", header: "Nom", cell: (c) => c.nom, sort: (c) => c.nom },
      { id: "email", header: "E-mail", cell: (c) => c.email ?? "", sort: (c) => c.email ?? "" },
      { id: "tel", header: "Téléphone", cell: (c) => c.tel ?? "" },
      { id: "camion", header: "Camion", cell: camionImmat, sort: camionImmat },
    ],
    searchText: (c) => `${c.nom} ${c.email ?? ""} ${c.tel ?? ""}`,
    cardTitle: (c) => c.nom,
    cardSubtitle: (c) => c.email ?? "",
    pills: (c) => [...(c.date_sortie ? [{ label: `Parti le ${formatDateFr(c.date_sortie)}`, tone: "expired" as const }] : []), ...(c.actif === false && !c.date_sortie ? [{ label: "Inactif", tone: "neutral" as const }] : [])],
    fields: [
      // Civilité (0048, Manu 09/12/2026) : « M. » / « Mme », vide = non affichée.
      { key: "civilite", label: "Civilité", type: "select", options: [{ value: "M.", label: "M." }, { value: "Mme", label: "Mme" }], toValue: (v) => (v ? v : null) },
      { key: "nom", label: "Nom" },
      { key: "tel", label: "Téléphone", type: "tel" },
      { key: "email", label: "E-mail (connexion Google)", type: "email" },
      { key: "camion_id", label: "Camion attribué", type: "select", options: opt(camions.data, (c) => c.immatriculation), toValue: toId },
      {
        key: "nav_app",
        label: "Application de navigation",
        type: "select",
        options: [
          { value: "google_maps", label: "Google Maps" },
          { value: "waze", label: "Waze" },
          { value: "apple_plans", label: "Plans (Apple)" },
        ],
      },
      { key: "theme", label: "Thème", type: "select", options: [{ value: "auto", label: "Auto" }, { value: "clair", label: "Clair" }, { value: "sombre", label: "Sombre" }] },
      { key: "actif", label: "Chauffeur en service", type: "checkbox", wide: true },
    ],
    extra: (c) => (
      <div className="flex flex-col gap-4 border-t pt-4">
        {roles.includes("admin") && <ChauffeurDocuments chauffeur={c} />}
        {roles.includes("bureau") && !c.date_sortie && (
          <SecondaryButton
            leadingIcon={LogOut}
            className="self-start"
            onClick={async () => {
              if (!(await confirm({ title: `Confirmer le départ de ${c.nom} ?`, confirmLabel: "Confirmer le départ", destructive: true }))) return;
              try {
                await (await data()).workerChauffeurDepart(c.id);
                notifySuccess("Départ enregistré.");
              } catch (e) {
                notifyError(`Le service n'a pas répondu : ${errorText(e)}`);
              }
            }}
          >
            Départ du salarié
          </SecondaryButton>
        )}
      </div>
    ),
    emptyTitle: "Aucun chauffeur.",
  };
  return spec;
}

export function ChauffeursPage({ section }: { section?: { page: string; id: string } } = {}) {
  return <EntityScreen spec={useChauffeursSpec()} section={section} />;
}

/* ----------------------------------------------------------------- Articles */
const UNITES_ARTICLE = [
  ["t", "tonne"],
  ["m3", "m³"],
  ["unite", "unité"],
  ["benne", "benne"],
] as const;

/** front/ handleFusionArticle : fusion « avec… » ; sans fonction serveur, message explicatif. */
function ArticleFusion({ article }: { article: Article }) {
  const all = useQuery({ queryKey: ["bureau", "articles"], queryFn: async () => (await data()).listArticlesAll() });
  const others = (all.data ?? []).filter((a) => String(a.id) !== String(article.id));
  const [target, setTarget] = useState("");
  const cible = others.find((o) => String(o.id) === target);
  return (
    <div className="flex flex-col gap-2 border-t pt-4">
      <h3 className={TYPO.titreCarte}>Fusionner avec…</h3>
      {others.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aucun autre article à fusionner.</p>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label="Article cible de la fusion" className={`${nativeControlClass} max-w-xs`} value={target} onChange={(e) => setTarget(e.target.value)}>
            <option value="">Choisir l'article…</option>
            {others.map((o) => (
              <option key={o.id} value={String(o.id)}>
                {o.nom}
              </option>
            ))}
          </select>
          <SecondaryButton
            disabled={!cible}
            onClick={async () => {
              if (!cible) return;
              try {
                await (await data()).rpcFusionnerArticle();
                notifySuccess("Fusion effectuée.");
              } catch {
                notifyInfo(
                  "Fusion non disponible dans cette bêta",
                  `Aucune fonction serveur dédiée n'existe encore. Fusionnez à la main : désactivez « ${article.nom} » et reportez ses lignes sur « ${cible.nom} ».`,
                );
              }
            }}
          >
            Fusionner
          </SecondaryButton>
        </div>
      )}
    </div>
  );
}

export function useArticlesSpec(): EntitySpec<Article> {
  const spec: EntitySpec<Article> = {
    title: "Articles",
    queryKey: ["bureau", "articles"],
    related: [["articles"]],
    list: async () => (await data()).listArticlesAll(),
    update: async (id, p) => (await data()).updateArticle(id, p),
    create: { label: "Ajouter un article", ask: { label: "Nom du nouvel article" }, make: async (v) => (await data()).createArticle({ nom: v ?? "", unites: ["t"], actif: true }) },
    columns: [
      { id: "nom", header: "Article", cell: (a) => a.nom, sort: (a) => a.nom },
      { id: "unites", header: "Unités", cell: (a) => (a.unites ?? []).map((u) => UNITES_ARTICLE.find(([v]) => v === u)?.[1] ?? u).join(", ") },
      { id: "densite", header: "Densité (t/m³)", cell: (a) => (a.densite_t_m3 != null ? String(a.densite_t_m3).replace(".", ",") : ""), sort: (a) => a.densite_t_m3 ?? null, className: "tabular-nums" },
    ],
    searchText: (a) => `${a.nom} ${a.commentaire_interne ?? ""}`,
    cardTitle: (a) => a.nom,
    cardSubtitle: (a) => (a.commentaire_interne ? a.commentaire_interne.slice(0, 60) : ""),
    pills: (a) => (a.actif === false ? [{ label: "Inactif", tone: "expired" }] : []),
    fields: [
      { key: "nom", label: "Nom (imprimé sur la lettre de voiture)", wide: true },
      { key: "commentaire_interne", label: "Commentaire interne (jamais imprimé)", type: "textarea", wide: true },
      { key: "densite_t_m3", label: "Densité (t/m³)", type: "decimal" },
      { key: "poids_unitaire_t", label: "Poids unitaire (t/unité)", type: "decimal" },
      { key: "actif", label: "Article actif", type: "checkbox", wide: true },
    ],
    extra: (a, { patch }) => (
      <>
      <fieldset className="flex flex-col gap-2 border-t pt-4">
        <legend className="text-sm font-medium">Unités disponibles</legend>
        <div className="flex flex-wrap gap-4">
          {UNITES_ARTICLE.map(([v, label]) => (
            <label key={v} className="flex min-h-12 items-center gap-2 text-sm">
              <Checkbox
                checked={(a.unites ?? []).includes(v)}
                onCheckedChange={(on) => {
                  const set = new Set(a.unites ?? []);
                  if (on) set.add(v);
                  else set.delete(v);
                  void patch({ unites: [...set] }).catch((e: unknown) => notifyError(`Échec : ${errorText(e)}`));
                }}
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      <ArticleFusion article={a} />
      </>
    ),
    emptyTitle: "Aucun article.",
  };
  return spec;
}

export function ArticlesPage({ section }: { section?: { page: string; id: string } } = {}) {
  return <EntityScreen spec={useArticlesSpec()} section={section} />;
}

/* -------------------------------------------------------------- Prestations */
const UNITES_PRESTATION = [
  { value: "jour", label: "jour" },
  { value: "heure", label: "heure" },
  { value: "unite", label: "unité" },
];

export function usePrestationsSpec(): EntitySpec<Prestation> {
  const spec: EntitySpec<Prestation> = {
    title: "Prestations",
    queryKey: ["bureau", "prestations"],
    related: [["prestations"]],
    list: async () => (await data()).listPrestationsAll(),
    update: async (id, p) => (await data()).updatePrestation(id, p),
    create: { label: "Ajouter une prestation", ask: { label: "Libellé de la nouvelle prestation" }, make: async (v) => (await data()).createPrestation({ libelle: v ?? "", unite_defaut: "jour", actif: true }) },
    columns: [
      { id: "libelle", header: "Prestation", cell: (p) => p.libelle, sort: (p) => p.libelle },
      { id: "unite", header: "Unité par défaut", cell: (p) => UNITES_PRESTATION.find((u) => u.value === p.unite_defaut)?.label ?? p.unite_defaut ?? "", sort: (p) => p.unite_defaut ?? "" },
    ],
    searchText: (p) => `${p.libelle} ${p.commentaire_interne ?? ""}`,
    cardTitle: (p) => p.libelle,
    cardSubtitle: (p) => (p.unite_defaut ? `Unité par défaut : ${p.unite_defaut}` : ""),
    pills: (p) => (p.actif === false ? [{ label: "Inactive", tone: "expired" }] : []),
    fields: [
      { key: "libelle", label: "Libellé (imprimé sur la lettre de voiture)", wide: true },
      { key: "unite_defaut", label: "Unité par défaut", type: "select", options: UNITES_PRESTATION },
      { key: "commentaire_interne", label: "Commentaire interne (jamais imprimé)", type: "textarea", wide: true },
      { key: "actif", label: "Prestation active", type: "checkbox", wide: true },
    ],
    emptyTitle: "Aucune prestation.",
  };
  return spec;
}

export function PrestationsPage({ section }: { section?: { page: string; id: string } } = {}) {
  return <EntityScreen spec={usePrestationsSpec()} section={section} />;
}

/* ------------------------------------------------------------- Utilisateurs */
const ROLE_LABEL: Record<string, string> = { chauffeur: "Chauffeur", bureau: "Bureau", admin: "Admin" };

export function useUtilisateursSpec(): EntitySpec<Utilisateur> {
  const me = useProfile()?.roles ?? [];
  const spec: EntitySpec<Utilisateur> = {
    title: "Utilisateurs",
    description: "Liste blanche : seuls ces e-mails peuvent se connecter.",
    queryKey: ["bureau", "utilisateurs"],
    list: async () => (await data()).listUtilisateurs(),
    update: async (id, p) => (await data()).updateUtilisateur(id, p),
    create: { label: "Ajouter un utilisateur", ask: { label: "E-mail du nouvel utilisateur", type: "email" }, make: async (v) => (await data()).createUtilisateur({ email: (v ?? "").toLowerCase(), role: "chauffeur", roles: ["chauffeur"], actif: true }) },
    columns: [
      { id: "email", header: "E-mail", cell: (u) => u.email, sort: (u) => u.email },
      { id: "nom", header: "Nom", cell: (u) => u.nom ?? "", sort: (u) => u.nom ?? "" },
    ],
    searchText: (u) => `${u.email} ${u.nom ?? ""} ${(u.roles ?? []).join(" ")}`,
    cardTitle: (u) => u.email,
    cardSubtitle: (u) => u.nom ?? "",
    pills: (u) => [...(u.roles ?? []).map((r) => ({ label: ROLE_LABEL[r] ?? r, tone: "brand" as const })), ...(u.actif === false ? [{ label: "Inactif", tone: "expired" as const }] : [])],
    fields: [
      { key: "email", label: "E-mail", type: "email" },
      { key: "nom", label: "Nom" },
      { key: "actif", label: "Compte actif", type: "checkbox", wide: true },
      // 0051 : lettres de ce compte ignorées dans « Les plus utilisés » (comptes de test).
      { key: "exclu_statistiques", label: "Exclu des statistiques (comptes de test)", type: "checkbox", wide: true },
    ],
    extra: (u, { patch }) => (
      <fieldset className="flex flex-col gap-2 border-t pt-4">
        <legend className="text-sm font-medium">Rôles</legend>
        <div className="flex flex-wrap gap-4">
          {["chauffeur", "bureau", "admin"].map((r) => {
            const editable = editableRoles(me).includes(r);
            return (
              <label key={r} className="flex min-h-12 items-center gap-2 text-sm">
                <Checkbox
                  checked={(u.roles ?? []).includes(r)}
                  disabled={!editable}
                  onCheckedChange={(on) => {
                    const next = toggleRole(u.roles ?? [], r, on, me);
                    if (!next) return;
                    void patch({ roles: next, role: rolePrincipal(next) } as Partial<Utilisateur>).catch((e: unknown) => notifyError(`Échec : ${errorText(e)}`));
                  }}
                />
                {ROLE_LABEL[r]}
              </label>
            );
          })}
        </div>
        {!me.includes("admin") && <p className="text-sm text-muted-foreground">Le rôle Admin n'est donné ou retiré que par un administrateur.</p>}
      </fieldset>
    ),
    emptyTitle: "Aucun utilisateur.",
  };
  return spec;
}

export function UtilisateursPage({ section }: { section?: { page: string; id: string } } = {}) {
  return <EntityScreen spec={useUtilisateursSpec()} section={section} />;
}
