import { describe, expect, it } from "vitest";
import type { LettreVoiture, Tour, TourLigne } from "@/lib/api/types";
import type { OpBon } from "./bon-journal";
import { creerBonLocal, stockageMemoire, type BonOuvertLocal, type Distant, type StockageBon } from "./bon-local";

const RESEAU = () => new TypeError("Failed to fetch");
const MOI = "chauffeur@kerlam.fr";

/** Faux serveur : identifiants positifs, création idempotente par uid, coupure réseau simulée. */
function serveur() {
  let n = 100;
  const s = {
    reseau: true,
    /** Le serveur traite mais la réponse se perd (rejeu certain). */
    perdreReponse: false,
    lvs: new Map<number, LettreVoiture>(),
    tours: new Map<number, Tour & { uid?: string }>(),
    lignes: new Map<number, TourLigne & { uid?: string }>(),
    appels: [] as string[],
    refus: [] as Array<{ lv: number | null; erreur: string }>,
    refuser: null as null | ((op: string) => boolean),
  };
  const passe = (nom: string) => {
    if (!s.reseau) throw RESEAU();
    s.appels.push(nom);
    if (s.refuser?.(nom)) throw Object.assign(new Error("Lettre signée : modification impossible"), { code: "42501" });
  };
  const fin = <T>(v: T): T => {
    if (s.perdreReponse) {
      s.perdreReponse = false;
      throw RESEAU();
    }
    return v;
  };
  const distant: Distant = {
    getLv: async (id) => (passe("getLv"), s.lvs.get(id) ?? null),
    getTours: async (lvId) => (passe("getTours"), [...s.tours.values()].filter((t) => t.lv_id === lvId && !t.deleted_at)),
    getLignes: async (tourId) => (passe("getLignes"), [...s.lignes.values()].filter((l) => l.tour_id === tourId)),
    updateLv: async (id, patch) => {
      passe("updateLv");
      const lv = s.lvs.get(id);
      if (!lv) return null;
      s.lvs.set(id, { ...lv, ...patch } as LettreVoiture);
      return fin(s.lvs.get(id)!);
    },
    creerTour: async (uid, champs) => {
      passe("creerTour");
      const deja = [...s.tours.values()].find((t) => t.uid === uid);
      if (deja) return deja;
      const t = { id: ++n, ordre: 1, deleted_at: null, avec_retour: false, ...champs, uid } as Tour & { uid: string };
      s.tours.set(t.id, t);
      return fin(t);
    },
    updateTour: async (id, patch) => {
      passe("updateTour");
      const t = s.tours.get(id);
      if (!t) return null;
      s.tours.set(id, { ...t, ...patch } as Tour);
      return s.tours.get(id)!;
    },
    deleteTour: async (id) => {
      passe("deleteTour");
      const t = s.tours.get(id);
      if (t) s.tours.set(id, { ...t, deleted_at: "2026-12-13T10:00:00Z" });
    },
    creerLigne: async (uid, champs) => {
      passe("creerLigne");
      const deja = [...s.lignes.values()].find((l) => l.uid === uid);
      if (deja) return deja;
      const l = { id: ++n, article_id: null, quantite: null, unite: null, sens: "aller", ...champs, uid } as TourLigne & { uid: string };
      s.lignes.set(l.id, l);
      return fin(l);
    },
    updateLigne: async (id, patch) => {
      passe("updateLigne");
      const l = s.lignes.get(id);
      if (!l) return null;
      s.lignes.set(id, { ...l, ...patch } as TourLigne);
      return s.lignes.get(id)!;
    },
    deleteLigne: async (id) => void (passe("deleteLigne"), s.lignes.delete(id)),
    valider: async (lvId) => {
      passe("valider");
      const lv = s.lvs.get(lvId)!;
      s.lvs.set(lvId, { ...lv, statut: "a_signer" });
      return { statut: "a_signer" };
    },
    ouvrirBon: async (ch) => {
      passe("ouvrirBon");
      const enCours = [...s.lvs.values()].filter((lv) => lv.chauffeur_id === ch && lv.statut === "en_cours").sort((a, b) => a.id - b.id)[0];
      if (enCours) return { ...enCours, source: "en_cours" } as BonOuvertLocal;
      const lv = { id: ++n, numero: `KER-0${3000 + n}`, statut: "en_cours", chauffeur_id: ch, owner_email: MOI, preparee: false, deleted_at: null } as unknown as LettreVoiture;
      s.lvs.set(lv.id, lv);
      return { ...lv, source: "nouveau" } as BonOuvertLocal;
    },
    signalerRefus: async (lv, _op: OpBon, erreur) => {
      if (!s.reseau) throw RESEAU();
      s.refus.push({ lv, erreur });
    },
  };
  return { s, distant };
}

function moteur(distant: Distant, s: { reseau: boolean }, stockage: StockageBon = stockageMemoire(), reessais: number[] = []) {
  let u = 0;
  return creerBonLocal({ stockage, distant, enLigne: () => s.reseau, estReseau: (e) => e instanceof TypeError, delaiLecture: () => 50, uuid: () => `uid-${++u}`, reessais });
}

const bonDe = (id: number, champs: Partial<LettreVoiture> = {}) =>
  ({ id, numero: `KER-0${id}`, statut: "en_cours", chauffeur_id: 6, owner_email: MOI, preparee: false, deleted_at: null, client_id: 1, date_etablissement: "2026-12-13", ...champs }) as unknown as LettreVoiture;

describe("bon sur le téléphone : journal et envoi", () => {
  it("hors réseau : saisies gardées, affichées, envoyées dans l'ordre au retour, et SURVIVENT à la fermeture de l'appli", async () => {
    const { s, distant } = serveur();
    s.lvs.set(42, bonDe(42));
    const stockage = stockageMemoire();
    const m = moteur(distant, s, stockage);
    await m.setCompte(MOI, "c1");
    await m.getLv(42);
    s.reseau = false;
    const t = await m.createTour({ lv_id: 42, site_chargement_id: 7 } as Partial<Tour>);
    expect(t.id).toBeLessThan(0);
    const l = await m.createLigne({ tour_id: t.id, unite: "benne", quantite: 1 } as Partial<TourLigne>);
    await m.updateLigne(l.id, { quantite: 3 });
    await m.patchLv(42, { client_id: 9 });
    expect((await m.getTours(42)).map((x) => x.site_chargement_id)).toEqual([7]);
    expect((await m.getLignes(t.id))[0]!.quantite).toBe(3);
    expect(m.enAttente()).toBe(4);
    // Fermeture puis réouverture de l'appli, toujours sans réseau.
    const m2 = moteur(distant, s, stockage);
    await m2.setCompte(MOI, "c1");
    expect(m2.enAttente()).toBe(4);
    expect((await m2.getLignes(t.id))[0]!.quantite).toBe(3);
    // Retour du réseau.
    s.reseau = true;
    await m2.envoyer();
    expect(s.appels.filter((a) => !a.startsWith("get"))).toEqual(["creerTour", "creerLigne", "updateLigne", "updateLv"]);
    expect([...s.lignes.values()].map((x) => x.quantite)).toEqual([3]);
    expect(s.lvs.get(42)!.client_id).toBe(9);
    expect(m2.enAttente()).toBe(0);
    expect(m2.resoudre(t.id)).toBeGreaterThan(0);
  });

  it("serveur muet pendant un envoi : la saisie suivante est sur le téléphone TOUT DE SUITE (appli fermée aussitôt : rien de perdu)", async () => {
    const { s, distant } = serveur();
    s.lvs.set(42, bonDe(42));
    const stockage = stockageMemoire();
    let debloquer: () => void = () => undefined;
    const m = moteur({ ...distant, creerTour: () => new Promise((_, ko) => (debloquer = () => ko(RESEAU()))) }, s, stockage);
    await m.setCompte(MOI, "c1");
    await m.getLv(42);
    const t = await m.createTour({ lv_id: 42 } as Partial<Tour>); // l'envoi part et reste sans réponse
    const l = await Promise.race([
      m.createLigne({ tour_id: t.id, quantite: 3 } as Partial<TourLigne>),
      new Promise<null>((ok) => setTimeout(() => ok(null), 200)),
    ]);
    expect(l).not.toBeNull(); // pas d'attente derrière l'envoi bloqué
    const m2 = moteur(distant, s, stockage); // appli fermée puis rouverte
    await m2.setCompte(MOI, "c1");
    expect(m2.enAttente()).toBe(2);
    debloquer();
  });

  it("panne isolée au retour du réseau : nouvel essai rapproché, sans attendre 30 s", async () => {
    const { s, distant } = serveur();
    s.lvs.set(42, bonDe(42));
    let essais = 0;
    const m = moteur(
      { ...distant, creerTour: (uid, c) => (++essais === 1 ? Promise.reject(RESEAU()) : distant.creerTour(uid, c)) },
      s,
      stockageMemoire(),
      [20],
    );
    await m.setCompte(MOI, "c1");
    await m.createTour({ lv_id: 42 } as Partial<Tour>); // 1er envoi : panne ; personne ne relance
    await expect.poll(() => s.tours.size, { timeout: 1000 }).toBe(1);
    expect(essais).toBe(2);
    expect(m.enAttente()).toBe(0);
  });

  it("pas de session (clé anonyme) : rien n'est lu ni envoyé, rien n'est mis de côté ; tout part quand la session revient", async () => {
    const { s, distant } = serveur();
    s.lvs.set(42, bonDe(42));
    let session = true;
    let u = 0;
    const m = creerBonLocal({
      stockage: stockageMemoire(),
      distant: { ...distant, creerTour: (uid, c) => (session ? distant.creerTour(uid, c) : Promise.reject(Object.assign(new Error("permission denied"), { code: "42501" }))) },
      enLigne: () => s.reseau,
      estReseau: (e) => e instanceof TypeError,
      delaiLecture: () => 50,
      uuid: () => `uid-${++u}`,
      reessais: [],
      session: async () => session,
    });
    await m.setCompte(MOI, "c1");
    await m.getLv(42);
    session = false;
    await m.createTour({ lv_id: 42 } as Partial<Tour>);
    await m.envoyer();
    expect(m.enAttente()).toBe(1);
    expect(m.misesDeCote()).toHaveLength(0);
    expect(s.appels.filter((a) => !a.startsWith("get"))).toEqual([]);
    session = true;
    await m.envoyer();
    expect(s.tours.size).toBe(1);
    expect(m.enAttente()).toBe(0);
  });

  it("rejeu en double (réponse perdue) : aucun doublon de tour ni de ligne", async () => {
    const { s, distant } = serveur();
    s.lvs.set(42, bonDe(42));
    const m = moteur(distant, s);
    await m.setCompte(MOI, "c1");
    s.perdreReponse = true;
    const t = await m.createTour({ lv_id: 42 } as Partial<Tour>);
    await m.envoyer(); // réponse perdue : la création est rejouée avec le même uid
    await m.envoyer();
    expect(s.appels.filter((x) => x === "creerTour").length).toBeGreaterThanOrEqual(2);
    s.perdreReponse = true;
    await m.createLigne({ tour_id: t.id } as Partial<TourLigne>);
    await m.envoyer();
    await m.envoyer();
    expect(s.tours.size).toBe(1);
    expect(s.lignes.size).toBe(1);
    expect(m.enAttente()).toBe(0);
  });

  it("Valider hors réseau puis bon provisoire : la validation part d'abord, puis le bon suivant, auquel la saisie est rattachée ; aucun bon en plus", async () => {
    const { s, distant } = serveur();
    s.lvs.set(42, bonDe(42));
    const m = moteur(distant, s);
    await m.setCompte(MOI, "c1");
    await m.getLv(42);
    s.reseau = false;
    await m.valider(42);
    const prov = await m.ouvrirBon(6);
    expect(prov.id).toBeLessThan(0);
    expect(prov.numero).toBeNull();
    await m.patchLv(prov.id, { client_id: 5 });
    const t = await m.createTour({ lv_id: prov.id } as Partial<Tour>);
    // Deuxième validation dans la même journée hors réseau.
    await m.patchLv(prov.id, { date_etablissement: "2026-12-13" });
    await m.valider(prov.id);
    const prov2 = await m.ouvrirBon(6);
    expect(prov2.id).not.toBe(prov.id);
    s.reseau = true;
    await m.envoyer();
    const ordre = s.appels.filter((a) => !a.startsWith("get"));
    expect(ordre).toEqual(["valider", "ouvrirBon", "updateLv", "creerTour", "updateLv", "valider", "ouvrirBon"]);
    const premier = m.resoudre(prov.id);
    expect(s.lvs.get(premier)!.client_id).toBe(5);
    expect(s.tours.get(m.resoudre(t.id))!.lv_id).toBe(premier);
    expect(s.lvs.size).toBe(3); // 42 + un bon par validation, rien de plus
    expect(m.enAttente()).toBe(0);
  });

  it("le chauffeur a raison : sa saisie passe après celle du bureau ; un tour supprimé par le bureau qu'il modifie reste ; une ligne supprimée est recréée", async () => {
    const { s, distant } = serveur();
    s.lvs.set(42, bonDe(42, { client_id: 1, contact_id: 3 }));
    s.tours.set(50, { id: 50, lv_id: 42, ordre: 1, deleted_at: null } as unknown as Tour);
    s.lignes.set(60, { id: 60, tour_id: 50, article_id: 2, quantite: 4, unite: "t", sens: "aller" } as TourLigne);
    const m = moteur(distant, s);
    await m.setCompte(MOI, "c1");
    await m.getLv(42);
    await m.getTours(42);
    await m.getLignes(50);
    s.reseau = false;
    await m.patchLv(42, { client_id: 2 });
    await m.updateTour(50, { site_chargement_id: 8 });
    await m.updateLigne(60, { quantite: 5 });
    // Pendant ce temps, le bureau change le client et le contact, supprime le tour et la ligne.
    s.lvs.set(42, { ...s.lvs.get(42)!, client_id: 7, contact_id: 4 });
    s.tours.set(50, { ...s.tours.get(50)!, deleted_at: "2026-12-13T09:00:00Z" });
    s.lignes.delete(60);
    s.reseau = true;
    await m.envoyer();
    expect(s.lvs.get(42)!.client_id).toBe(2); // chauffeur
    expect(s.lvs.get(42)!.contact_id).toBe(4); // bureau (le chauffeur n'y a pas touché)
    expect(s.tours.get(50)!.deleted_at).toBeNull();
    const recree = [...s.lignes.values()];
    expect(recree).toHaveLength(1);
    expect([recree[0]!.article_id, recree[0]!.quantite, recree[0]!.tour_id]).toEqual([2, 5, 50]);
    expect(m.misesDeCote()).toHaveLength(0);
  });

  it("saisie refusée : mise de côté, signalée au bureau, ne bloque pas la suite", async () => {
    const { s, distant } = serveur();
    s.lvs.set(42, bonDe(42));
    s.tours.set(50, { id: 50, lv_id: 42, ordre: 1, deleted_at: null } as unknown as Tour);
    const m = moteur(distant, s);
    await m.setCompte(MOI, "c1");
    await m.getLv(42);
    await m.getTours(42);
    s.reseau = false;
    await m.patchLv(42, { client_id: 3 });
    await m.updateTour(50, { site_chargement_id: 8 });
    await m.patchLv(42, { contact_id: 4 });
    s.reseau = true;
    s.refuser = (op) => op === "updateTour";
    await m.envoyer();
    expect(m.enAttente()).toBe(0);
    expect(m.misesDeCote()).toHaveLength(1);
    expect(m.misesDeCote(42)[0]!.erreur).toContain("Lettre signée");
    expect(s.refus).toEqual([{ lv: 42, erreur: "Lettre signée : modification impossible" }]);
    expect(s.lvs.get(42)!.contact_id).toBe(4); // la suite est partie
    // Le chauffeur a lu : la saisie disparaît de son écran (le bureau la garde).
    await m.oublier(m.misesDeCote()[0]!.seq!);
    expect(m.misesDeCote()).toHaveLength(0);
  });

  it("changement de compte : jamais envoyé sous un autre compte, renvoyé quand le compte revient", async () => {
    const { s, distant } = serveur();
    s.lvs.set(42, bonDe(42));
    const stockage = stockageMemoire();
    const m = moteur(distant, s, stockage);
    await m.setCompte(MOI, "a");
    await m.getLv(42);
    s.reseau = false;
    await m.patchLv(42, { client_id: 3 });
    await m.setCompte(null, null); // déconnexion : rien n'est effacé
    s.reseau = true;
    await m.setCompte("autre@kerlam.fr", "b");
    await m.envoyer();
    expect(s.appels.filter((a) => a === "updateLv")).toHaveLength(0);
    expect(m.enAttente()).toBe(0);
    await m.setCompte(MOI, "a");
    await m.envoyer();
    expect(s.lvs.get(42)!.client_id).toBe(3);
  });

  it("ouverture hors réseau : le bon en cours connu du téléphone, sinon un bon provisoire, sans rien demander au serveur", async () => {
    const { s, distant } = serveur();
    s.lvs.set(42, bonDe(42));
    const m = moteur(distant, s);
    await m.setCompte(MOI, "c1");
    expect((await m.ouvrirBon(6)).id).toBe(42);
    s.reseau = false;
    expect((await m.ouvrirBon(6)).id).toBe(42);
    const vide = moteur(serveur().distant, { reseau: false });
    await vide.setCompte(MOI, "c2");
    const prov = await vide.ouvrirBon(6);
    expect(prov.id).toBeLessThan(0);
    expect(prov.source).toBe("nouveau");
  });
});
