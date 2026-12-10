/**
 * Documents d'ENTREPRISE et de CLIENTS (migration 0052, accord de Manu du 10/12/2026), partie
 * pure : libellés, types par portée, titres, chemins storage, ordre de l'album, regroupement
 * par client. Indépendant du menu : servira tel quel au futur « Entreprise > Documents ».
 */
import type { DocPartagePortee, DocPartageType, DocumentPartage, DocumentPartageAlbum, DocumentPartageFichier, IdLike } from "@/lib/api/types";

export const BUCKET_PARTAGES = "documents-entreprise";
export const MAX_FICHIERS = 30;

export const TYPES_PARTAGES: Readonly<Record<DocPartageType, string>> = {
  licence_transport: "Licences de transport",
  duer: "Document unique (DUER)",
  recepisse_dechets: "Récépissé de transport de déchets",
  charte: "Charte",
  protocole_securite: "Protocole de sécurité",
  plan_prevention: "Plan de prévention",
  acces_site: "Conditions d'accès au site",
  attestation_louageur: "Attestation de louageur",
  autre: "Autre document",
};

export const TYPES_PAR_PORTEE: Readonly<Record<DocPartagePortee, readonly DocPartageType[]>> = {
  entreprise: ["licence_transport", "duer", "recepisse_dechets", "autre"],
  client: ["charte", "protocole_securite", "plan_prevention", "acces_site", "attestation_louageur", "autre"],
};

/** Mêmes règles que la base (0052) : message à afficher, ou null si le document est valide. */
export function erreurDocPartage(d: Pick<DocumentPartage, "portee" | "type" | "client_id" | "chauffeur_id" | "libelle">, nbFichiers: number): string | null {
  if (!TYPES_PAR_PORTEE[d.portee].includes(d.type)) return "Type de document non prévu ici.";
  if (d.portee === "client" && d.client_id == null) return "Choisissez le client.";
  if (d.type === "attestation_louageur" && d.chauffeur_id == null) return "Choisissez le chauffeur.";
  if (d.type === "autre" && !String(d.libelle ?? "").trim()) return "Donnez un nom au document.";
  if (nbFichiers < 1) return "Ajoutez au moins un fichier.";
  if (nbFichiers > MAX_FICHIERS) return `${MAX_FICHIERS} fichiers au maximum.`;
  return null;
}

/** Titre d'une ligne : libellé s'il existe, sinon le type ; attestation : « … : <chauffeur> ». */
export function titreDocPartage(d: Pick<DocumentPartage, "type" | "libelle" | "chauffeur_id">, nomChauffeur?: (id: IdLike) => string | null): string {
  const base = String(d.libelle ?? "").trim() || TYPES_PARTAGES[d.type] || "Document";
  if (d.type === "attestation_louageur" && d.chauffeur_id != null) {
    const nom = nomChauffeur?.(d.chauffeur_id);
    if (nom) return `${base} : ${nom}`;
  }
  return base;
}

/** Chemin storage d'un fichier : d/<document>/<uuid>.jpg|pdf (contrôlé par la base). */
export function cheminFichier(docId: string, fichierId: string, ext: "jpg" | "pdf"): string {
  return `d/${docId}/${fichierId}.${ext}`;
}

/** Fichiers de l'album dans l'ordre de feuilletage (ordre, puis date d'ajout). */
export function fichiersTries(fichiers: readonly DocumentPartageFichier[] | null | undefined): DocumentPartageFichier[] {
  return [...(fichiers ?? [])].sort((a, b) => a.ordre - b.ordre || String(a.created_at ?? "").localeCompare(String(b.created_at ?? "")) || a.id.localeCompare(b.id));
}

/** Déplace le fichier d'index `i` de `delta` (-1 monter, +1 descendre) ; ordre renuméroté 0..n-1. */
export function deplacer<T extends { ordre: number }>(liste: readonly T[], i: number, delta: -1 | 1): T[] {
  const j = i + delta;
  const out = [...liste];
  if (i < 0 || i >= out.length || j < 0 || j >= out.length) return out.map((f, k) => ({ ...f, ordre: k }));
  [out[i], out[j]] = [out[j]!, out[i]!];
  return out.map((f, k) => ({ ...f, ordre: k }));
}

/** Client auquel le document est rattaché (client conservé après une fusion). */
export function clientDuDoc(d: Pick<DocumentPartage, "client_id" | "client_effectif_id">): IdLike | null {
  return d.client_effectif_id ?? d.client_id ?? null;
}

const ORDRE_TYPES: readonly DocPartageType[] = [...TYPES_PAR_PORTEE.entreprise, ...TYPES_PAR_PORTEE.client];

/** Tri : par type (ordre de la liste des types), puis par titre. */
export function trierDocsPartages<T extends DocumentPartage>(docs: readonly T[], nomChauffeur?: (id: IdLike) => string | null): T[] {
  return [...docs].sort(
    (a, b) => ORDRE_TYPES.indexOf(a.type) - ORDRE_TYPES.indexOf(b.type)
      || titreDocPartage(a, nomChauffeur).localeCompare(titreDocPartage(b, nomChauffeur), "fr"),
  );
}

/** Documents de l'entreprise. */
export function docsEntreprise<T extends DocumentPartage>(docs: readonly T[]): T[] {
  return docs.filter((d) => d.portee === "entreprise");
}

/** Documents d'UN client (fiche client). */
export function docsDuClient<T extends DocumentPartage>(docs: readonly T[], clientId: IdLike): T[] {
  return docs.filter((d) => d.portee === "client" && String(clientDuDoc(d)) === String(clientId));
}

/** Dossiers clients : [{ clientId, nom, docs }] triés par nom, clients sans document omis. */
export function dossiersClients<T extends DocumentPartage>(docs: readonly T[], nomClient: (id: IdLike) => string | null): Array<{ clientId: IdLike; nom: string; docs: T[] }> {
  const par = new Map<string, { clientId: IdLike; nom: string; docs: T[] }>();
  for (const d of docs) {
    if (d.portee !== "client") continue;
    const id = clientDuDoc(d);
    if (id == null) continue;
    const k = String(id);
    if (!par.has(k)) par.set(k, { clientId: id, nom: nomClient(id) ?? "Client", docs: [] });
    par.get(k)!.docs.push(d);
  }
  return [...par.values()].sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
}

/** Nombre de fichiers, pour la ligne : « 1 fichier », « 4 fichiers ». */
export function nbFichiersTexte(doc: Pick<DocumentPartageAlbum, "fichiers">): string {
  const n = doc.fichiers?.length ?? 0;
  return `${n} fichier${n > 1 ? "s" : ""}`;
}

/**
 * Ce que l'écran affiche : Entreprise, et les dossiers clients. Chauffeur (`clientCourant`
 * défini) : le seul dossier du client du bon en cours, et aucune partie Clients sans client.
 * Même liste pour l'écran et pour la sélection d'un partage (on ne partage que ce qu'on voit).
 */
export function partagesAffiches<T extends DocumentPartage>(
  tous: readonly T[], nomClient: (id: IdLike) => string | null, clientCourant?: IdLike | null,
  /** Vue chauffeur (Manu 10/12/2026 : « les gens qui on bureau ne voient que leur doc ») : fiche
   *  chauffeur du compte ; une attestation nominative n'est gardée que si c'est la sienne (null :
   *  aucune). Absent (vue bureau) : tout. La base renvoie tout à un compte qui a le rôle bureau. */
  chauffeurMoi?: IdLike | null,
) {
  const docs = chauffeurMoi === undefined ? tous : tous.filter((d) => d.chauffeur_id == null || (chauffeurMoi != null && String(d.chauffeur_id) === String(chauffeurMoi)));
  const entreprise = docsEntreprise(docs);
  if (clientCourant === undefined) return { entreprise, dossiers: dossiersClients(docs, nomClient), avecClients: true };
  if (clientCourant === null) return { entreprise, dossiers: [], avecClients: false };
  const siens = docsDuClient(docs, clientCourant);
  const dossiers = siens.length ? [{ clientId: clientCourant, nom: nomClient(clientCourant) ?? "Client", docs: siens }] : [];
  return { entreprise, dossiers, avecClients: true };
}
