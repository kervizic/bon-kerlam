/**
 * BON SUR LE TÉLÉPHONE, partie pure (Manu 13/12/2026 : le chauffeur travaille une journée sans
 * réseau sur son bon complet, tout remonte au retour du réseau sans doublon ni perte).
 *
 * - Vue : copie à plat des lettres, tours et lignes connus (dernière réponse du serveur), à laquelle
 *   on applique les saisies du journal pas encore envoyées (rebasage). Les saisies du chauffeur
 *   s'appliquent APRÈS les changements du bureau : « le chauffeur a raison » (décision 1).
 * - Identifiants : une lettre, un tour ou une ligne créé sur le téléphone reçoit un identifiant
 *   NÉGATIF (jamais confondu avec ceux du serveur, positifs) et un identifiant unique (uid) envoyé
 *   au serveur : un envoi rejoué deux fois ne crée jamais de doublon (migration 0057).
 * Aucune dépendance au navigateur : testé seul (bon-journal.test.ts).
 */
import type { LettreVoiture, Tour, TourLigne } from "@/lib/api/types";

/** Champs modifiables envoyés tels quels au serveur. */
export type Champs = Record<string, unknown>;

export type OpBon =
  /** Champs de la lettre (fiche). */
  | { k: "lv"; lv: number; patch: Champs }
  /** Création d'un tour (identifiant local négatif + uid). */
  | { k: "tour+"; id: number; uid: string; lv: number; champs: Champs }
  | { k: "tour"; id: number; patch: Champs }
  | { k: "tour-"; id: number }
  /** Création d'une ligne ; `tour` peut être un tour local. */
  | { k: "ligne+"; id: number; uid: string; tour: number; champs: Champs }
  /** Modification d'une ligne ; `complet` : la ligne entière, pour la recréer si le bureau l'a supprimée. */
  | { k: "ligne"; id: number; patch: Champs; complet: Champs }
  | { k: "ligne-"; id: number }
  /** « Valider » (bon.lv_terminer, idempotent depuis 0057). */
  | { k: "valider"; lv: number }
  /** Bon suivant ouvert hors réseau : lettre provisoire `lv` (négatif), obtenue par bon.ouvrir_bon. */
  | { k: "ouvrir"; lv: number; chauffeur: number };

export type EtatEntree = "attente" | "mise-de-cote";

export interface Entree {
  /** Rang dans le journal (ordre d'envoi), attribué par le stockage. */
  seq?: number;
  /** Empreinte du compte qui a saisi : jamais envoyée sous un autre compte. */
  compte: string;
  op: OpBon;
  creeLe: number;
  etat: EtatEntree;
  /** Raison du refus du serveur (saisie mise de côté). */
  erreur?: string;
}

export interface Vue {
  lvs: Record<string, LettreVoiture>;
  tours: Record<string, Tour>;
  lignes: Record<string, TourLigne>;
}

export const vueVide = (): Vue => ({ lvs: {}, tours: {}, lignes: {} });

let compteur = 0;
/** Identifiant local négatif, unique sur ce téléphone. */
export function idLocal(maintenant: number = Date.now()): number {
  compteur = (compteur + 1) % 1000;
  return -(maintenant * 1000 + compteur);
}
export const estLocal = (id: unknown): boolean => typeof id === "number" && id < 0;

const copie = (v: Vue): Vue => ({ lvs: { ...v.lvs }, tours: { ...v.tours }, lignes: { ...v.lignes } });

/** Applique UNE saisie à la vue (sans la modifier : rend une nouvelle vue). */
export function appliquer(vue: Vue, op: OpBon): Vue {
  const v = copie(vue);
  switch (op.k) {
    case "lv": {
      const lv = v.lvs[op.lv];
      if (lv) v.lvs[op.lv] = { ...lv, ...op.patch } as LettreVoiture;
      break;
    }
    case "tour+": {
      const freres = Object.values(v.tours).filter((t) => String(t.lv_id) === String(op.lv) && !t.deleted_at);
      const ordre = freres.reduce((m, t) => Math.max(m, Number(t.ordre) || 0), 0) + 1;
      v.tours[op.id] = {
        id: op.id,
        lv_id: op.lv,
        ordre,
        heure_depart: null,
        gps_lat: null,
        gps_lon: null,
        site_chargement_id: null,
        site_dechargement_id: null,
        expediteur: null,
        destinataire: null,
        avec_retour: false,
        deleted_at: null,
        ...op.champs,
      } as unknown as Tour;
      break;
    }
    case "tour": {
      const t = v.tours[op.id];
      if (t) v.tours[op.id] = { ...t, ...op.patch } as Tour;
      break;
    }
    case "tour-": {
      const t = v.tours[op.id];
      if (t) v.tours[op.id] = { ...t, deleted_at: t.deleted_at ?? new Date(0).toISOString() };
      break;
    }
    case "ligne+":
      v.lignes[op.id] = { id: op.id, tour_id: op.tour, article_id: null, quantite: null, unite: null, sens: "aller", ...op.champs } as unknown as TourLigne;
      break;
    case "ligne": {
      const l = v.lignes[op.id];
      v.lignes[op.id] = { ...(l ?? (op.complet as unknown as TourLigne)), ...op.patch } as TourLigne;
      break;
    }
    case "ligne-":
      delete v.lignes[op.id];
      break;
    case "valider": {
      const lv = v.lvs[op.lv];
      if (lv) v.lvs[op.lv] = { ...lv, statut: "a_signer" } as LettreVoiture;
      break;
    }
    case "ouvrir":
      // La lettre provisoire est posée dans la vue au moment de la saisie (cf. lettreProvisoire).
      break;
  }
  return v;
}

/** Vue affichée = copie du serveur + saisies encore en attente, dans l'ordre. */
export function rebaser(base: Vue, entrees: readonly Entree[]): Vue {
  return entrees.filter((e) => e.etat === "attente").reduce((v, e) => appliquer(v, e.op), base);
}

/** Lettre provisoire (bon suivant ouvert hors réseau) : numéro attribué à la connexion. */
export function lettreProvisoire(id: number, chauffeurId: number, ownerEmail: string | null, date: string): LettreVoiture {
  return {
    id,
    numero: null,
    statut: "en_cours",
    preparee: false,
    chauffeur_id: chauffeurId,
    owner_email: ownerEmail,
    date_etablissement: date,
    deleted_at: null,
  } as unknown as LettreVoiture;
}

/** Réponse du serveur pour une lettre : remplace la copie. */
export function avecLettre(base: Vue, lv: LettreVoiture): Vue {
  const v = copie(base);
  v.lvs[lv.id] = lv;
  return v;
}

/** Réponse du serveur pour les tours d'une lettre : remplace ceux de cette lettre (copie du serveur seulement). */
export function avecTours(base: Vue, lvId: number, tours: readonly Tour[]): Vue {
  const v = copie(base);
  for (const [k, t] of Object.entries(v.tours)) if (String(t.lv_id) === String(lvId) && !estLocal(t.id)) delete v.tours[k];
  for (const t of tours) v.tours[t.id] = t;
  return v;
}

/** Réponse du serveur pour les lignes d'un tour : remplace celles de ce tour. */
export function avecLignes(base: Vue, tourId: number, lignes: readonly TourLigne[]): Vue {
  const v = copie(base);
  for (const [k, l] of Object.entries(v.lignes)) if (String(l.tour_id) === String(tourId) && !estLocal(l.id)) delete v.lignes[k];
  for (const l of lignes) v.lignes[l.id] = l;
  return v;
}

/** Remplace partout un identifiant local par celui du serveur (après envoi). */
export function relier(vue: Vue, local: number, serveur: number): Vue {
  const v = copie(vue);
  const deplacer = <T extends { id: number }>(m: Record<string, T>) => {
    if (m[local]) {
      m[serveur] = { ...m[local], id: serveur } as T;
      delete m[local];
    }
  };
  deplacer(v.lvs as unknown as Record<string, { id: number }>);
  deplacer(v.tours as unknown as Record<string, { id: number }>);
  deplacer(v.lignes as unknown as Record<string, { id: number }>);
  for (const [k, t] of Object.entries(v.tours)) if (Number(t.lv_id) === local) v.tours[k] = { ...t, lv_id: serveur };
  for (const [k, l] of Object.entries(v.lignes)) if (Number(l.tour_id) === local) v.lignes[k] = { ...l, tour_id: serveur };
  return v;
}

/** Identifiants dont dépend une saisie (pour l'envoi dans l'ordre). */
export function dependances(op: OpBon): number[] {
  switch (op.k) {
    case "lv":
    case "valider":
      return [op.lv];
    case "tour+":
      return [op.lv];
    case "tour":
    case "tour-":
    case "ligne":
    case "ligne-":
      return [op.id];
    case "ligne+":
      return [op.tour];
    case "ouvrir":
      return [];
  }
}

/** Remplace dans une saisie les identifiants locaux déjà reliés au serveur. */
export function resoudreOp(op: OpBon, liens: Readonly<Record<string, number>>): OpBon {
  const r = (id: number) => (estLocal(id) && liens[id] != null ? liens[id]! : id);
  switch (op.k) {
    case "lv":
    case "valider":
      return { ...op, lv: r(op.lv) };
    case "tour+":
      return { ...op, lv: r(op.lv) };
    case "tour":
    case "tour-":
    case "ligne-":
      return { ...op, id: r(op.id) };
    case "ligne":
      return { ...op, id: r(op.id) };
    case "ligne+":
      return { ...op, tour: r(op.tour) };
    case "ouvrir":
      return op;
  }
}

/** La lettre concernée par une saisie (pour l'affichage des saisies mises de côté et le blocage de la signature). */
export function lettreDe(op: OpBon, vue: Vue): number | null {
  if (op.k === "lv" || op.k === "valider" || op.k === "ouvrir" || op.k === "tour+") return op.lv;
  if (op.k === "tour" || op.k === "tour-") return (vue.tours[op.id]?.lv_id as number | undefined) ?? null;
  const tourId = op.k === "ligne+" ? op.tour : (vue.lignes[op.id]?.tour_id as number | undefined);
  return tourId != null ? ((vue.tours[tourId]?.lv_id as number | undefined) ?? null) : null;
}

/** Libellé simple d'une saisie (vu par le chauffeur et le bureau quand elle est mise de côté). */
export function libelleOp(op: OpBon): string {
  switch (op.k) {
    case "lv":
      return "Modification de la fiche du bon";
    case "tour+":
      return "Ajout d'un tour";
    case "tour":
      return "Modification d'un tour";
    case "tour-":
      return "Suppression d'un tour";
    case "ligne+":
      return "Ajout d'une ligne d'article";
    case "ligne":
      return "Modification d'une ligne d'article";
    case "ligne-":
      return "Suppression d'une ligne d'article";
    case "valider":
      return "Validation du bon";
    case "ouvrir":
      return "Ouverture du bon suivant";
  }
}
