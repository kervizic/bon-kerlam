/**
 * Page publique du partage : le jeton (fragment #… de l'adresse, jamais envoyé au
 * serveur par le navigateur) voyage dans le CORPS des requêtes POST au worker.
 * Mode démo (build de démo + ?demo=1) : données simulées, aucun réseau.
 */
export interface DocPartage {
  id: string;
  type: string;
  type_libelle: string;
  /** Nom libre d'un document « Autre » (si le serveur le transmet). */
  libelle?: string | null;
  expiration: string | null;
  /** Document chauffeur : « recto », « verso » ; document d'entreprise / client (Manu
   *  10/12/2026) : un fichier par page de l'album, « f1 », « f2 »… */
  faces: { face: string; pdf: boolean }[];
  /** Titre fourni par le serveur (documents d'entreprise / clients). */
  titre?: string | null;
}
export interface ContenuPartage {
  titulaire: string;
  expire_le: string;
  expire_hhmm: string;
  documents: DocPartage[];
}
export class ErreurPartage extends Error {
  statut: number;
  constructor(statut: number, message: string) {
    super(message);
    this.statut = statut;
  }
}

const demo = import.meta.env.VITE_DEMO === "1" && new URLSearchParams(location.search).has("demo");

async function post(chemin: string, corps: object): Promise<Response> {
  const res = await fetch(`/worker/partage/public/${chemin}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(corps),
    cache: "no-store",
    referrerPolicy: "no-referrer",
  });
  if (!res.ok) {
    let detail = "";
    try { detail = ((await res.json()) as { detail?: string }).detail ?? ""; } catch { /* corps non JSON */ }
    throw new ErreurPartage(res.status, detail);
  }
  return res;
}

function demoCarte(titre: string, teinte: number): Blob {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="856" height="540"><rect width="856" height="540" rx="32" fill="hsl(${teinte} 60% 92%)"/><text x="48" y="96" font-family="Arial" font-size="44" font-weight="700" fill="#333">${titre}</text><text x="48" y="170" font-family="Arial" font-size="30" fill="#555">SPÉCIMEN - Marc DUBREUIL</text></svg>`;
  return new Blob([svg], { type: "image/svg+xml" });
}
const inJours = (n: number) => new Date(Date.now() + n * 86400_000).toISOString().slice(0, 10);

export async function chargerContenu(jeton: string): Promise<ContenuPartage> {
  if (demo) {
    if (jeton === "expire") throw new ErreurPartage(410, "Lien expiré.");
    const fin = new Date(Date.now() + 3600_000);
    return {
      titulaire: "M. DUBREUIL Marc",
      expire_le: fin.toISOString(),
      expire_hhmm: fin.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }),
      documents: [
        { id: "d1", type: "permis", type_libelle: "Permis de conduire", expiration: inJours(1100), faces: [{ face: "recto", pdf: false }, { face: "verso", pdf: false }] },
        { id: "d2", type: "carte_conducteur", type_libelle: "Carte conducteur", expiration: inJours(44), faces: [{ face: "recto", pdf: false }] },
        { id: "d3", type: "caces", type_libelle: "CACES", expiration: inJours(-12), faces: [{ face: "recto", pdf: false }] },
        { id: "e1", type: "licence_transport", type_libelle: "Licences de transport", titre: "Licences de transport", expiration: inJours(700), faces: [{ face: "f1", pdf: false }, { face: "f2", pdf: false }, { face: "f3", pdf: false }] },
      ],
    };
  }
  return (await post("contenu", { jeton })).json() as Promise<ContenuPartage>;
}

export async function chargerFichier(jeton: string, docId: string, face: string): Promise<Blob> {
  if (demo) return demoCarte(`${docId === "d1" ? "PERMIS" : docId === "d2" ? "CARTE CONDUCTEUR" : docId === "e1" ? "LICENCE" : "CACES"} - ${face.toUpperCase()}`, docId === "d1" ? 330 : docId === "e1" ? 40 : 200);
  return (await post("fichier", { jeton, doc_id: docId, face })).blob();
}
