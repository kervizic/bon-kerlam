/**
 * BON SUR LE TÉLÉPHONE, moteur (Manu 13/12/2026). Lettres, tours et lignes passent par ici :
 * - lecture : réponse du serveur si elle arrive à temps (gardée sur le téléphone), sinon la copie
 *   du téléphone ; toujours avec les saisies pas encore parties par-dessus ;
 * - écriture : mise au journal (persistant, par compte), appliquée tout de suite à l'écran, puis
 *   envoyée dans l'ordre dès que le réseau répond ;
 * - envoi : les créations portent un uid (aucun doublon au rejeu) ; une saisie REFUSÉE par le
 *   serveur est mise de côté (visible du chauffeur, signalée au bureau) et ne bloque jamais la suite ;
 * - compte : une saisie n'est envoyée que sous le compte qui l'a faite (renvoyée quand il revient) ;
 * - « Valider » hors réseau : mis au journal ; le bon suivant s'ouvre en provisoire (numéro attribué
 *   à la connexion) ; au retour du réseau, la validation part d'abord, puis bon.ouvrir_bon donne le
 *   bon suivant, auquel la saisie provisoire est rattachée (règle 0056 : aucun bon en plus).
 */
import type { LettreVoiture, Tour, TourLigne } from "@/lib/api/types";
import {
  appliquer,
  avecLettre,
  avecLignes,
  avecTours,
  dependances,
  estLocal,
  idLocal,
  lettreDe,
  lettreProvisoire,
  rebaser,
  resoudreOp,
  vueVide,
  type Champs,
  type Entree,
  type OpBon,
  type Vue,
} from "./bon-journal";

export interface EtatCompte {
  /** Dernières réponses du serveur (copie du bon). */
  base: Vue;
  /** Identifiant local (négatif) -> identifiant du serveur. */
  liens: Record<string, number>;
}

export interface StockageBon {
  entrees(compte: string): Promise<Entree[]>;
  ajouter(e: Entree): Promise<number>;
  maj(e: Entree): Promise<void>;
  retirer(seq: number): Promise<void>;
  lireEtat(compte: string): Promise<EtatCompte | undefined>;
  ecrireEtat(compte: string, etat: EtatCompte): Promise<void>;
}

export type BonOuvertLocal = LettreVoiture & { source: string };

export interface Distant {
  getLv(id: number): Promise<LettreVoiture | null>;
  getTours(lvId: number): Promise<Tour[]>;
  getLignes(tourId: number): Promise<TourLigne[]>;
  updateLv(id: number, patch: Champs): Promise<LettreVoiture | null>;
  creerTour(uid: string, champs: Champs): Promise<Tour>;
  updateTour(id: number, patch: Champs): Promise<Tour | null>;
  deleteTour(id: number): Promise<void>;
  creerLigne(uid: string, champs: Champs): Promise<TourLigne>;
  updateLigne(id: number, patch: Champs): Promise<TourLigne | null>;
  deleteLigne(id: number): Promise<void>;
  valider(lvId: number): Promise<unknown>;
  ouvrirBon(chauffeurId: number): Promise<BonOuvertLocal>;
  signalerRefus(lvId: number | null, op: OpBon, erreur: string): Promise<unknown>;
}

/** Erreur « le serveur a refusé » (pas une panne réseau) : la saisie est mise de côté. */
export class RefusServeur extends Error {}

/** Pas de session ouverte : rien n'est lu ni envoyé (sinon la clé anonyme partirait à la place du
 *  compte et le serveur refuserait la saisie à tort). La saisie attend, comme sans réseau. */
export class SessionAbsente extends Error {}

const CHAMPS_LIGNE = ["article_id", "quantite", "unite", "sens"] as const;

export interface Options {
  stockage: StockageBon;
  distant: Distant;
  enLigne?: () => boolean;
  estReseau: (e: unknown) => boolean;
  /** Attente maximale d'une lecture du serveur avant de répondre avec la copie du téléphone. */
  delaiLecture?: () => number;
  uuid?: () => string;
  aujourdhui?: () => string;
  /** Délais des nouveaux essais après une panne réseau ([] : aucun). */
  reessais?: number[];
  /** Une session de ce compte est-elle ouverte ? (défaut : oui). */
  session?: () => Promise<boolean>;
}

export type Evenement = { liens?: Record<string, number>; envoye?: boolean };

export function creerBonLocal(o: Options) {
  const enLigne = o.enLigne ?? (() => (typeof navigator === "undefined" ? true : navigator.onLine !== false));
  const delaiLecture = o.delaiLecture ?? (() => 6000);
  const exigerSession = async () => {
    if (o.session && !(await o.session())) throw new SessionAbsente("Session indisponible.");
  };
  const uuid = o.uuid ?? (() => crypto.randomUUID());
  let compte: string | null = null;
  let email: string | null = null;
  let entrees: Entree[] = [];
  let etat: EtatCompte = { base: vueVide(), liens: {} };
  const abonnes = new Set<(e: Evenement) => void>();
  let file: Promise<unknown> = Promise.resolve();
  let envoiEnCours: Promise<void> | null = null;

  /** Une seule opération à la fois sur l'état (ordre des saisies garanti). */
  const enFile = <T>(f: () => Promise<T>): Promise<T> => {
    const p = file.then(f, f);
    file = p.catch(() => undefined);
    return p;
  };
  /** Écritures au journal : file À PART, jamais derrière un envoi (un serveur muet peut le tenir
   *  longtemps) ; une saisie est sur le téléphone tout de suite, même si l'appli est fermée aussitôt. */
  let fileJournal: Promise<unknown> = Promise.resolve();
  const enJournal = <T>(f: () => Promise<T>): Promise<T> => {
    const p = fileJournal.then(f, f);
    fileJournal = p.catch(() => undefined);
    return p;
  };
  const emettre = (e: Evenement = {}) => abonnes.forEach((f) => f(e));
  const sauver = () => (compte ? o.stockage.ecrireEtat(compte, etat).catch(() => undefined) : Promise.resolve());
  const enAttente = () => entrees.filter((e) => e.etat === "attente");
  const resoudre = (id: number): number => (estLocal(id) && etat.liens[id] != null ? etat.liens[id]! : id);
  const vue = (): Vue => rebaser(etat.base, enAttente().map((e) => ({ ...e, op: resoudreOp(e.op, etat.liens) })));

  /**
   * Serveur muet constaté (panne ou délai dépassé) : les lectures répondent tout de suite avec la
   * copie du téléphone pendant 30 s ; les envois (retour du réseau, toutes les 30 s) retentent.
   */
  let muetJusqua = 0;
  const muet = () => Date.now() < muetJusqua;
  const constaterPanne = () => (muetJusqua = Date.now() + 30_000);
  /** Réponse du serveur dans le délai, sinon null (la copie du téléphone répond). Des saisies
   *  attendent : la copie du téléphone fait foi jusqu'à leur envoi (pas d'attente du serveur). */
  const auPlusVite = async <T>(p: () => Promise<T>): Promise<T | null> => {
    if (!enLigne() || muet() || enAttente().length) return null;
    try {
      const lecture = async () => {
        await exigerSession();
        return p();
      };
      const r = await Promise.race([lecture(), new Promise<"delai">((ok) => setTimeout(() => ok("delai"), delaiLecture()))]);
      if (r === "delai") {
        constaterPanne();
        return null;
      }
      return r;
    } catch (e) {
      if (e instanceof SessionAbsente) return null;
      if (o.estReseau(e)) {
        constaterPanne();
        return null;
      }
      throw e;
    }
  };

  const ecrire = (op: OpBon) =>
    enJournal(async () => {
      if (!compte) throw new Error("Aucun compte : saisie impossible.");
      const e: Entree = { compte, op, creeLe: Date.now(), etat: "attente" };
      e.seq = await o.stockage.ajouter(e);
      entrees.push(e);
      emettre();
      return e;
    }).then((e) => {
      void envoyer();
      return e;
    });

  const proprio = (op: OpBon, v: Vue): boolean => {
    const lvId = lettreDe(op, v);
    const lv = lvId != null ? v.lvs[resoudre(lvId)] : undefined;
    return !!lv && !!email && String(lv.owner_email ?? "").toLowerCase() === email;
  };

  const relierId = (local: number, serveur: number) => {
    etat = { ...etat, liens: { ...etat.liens, [local]: serveur } };
  };

  /** « Le chauffeur a raison » : le tour d'une ligne qu'il modifie reste, même supprimé par le bureau
   *  entre-temps (une fois par tour et par passage d'envoi). */
  const toursGardes = new Set<number>();
  const garderTour = async (tourId: number) => {
    if (!Number.isFinite(tourId) || estLocal(tourId) || toursGardes.has(tourId)) return;
    toursGardes.add(tourId);
    const t = await o.distant.updateTour(tourId, { deleted_at: null });
    if (t) etat = { ...etat, base: { ...etat.base, tours: { ...etat.base.tours, [t.id]: t } } };
  };

  /** Envoie UNE saisie (identifiants déjà résolus). Lève RefusServeur si le serveur refuse. */
  const envoyerOp = async (brut: OpBon, v: Vue): Promise<void> => {
    const op = resoudreOp(brut, etat.liens);
    const nonRelie = dependances(op).find(estLocal);
    if (nonRelie != null) throw new RefusServeur("Dépend d'une saisie qui n'a pas pu être enregistrée.");
    const chauffeurGagne = proprio(op, v);
    switch (op.k) {
      case "lv": {
        const r = await o.distant.updateLv(op.lv, op.patch);
        if (!r) throw new RefusServeur("Le bon n'est plus modifiable.");
        etat = { ...etat, base: avecLettre(etat.base, r) };
        return;
      }
      case "tour+": {
        const t = await o.distant.creerTour(op.uid, { ...op.champs, lv_id: op.lv });
        relierId(op.id, t.id);
        toursGardes.add(t.id); // créé à l'instant : rien à garder
        etat = { ...etat, base: { ...etat.base, tours: { ...etat.base.tours, [t.id]: t } } };
        return;
      }
      case "tour": {
        // « Le chauffeur a raison » : un tour qu'il modifie reste (même supprimé entre-temps par le bureau).
        const r = await o.distant.updateTour(op.id, chauffeurGagne ? { ...op.patch, deleted_at: null } : op.patch);
        if (!r) throw new RefusServeur("Le tour n'est plus modifiable.");
        etat = { ...etat, base: { ...etat.base, tours: { ...etat.base.tours, [r.id]: r } } };
        return;
      }
      case "tour-":
        await o.distant.deleteTour(op.id);
        return;
      case "ligne+": {
        if (chauffeurGagne) await garderTour(op.tour);
        const l = await o.distant.creerLigne(op.uid, { ...op.champs, tour_id: op.tour });
        relierId(op.id, l.id);
        etat = { ...etat, base: { ...etat.base, lignes: { ...etat.base.lignes, [l.id]: l } } };
        return;
      }
      case "ligne": {
        if (chauffeurGagne) await garderTour(resoudre(Number(op.complet.tour_id ?? v.lignes[op.id]?.tour_id)));
        const r = await o.distant.updateLigne(op.id, op.patch);
        if (r) {
          etat = { ...etat, base: { ...etat.base, lignes: { ...etat.base.lignes, [r.id]: r } } };
          return;
        }
        if (!chauffeurGagne) throw new RefusServeur("La ligne n'existe plus.");
        // Ligne supprimée par le bureau entre-temps : le chauffeur a raison, elle est recréée.
        const tourId = resoudre(Number(op.complet.tour_id));
        if (estLocal(tourId)) throw new RefusServeur("Dépend d'une saisie qui n'a pas pu être enregistrée.");
        const champs: Champs = { tour_id: tourId };
        for (const k of CHAMPS_LIGNE) if (k in op.complet) champs[k] = op.complet[k];
        const l = await o.distant.creerLigne(uuid(), { ...champs, ...op.patch });
        relierId(op.id, l.id);
        etat = { ...etat, base: { ...etat.base, lignes: { ...etat.base.lignes, [l.id]: l } } };
        return;
      }
      case "ligne-":
        await o.distant.deleteLigne(op.id);
        return;
      case "valider":
        await o.distant.valider(op.lv);
        return;
      case "ouvrir": {
        const r = await o.distant.ouvrirBon(op.chauffeur);
        const { source: _s, ...lettre } = r;
        relierId(op.lv, lettre.id);
        const lvs: Record<string, LettreVoiture> = { ...etat.base.lvs, [lettre.id]: lettre as LettreVoiture };
        delete lvs[op.lv];
        etat = { ...etat, base: { ...etat.base, lvs } };
        return;
      }
    }
  };

  const messageDe = (e: unknown): string => {
    const m = e && typeof e === "object" && "message" in e ? String((e as { message: unknown }).message) : String(e);
    return m.slice(0, 300) || "Refusé par le serveur.";
  };

  /** Un passage d'envoi : les saisies en attente, dans l'ordre ; arrêt à la première panne réseau.
   *  Rend true si une panne réseau l'a arrêté. */
  const passe = () =>
    enFile(async (): Promise<boolean> => {
      toursGardes.clear();
      if (!compte || !enLigne()) return false;
      let panne = false;
      if (enAttente().length) {
        try {
          await exigerSession();
        } catch {
          return true; // nouvel essai rapproché, la session revient
        }
      }
      const liensAvant = JSON.stringify(etat.liens);
      let envoye = false;
      for (const e of [...entrees]) {
        if (e.etat !== "attente") continue;
        const v = vue();
        try {
          await envoyerOp(e.op, v);
          if (e.seq != null) await o.stockage.retirer(e.seq);
          entrees = entrees.filter((x) => x !== e);
          envoye = true;
          muetJusqua = 0; // le serveur répond
        } catch (err) {
          if (!(err instanceof RefusServeur) && o.estReseau(err)) {
            constaterPanne();
            panne = true;
            break;
          }
          // Session perdue en cours d'envoi : le refus vient de là, pas de la saisie ; elle attend.
          if (o.session && !(await o.session().catch(() => false))) {
            panne = true;
            break;
          }
          // Refus : mise de côté, jamais bloquant ; le bureau en est informé.
          e.etat = "mise-de-cote";
          e.erreur = messageDe(err);
          await o.stockage.maj(e).catch(() => undefined);
          const lv = lettreDe(resoudreOp(e.op, etat.liens), v);
          void o.distant.signalerRefus(lv != null && !estLocal(lv) ? lv : null, e.op, e.erreur).catch(() => undefined);
        }
        await sauver();
      }
      await sauver();
      const liensChanges = JSON.stringify(etat.liens) !== liensAvant;
      if (envoye || liensChanges) emettre({ envoye, liens: liensChanges ? etat.liens : undefined });
      return panne;
    });

  /** Après une panne, nouvel essai rapproché (2 s, 5 s, 10 s, 20 s, puis toutes les 30 s), en plus
   *  du retour du réseau : un échec isolé au retour du réseau ne retarde pas l'envoi de 30 s. */
  const reessais = o.reessais ?? [2000, 5000, 10_000, 20_000, 30_000];
  let rangReessai = 0;
  let minuterie: ReturnType<typeof setTimeout> | null = null;
  const planifierReessai = (panne: boolean) => {
    if (minuterie) clearTimeout(minuterie);
    minuterie = null;
    if (!panne || !enAttente().length || !reessais.length) {
      rangReessai = 0;
      return;
    }
    const d = reessais[Math.min(rangReessai, reessais.length - 1)]!;
    rangReessai++;
    minuterie = setTimeout(() => {
      minuterie = null;
      void envoyer();
    }, d);
  };

  let redemande = false;
  /** Envoie les saisies en attente ; une demande arrivée pendant un envoi relance un passage complet. */
  const envoyer = (): Promise<void> => {
    redemande = true;
    if (envoiEnCours) return envoiEnCours;
    const p = (async () => {
      let panne = false;
      try {
        while (redemande) {
          redemande = false;
          panne = await passe();
        }
      } finally {
        // Libéré DANS le même tour que le dernier test de `redemande` : une demande arrivée
        // ensuite lance un nouvel envoi au lieu d'être perdue.
        envoiEnCours = null;
      }
      planifierReessai(panne);
    })();
    envoiEnCours = p;
    return p;
  };

  const lire = async <T>(f: () => Promise<T>, garder: (r: T) => void): Promise<void> => {
    const r = await auPlusVite(f);
    if (r != null) {
      await enFile(async () => {
        garder(r);
        await sauver();
      });
    }
  };

  return {
    /** Compte connecté (e-mail) ; null : personne, rien n'est envoyé. */
    async setCompte(nouvelEmail: string | null, empreinte: string | null) {
      await enFile(() =>
        enJournal(async () => {
          email = nouvelEmail ? nouvelEmail.trim().toLowerCase() : null;
          if (empreinte === compte) return;
          compte = empreinte;
          entrees = compte ? await o.stockage.entrees(compte).catch(() => []) : [];
          etat = (compte ? await o.stockage.lireEtat(compte).catch(() => undefined) : undefined) ?? { base: vueVide(), liens: {} };
          emettre();
        }),
      );
      void envoyer();
    },
    resoudre,
    vue,
    envoyer,
    abonner(f: (e: Evenement) => void) {
      abonnes.add(f);
      return () => abonnes.delete(f);
    },
    /** Saisies pas encore parties (toutes lettres, ou celles d'une lettre). */
    enAttente(lvId?: number): number {
      const v = vue();
      return enAttente().filter((e) => lvId == null || resoudre(lettreDe(e.op, v) ?? 0) === resoudre(lvId)).length;
    },
    misesDeCote(lvId?: number): Entree[] {
      const v = vue();
      return entrees.filter((e) => e.etat === "mise-de-cote" && (lvId == null || resoudre(lettreDe(e.op, v) ?? 0) === resoudre(lvId)));
    },
    /** Le chauffeur a lu le message d'une saisie mise de côté : elle disparaît de son écran. */
    async oublier(seq: number) {
      await enFile(async () => {
        entrees = entrees.filter((e) => e.seq !== seq);
        await o.stockage.retirer(seq).catch(() => undefined);
      });
      emettre();
    },

    async getLv(id: number): Promise<LettreVoiture | null> {
      const rid = resoudre(id);
      if (!estLocal(rid)) await lire(() => o.distant.getLv(rid), (r) => r && (etat = { ...etat, base: avecLettre(etat.base, r) }));
      return vue().lvs[rid] ?? null;
    },
    async getTours(lvId: number): Promise<Tour[]> {
      const rid = resoudre(lvId);
      if (!estLocal(rid)) await lire(() => o.distant.getTours(rid), (r) => (etat = { ...etat, base: avecTours(etat.base, rid, r) }));
      return Object.values(vue().tours)
        .filter((t) => resoudre(Number(t.lv_id)) === rid && !t.deleted_at)
        .sort((a, b) => (Number(a.ordre) || 0) - (Number(b.ordre) || 0));
    },
    async getLignes(tourId: number): Promise<TourLigne[]> {
      const rid = resoudre(tourId);
      if (!estLocal(rid)) await lire(() => o.distant.getLignes(rid), (r) => (etat = { ...etat, base: avecLignes(etat.base, rid, r) }));
      return Object.values(vue().lignes)
        .filter((l) => resoudre(Number(l.tour_id)) === rid)
        .sort((a, b) => Math.abs(Number(a.id)) - Math.abs(Number(b.id)) || 0);
    },

    async patchLv(id: number, patch: Champs): Promise<void> {
      await ecrire({ k: "lv", lv: id, patch });
    },
    async createTour(fields: Partial<Tour>): Promise<Tour> {
      const { lv_id, ...champs } = fields as Champs;
      const id = idLocal();
      await ecrire({ k: "tour+", id, uid: uuid(), lv: Number(lv_id), champs });
      return vue().tours[resoudre(id)]!;
    },
    async updateTour(id: number, patch: Champs): Promise<Tour | null> {
      await ecrire({ k: "tour", id, patch });
      return vue().tours[resoudre(id)] ?? null;
    },
    async deleteTour(id: number): Promise<void> {
      await ecrire({ k: "tour-", id });
    },
    async createLigne(fields: Partial<TourLigne>): Promise<TourLigne> {
      const { tour_id, ...champs } = fields as Champs;
      const id = idLocal();
      await ecrire({ k: "ligne+", id, uid: uuid(), tour: Number(tour_id), champs });
      return vue().lignes[resoudre(id)]!;
    },
    async updateLigne(id: number, patch: Champs): Promise<TourLigne | null> {
      const complet = { ...(vue().lignes[resoudre(id)] ?? {}) } as Champs;
      await ecrire({ k: "ligne", id, patch, complet });
      return vue().lignes[resoudre(id)] ?? null;
    },
    async deleteLigne(id: number): Promise<void> {
      await ecrire({ k: "ligne-", id });
    },
    async valider(lvId: number): Promise<{ lv_id: number; statut: string }> {
      await ecrire({ k: "valider", lv: lvId });
      return { lv_id: lvId, statut: "a_signer" };
    },

    /**
     * Ouverture du bon (règle 0056). Réseau présent et journal vide : le serveur. Sinon : la
     * validation et les saisies d'abord ; si elles ne partent pas, le bon en cours connu du
     * téléphone (le plus ancien), ou un bon provisoire (aucun bon créé côté serveur).
     */
    async ouvrirBon(chauffeurId: number): Promise<BonOuvertLocal> {
      if (enLigne() && enAttente().length) await Promise.race([envoyer(), new Promise((r) => setTimeout(r, delaiLecture()))]);
      if (!enAttente().length) {
        const r = await auPlusVite(() => o.distant.ouvrirBon(chauffeurId));
        if (r) {
          const { source: _s, ...lettre } = r;
          await enFile(async () => {
            etat = { ...etat, base: avecLettre(etat.base, lettre as LettreVoiture) };
            await sauver();
          });
          return r;
        }
      }
      const v = vue();
      const connus = Object.values(v.lvs)
        .filter((lv) => Number(lv.chauffeur_id) === chauffeurId && lv.statut === "en_cours" && !lv.preparee && !lv.deleted_at)
        .sort((a, b) => String(a.created_at ?? "9").localeCompare(String(b.created_at ?? "9")) || Math.abs(a.id) - Math.abs(b.id));
      const connu = connus[0];
      if (connu) return { ...connu, source: "en_cours" };
      const id = idLocal();
      const provisoire = lettreProvisoire(id, chauffeurId, email, (o.aujourdhui ?? (() => new Date().toISOString().slice(0, 10)))());
      await enFile(async () => {
        etat = { ...etat, base: avecLettre(etat.base, provisoire) };
        await sauver();
      });
      await ecrire({ k: "ouvrir", lv: id, chauffeur: chauffeurId });
      return { ...provisoire, source: "nouveau" };
    },
  };
}

export type BonLocal = ReturnType<typeof creerBonLocal>;

/** Stockage en mémoire (tests, navigateur sans IndexedDB). */
export function stockageMemoire(): StockageBon {
  let seq = 0;
  const lignes = new Map<number, Entree>();
  const etats = new Map<string, EtatCompte>();
  const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
  return {
    entrees: async (c) => [...lignes.values()].filter((e) => e.compte === c).sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0)).map(clone),
    ajouter: async (e) => {
      seq += 1;
      lignes.set(seq, clone({ ...e, seq }));
      return seq;
    },
    maj: async (e) => void (e.seq != null && lignes.set(e.seq, clone(e))),
    retirer: async (s) => void lignes.delete(s),
    lireEtat: async (c) => (etats.has(c) ? clone(etats.get(c)!) : undefined),
    ecrireEtat: async (c, e) => void etats.set(c, clone(e)),
  };
}

export { appliquer };
