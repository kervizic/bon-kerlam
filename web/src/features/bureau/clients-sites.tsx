import { StateToggles } from "@/components/app/list-toolbar";
import { SecondaryButton } from "@/components/app/secondary-button";
/**
 * Écrans bureau Clients et Sites (port de front/ app.js 4347-4726) : société →
 * adresses, contacts signataires, SIREN, fusion réversible des doublons ;
 * sites (portée, client de chantier, GPS, « Ma position », « Près de moi »).
 */
import { TextAction } from "@/components/app/text-action";
import { ONGLETS_SANS_PASTILLE } from "@/lib/tabs-style";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LocateFixed, Navigation2, RotateCcw, Trash2 } from "lucide-react";
import { Tabs, TabsItem } from "@/components/ui/tabs";
import { useState } from "react";
import { AjouterButton } from "@/components/app/ajouter-button";
import { AutoField } from "@/components/app/auto-field";
import { confirm } from "@/components/app/confirm";
import { loadData, useClientsQuery, useSiteSocietesQuery } from "@/lib/api/queries";
import type { Client, ClientAdresse, Contact, Site } from "@/lib/api/types";
import { entityMissingFields } from "@/lib/logic/completeness";
import { getGps } from "@/lib/logic/photo-watermark";
import { notifyError, notifySuccess } from "@/lib/notify";
import { clientDisplayName } from "@/features/today/today-logic";
import { formatDistance, haversine } from "@/features/today/lieu-sheet";
import { EntityScreen, toId, type EntitySpec } from "./entity-screen";
import { DocumentsDuClient } from "@/features/documents/documents-partages";
import { useFusion } from "./fusion";
import { TYPO } from "@/lib/typo";

const data = loadData;
const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));
const miss = (kind: string) => (r: object) => entityMissingFields(kind, r as Record<string, unknown>);

/* ---------------------------------------------------------------- Contacts */
function ContactsSection({ client }: { client: Client }) {
  const qc = useQueryClient();
  const key = ["bureau", "contacts", client.id];
  const contacts = useQuery({ queryKey: key, queryFn: async () => (await data()).listContacts(client.id) });
  const reload = () => {
    void qc.invalidateQueries({ queryKey: key });
    void qc.invalidateQueries({ queryKey: ["contacts"] });
  };
  const save = (c: Contact, patch: Partial<Contact>) => (async () => (await data()).updateContact(c.id, patch))().then(reload);
  return (
    <section aria-labelledby={`contacts-${client.id}`} className="flex flex-col gap-3 border-t pt-4">
      <div>
        <h3 id={`contacts-${client.id}`} className={TYPO.titreCarte}>
          Contacts signataires
        </h3>
        <p className="text-sm text-muted-foreground">Signe les lettres de voiture.</p>
      </div>
      {contacts.data?.length === 0 && <p className="text-sm text-muted-foreground">Aucun contact.</p>}
      {contacts.data?.map((c) => {
        const m = entityMissingFields("contacts", c as unknown as Record<string, unknown>);
        return (
          <div key={c.id} className="grid gap-3 rounded-xl border bg-card p-4 md:grid-cols-2">
            <AutoField label="Nom" value={c.nom} missing={m.includes("Nom")} onSave={(v) => save(c, { nom: (v as string) ?? "" })} />
            <AutoField label="Téléphone" type="tel" value={c.tel} onSave={(v) => save(c, { tel: v as string | null })} />
            <AutoField label="E-mail (obligatoire)" type="email" required value={c.email} missing={m.includes("E-mail")} onSave={(v) => save(c, { email: (v as string) ?? "" })} />
            <AutoField label="Fonction" value={c.fonction} onSave={(v) => save(c, { fonction: v as string | null })} />
            <AutoField label="Habilité à signer" type="checkbox" value={!!c.signataire} onSave={(v) => save(c, { signataire: v === true })} />
            <TextAction
              icon={Trash2}
              tone="danger"
              className="self-center justify-self-start md:justify-self-end"
              onClick={async () => {
                if (!(await confirm({ title: `Supprimer le contact ${c.nom} ?`, confirmLabel: "Supprimer", destructive: true }))) return;
                try {
                  await (await data()).deleteContact(c.id);
                  reload();
                } catch (e) {
                  notifyError(`Échec : ${errorText(e)}`);
                }
              }}
            >
              Supprimer ce contact
            </TextAction>
          </div>
        );
      })}
      <AjouterButton
        className="self-start"
        onClick={async () => {
          try {
            await (await data()).createContact({ client_id: client.id, nom: "Nouveau contact", email: "a-completer@kerlam.fr", signataire: false });
            reload();
          } catch (e) {
            notifyError(`Création impossible : ${errorText(e)}`);
          }
        }}
      >
        Ajouter un contact
      </AjouterButton>
    </section>
  );
}

/* ---------------------------------------------------- Adresses (société) */
function AdressesSection({ client }: { client: Client }) {
  const qc = useQueryClient();
  const key = ["bureau", "client-adresses", client.id];
  const adresses = useQuery({ queryKey: key, queryFn: async () => (await data()).listClientAdresses(client.id) });
  const reload = () => void qc.invalidateQueries({ queryKey: key });
  const save = (a: ClientAdresse, patch: Partial<ClientAdresse>) => (async () => (await data()).updateClientAdresse(a.id, patch))().then(reload);
  return (
    <section aria-labelledby={`adresses-${client.id}`} className="flex flex-col gap-3 border-t pt-4">
      <h3 id={`adresses-${client.id}`} className={TYPO.titreCarte}>
        Adresses de la société
      </h3>
      {adresses.data?.length === 0 && <p className="text-sm text-muted-foreground">Une seule adresse : celle de la fiche.</p>}
      {adresses.data?.map((a) => (
        <div key={a.id} className="grid gap-3 rounded-xl border bg-card p-4 md:grid-cols-2">
          <AutoField label="Libellé" value={a.libelle} onSave={(v) => save(a, { libelle: v as string | null })} />
          <AutoField label="Adresse" value={a.adresse} onSave={(v) => save(a, { adresse: v as string | null })} />
          <AutoField label="Adresse principale" type="checkbox" value={!!a.is_principale} onSave={(v) => save(a, { is_principale: v === true })} />
        </div>
      ))}
      <AjouterButton
        className="self-start"
        onClick={async () => {
          try {
            await (await data()).createClientAdresse({ client_id: client.id, libelle: "Nouvelle adresse", adresse: null, is_principale: !adresses.data?.length, actif: true });
            reload();
          } catch (e) {
            notifyError(`Création impossible : ${errorText(e)}`);
          }
        }}
      >
        Ajouter une adresse
      </AjouterButton>
    </section>
  );
}

/* ------------------------------------------------------------------ Clients */
export function ClientsPage({ section }: { section?: { page: string; id: string } } = {}) {
  const qc = useQueryClient();
  const key = ["bureau", "clients"];
  const rows = useQuery({ queryKey: key, queryFn: async () => (await data()).listClients() });
  const fusion = useFusion<Client>({
    kind: "clients",
    rows: rows.data,
    label: (r) => r.raison_sociale || `Client #${r.id}`,
    sub: (r) => r.adresse || (r.aliases ?? []).join(", ") || r.alias || "",
    details: (r) => [r.adresse ?? "", r.siren ? `SIREN ${r.siren}` : ""],
    reload: () => qc.invalidateQueries({ queryKey: key }),
  });
  const spec: EntitySpec<Client> = {
    title: "Clients",
    queryKey: key,
    related: [["clients"]],
    list: async () => (await data()).listClients(),
    update: async (id, p) => (await data()).updateClient(id, p),
    create: { label: "Ajouter un client", make: async () => (await data()).createClient({ raison_sociale: "Nouveau client", actif: true }) },
    columns: [
      { id: "nom", header: "Client", cell: (c) => clientDisplayName(c), sort: (c) => clientDisplayName(c) },
      { id: "adresse", header: "Adresse", cell: (c) => c.adresse ?? "", sort: (c) => c.adresse ?? "" },
      { id: "siren", header: "SIREN", cell: (c) => c.siren ?? "", className: "tabular-nums" },
    ],
    searchText: (c) => `${c.raison_sociale} ${c.alias ?? ""} ${(c.aliases ?? []).join(" ")} ${c.siren ?? ""} ${c.adresse ?? ""}`,
    cardTitle: (c) => clientDisplayName(c),
    cardSubtitle: (c) => c.siren ?? "",
    pills: (c) => (c.actif === false ? [{ label: "Inactif", tone: "expired" }] : []),
    missing: miss("clients"),
    fields: [
      { key: "raison_sociale", label: "Raison sociale", missingAs: "Nom" },
      { key: "siren", label: "SIREN" },
      { key: "adresse", label: "Adresse", missingAs: "Adresse", wide: true },
      { key: "actif", label: "Client actif", type: "checkbox", wide: true },
    ],
    extra: (c) => (
      <>
        <AdressesSection client={c} />
        <ContactsSection client={c} />
        {/* 0052 : dossier du client (mêmes lignes que l'entrée Documents du bureau). */}
        <DocumentsDuClient clientId={c.id} nomClient={c.raison_sociale} />
      </>
    ),
    toolbar: fusion.button,
    beforeList: fusion.banner,
    emptyTitle: "Aucun client.",
  };
  return (
    <>
      <EntityScreen spec={spec} section={section} />
      {fusion.sheet}
    </>
  );
}

/* -------------------------------------------------------------------- Sites */
export function SitesPage({ section, integre }: { section?: { page: string; id: string }; integre?: { recherche: string; principal?: boolean } } = {}) {
  const qc = useQueryClient();
  const key = ["bureau", "sites"];
  const rows = useQuery({ queryKey: key, queryFn: async () => (await data()).listSites() });
  const clients = useClientsQuery();
  const societes = useSiteSocietesQuery();
  const [near, setNear] = useState<{ lat: number; lon: number } | null>(null);
  // Écart voulu avec front/ (Manu 05/12/2026) : onglet « Terminés » pour revoir et rouvrir un site.
  const [termines, setTermines] = useState(false);
  const keyTermines = ["bureau", "sites-termines"];
  const [locating, setLocating] = useState(false);
  const societe = (s: Site) => societes.data?.find((x) => String(x.id) === String(s.societe_id))?.nom ?? "";
  const dist = (s: Site) => (near && s.lat != null && s.lon != null ? haversine(near, { lat: s.lat, lon: s.lon }) : null);
  const fusion = useFusion<Site>({
    kind: "sites",
    rows: rows.data,
    label: (r) => r.nom || `Site #${r.id}`,
    sub: (r) => r.adresse || "",
    details: (r) => [`Société : ${societe(r) || "aucune"}`, r.adresse ?? ""],
    reload: () => qc.invalidateQueries({ queryKey: key }),
  });

  const toggleNear = async () => {
    if (near) return setNear(null);
    setLocating(true);
    const pos = await getGps(10_000).catch(() => null);
    setLocating(false);
    if (!pos) return notifyError("Impossible d'obtenir la position (autorisation refusée ?).");
    setNear({ lat: pos.lat, lon: pos.lng });
  };

  const maPosition = async (patch: (p: Partial<Site>) => Promise<void>) => {
    if (!navigator.geolocation) return notifyError("Géolocalisation non disponible sur cet appareil.");
    const pos = await getGps(10_000).catch(() => null);
    if (!pos) return notifyError("Impossible d'obtenir la position (autorisation refusée ?).");
    await patch({ lat: pos.lat, lon: pos.lng } as Partial<Site>);
  };

  const spec: EntitySpec<Site> = {
    title: "Sites",
    queryKey: termines ? keyTermines : key,
    related: [["sites"], key, keyTermines],
    list: async () => (termines ? (await data()).listSitesTermines() : (await data()).listSites()),
    update: async (id, p) => (await data()).updateSite(id, p),
    create: { label: "Ajouter un site", make: async () => (await data()).createSite({ nom: "Nouveau site", portee: "commun", statut: "actif" } as Partial<Site>) },
    columns: [
      { id: "nom", header: "Site", cell: (s) => s.nom, sort: (s) => s.nom },
      { id: "societe", header: "Société", cell: societe, sort: societe },
      { id: "adresse", header: "Adresse", cell: (s) => s.adresse ?? "", sort: (s) => s.adresse ?? "" },
      ...(near ? [{ id: "distance", header: "Distance", cell: (s: Site) => (dist(s) != null ? formatDistance(dist(s)!) : ""), sort: (s: Site) => dist(s) ?? Infinity, className: "tabular-nums" }] : []),
    ],
    searchText: (s) => `${s.nom} ${societe(s)} ${s.adresse ?? ""}`,
    cardTitle: (s) => s.nom,
    cardSubtitle: (s) => [societe(s), s.adresse, dist(s) != null ? formatDistance(dist(s)!) : null].filter(Boolean).join(" · "),
    pills: (s) => [{ label: s.portee === "chantier" ? "Chantier" : "Commun", tone: "neutral" }, ...(s.statut === "termine" ? [{ label: "Terminé", tone: "expired" as const }] : [])],
    missing: miss("sites"),
    fields: [
      { key: "nom", label: "Nom", missingAs: "Nom" },
      { key: "portee", label: "Portée", type: "select", options: [{ value: "commun", label: "Commun" }, { value: "chantier", label: "Chantier" }] },
      { key: "client_id", label: "Client (chantier uniquement)", type: "select", options: (clients.data ?? []).map((c) => ({ value: String(c.id), label: c.raison_sociale })), toValue: toId, hidden: (s) => s.portee !== "chantier" },
      { key: "adresse", label: "Adresse", missingAs: "Adresse", wide: true },
      { key: "lat", label: "Latitude", type: "decimal" },
      { key: "lon", label: "Longitude", type: "decimal" },
      { key: "statut", label: "Statut", type: "select", options: [{ value: "actif", label: "Actif" }, { value: "termine", label: "Terminé" }] },
    ],
    extra: (_s, { patch }) => (
      <SecondaryButton leadingIcon={LocateFixed} className="mt-2" onClick={() => void maPosition(patch)}>
        Ma position
      </SecondaryButton>
    ),
    toolbar: (
      <>
        <StateToggles label="Ordre des sites" items={[{ id: "pres", label: "Près de moi", icon: Navigation2, busy: locating }]} actifs={near ? ["pres"] : []} onBasculer={() => void toggleNear()} className="-ml-3" />
        {!termines && fusion.button}
      </>
    ),
    beforeList: (
      <>
        <Tabs className={ONGLETS_SANS_PASTILLE} aria-label="Statut des sites" selectedIndex={termines ? 1 : 0} onSelect={(i) => setTermines(i === 1)}>
          <TabsItem index={0} label="Actifs" />
          <TabsItem index={1} label="Terminés" />
        </Tabs>
        {!termines && fusion.banner}
      </>
    ),
    actions: termines
      ? [
          {
            label: "Rouvrir le site",
            icon: RotateCcw,
            onSelect: async (site) => {
              try {
                await (await data()).updateSite(site.id, { statut: "actif" });
                await Promise.all([key, keyTermines, ["sites"]].map((k) => qc.invalidateQueries({ queryKey: k })));
                notifySuccess(`Site rouvert : ${site.nom}`);
              } catch (e) {
                notifyError(`Échec : ${e instanceof Error ? e.message : String(e)}`);
              }
            },
          },
        ]
      : undefined,
    emptyTitle: termines ? "Aucun site terminé." : "Aucun site.",
  };
  // « Près de moi » : du plus proche au plus loin.
  if (near) spec.order = (list) => [...list].sort((a, b) => (dist(a) ?? Infinity) - (dist(b) ?? Infinity));
  return (
    <>
      <EntityScreen spec={spec} section={section} integre={integre} />
      {fusion.sheet}
    </>
  );
}
