/**
 * API simulée des tests e2e HORS démo (démarrage réel : session supabase, profil, bon, tours,
 * lignes), servie par le serveur de prévisualisation des tests sous /e2e-api quand BON_E2E_CONFIG
 * est défini. Servie par le serveur (et non par Playwright) : sous WebKit, les appels d'une page
 * contrôlée par le service worker échappent aux interceptions de Playwright.
 * État PAR TEST (jeton ou cookie e2e_id) : un bon en cours (KER-03042), ses tours et lignes, avec les mêmes
 * règles que la base (ouverture du plus ancien bon en cours, Valider idempotent avec client
 * obligatoire, création idempotente par uid, 0056 / 0057).
 * Pilotage des tests : GET /e2e-api/__etat, POST /e2e-api/__bureau (le bureau modifie la lettre),
 * GET /e2e-api/__journal (écritures reçues). Coupure : POST /e2e-api/__coupure?id=…&on=1|0, ou cookie e2e_coupure=1 (connexion fermée).
 * Identifiant de l'état : jeton de session (claim e2e) en priorité, sinon cookie e2e_id.
 */
export const E2E = {
  email: "chauffeur.e2e@kerlam.fr",
  userId: "11111111-1111-4111-8111-111111111111",
  numero: "KER-03042",
} as const;

const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
/** `banc` : identifiant de l'état du test, porté par le jeton (sous WebKit, une page rouverte
 *  n'envoie pas toujours les cookies du contexte : le jeton, lui, part à chaque appel). */
export function jetonE2E(exp: number, email: string = E2E.email, banc?: string): string {
  return [b64({ alg: "HS256", typ: "JWT" }), b64({ sub: E2E.userId, email, role: "authenticated", exp, ...(banc ? { e2e: banc } : {}) }), "c2ln"].join(".");
}
export function sessionE2E(dansS: number, email: string = E2E.email, banc?: string) {
  const exp = Math.floor(Date.now() / 1000) + dansS;
  const user = { id: email === E2E.email ? E2E.userId : "22222222-2222-4222-8222-222222222222", email, aud: "authenticated", role: "authenticated" };
  const refresh = banc ? `refresh-e2e:${banc}:${email}` : `refresh-e2e:${email}`;
  return { access_token: jetonE2E(exp, email, banc), refresh_token: refresh, token_type: "bearer", expires_in: dansS, expires_at: exp, user };
}

type Ligne = Record<string, unknown> & { id: number };
interface Etat {
  n: number;
  lvs: Map<number, Ligne>;
  tours: Map<number, Ligne>;
  lignes: Map<number, Ligne>;
  journal: string[];
  refus: unknown[];
}

const aujourdhui = () => new Date().toISOString().slice(0, 10);
function etatInitial(): Etat {
  const lv = {
    id: 42, numero: E2E.numero, statut: "en_cours", chauffeur_id: 6, owner_email: E2E.email, preparee: false, deleted_at: null,
    client_id: null, contact_id: null, camion_id: null, date_etablissement: aujourdhui(), heures: [], dest_identique: true,
    created_at: "2026-12-13T06:00:00Z", documenso_document_id: null, signature_job_state: null,
  };
  return { n: 500, lvs: new Map([[42, lv]]), tours: new Map(), lignes: new Map(), journal: [], refus: [] };
}
const etats = new Map<string, Etat>();
/** États coupés côté serveur (POST /__coupure) : indépendant des cookies. */
const coupes = new Set<string>();
const etatDe = (id: string | null) => {
  const k = id ?? "-";
  if (!etats.has(k)) etats.set(k, etatInitial());
  return etats.get(k)!;
};

type Req = {
  url?: string; method?: string; headers?: Record<string, string | string[] | undefined>; socket?: { destroy(): void };
  on?(ev: string, f: (x?: unknown) => void): void;
};
type Res = { statusCode: number; setHeader(k: string, v: string): void; end(b?: string): void };

const cookie = (req: Req, nom: string) => new RegExp(`(?:^|;\\s*)${nom}=([^;]+)`).exec(String(req.headers?.cookie ?? ""))?.[1] ?? null;
const lireCorps = (req: Req) =>
  new Promise<unknown>((resolve) => {
    if (!req.on) return resolve(null);
    let s = "";
    req.on("data", (c) => (s += String(c)));
    req.on("end", () => {
      try {
        resolve(s ? JSON.parse(s) : null);
      } catch {
        resolve(null);
      }
    });
  });
/** Filtres PostgREST simples : col=eq.v, col=is.null. */
const filtre = (url: URL) => (row: Ligne) =>
  [...url.searchParams.entries()].every(([k, v]) => {
    if (["select", "order", "limit", "offset"].includes(k)) return true;
    if (v.startsWith("eq.")) return String(row[k]) === v.slice(3);
    if (v === "is.null") return row[k] == null;
    return true;
  });

export async function apiSimulee(req: Req, res: Res): Promise<void> {
  const url = new URL(req.url ?? "/", "http://x");
  const path = url.pathname;
  const reponse = (body: unknown, status = 200) => {
    res.statusCode = status;
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "no-store");
    res.end(JSON.stringify(body));
  };
  // Jeton de la session : e-mail du compte et, le cas échéant, identifiant de l'état du test.
  const jwt = String(req.headers?.authorization ?? "").replace(/^Bearer /, "").split(".")[1];
  let charge: { email?: string; e2e?: string } = {};
  try {
    charge = JSON.parse(Buffer.from(jwt ?? "", "base64url").toString()) as typeof charge;
  } catch {
    /* jeton anonyme */
  }
  const methode = req.method ?? "GET";
  const corps = methode === "GET" || methode === "HEAD" || path.includes("/__") ? null : await lireCorps(req);
  // Renouvellement de session : l'état du test voyage dans le jeton de renouvellement.
  const rt = String(((corps ?? {}) as { refresh_token?: string }).refresh_token ?? "");
  const rtParts = rt.startsWith("refresh-e2e:") ? rt.slice(12).split(":") : [];
  const rtBanc = rtParts.length === 2 ? rtParts[0]! : undefined;
  const rtEmail = rtParts.length ? rtParts[rtParts.length - 1]! : undefined;
  const id = path.includes("/__") ? url.searchParams.get("id") : (charge.e2e ?? rtBanc ?? cookie(req, "e2e_id"));
  const e = etatDe(id);
  if (path.endsWith("/__journal")) return reponse(e.journal);
  if (path.endsWith("/__coupure")) {
    if (url.searchParams.get("on") === "1") coupes.add(String(id));
    else coupes.delete(String(id));
    return reponse({ ok: true });
  }
  if (path.endsWith("/__etat")) return reponse({ lvs: [...e.lvs.values()], tours: [...e.tours.values()], lignes: [...e.lignes.values()], refus: e.refus });
  if (path.endsWith("/__bureau")) {
    const p = (await lireCorps(req)) as { lv?: Record<string, unknown>; supprimerTours?: boolean; lignes?: Record<string, unknown> } | null;
    const lv = e.lvs.get(42)!;
    if (p?.lv) e.lvs.set(42, { ...lv, ...p.lv });
    if (p?.lignes) for (const [k, l] of e.lignes) e.lignes.set(k, { ...l, ...p.lignes });
    if (p?.supprimerTours) for (const [k, t] of e.tours) e.tours.set(k, { ...t, deleted_at: new Date().toISOString() });
    return reponse({ ok: true });
  }
  // Coupure : connexion fermée sans réponse, comme un réseau absent.
  if (cookie(req, "e2e_coupure") === "1" || (id != null && coupes.has(id))) return req.socket?.destroy();
  if (methode !== "GET" && methode !== "HEAD" && !path.endsWith("/auth/v1/token")) e.journal.push(`${methode} ${path.replace(/^.*\/(rest|auth)\/v1\//, "")}`);
  const objet = String(req.headers?.accept ?? "").includes("vnd.pgrst.object");
  const rendre = (rows: Ligne[]) => (objet ? (rows[0] ? reponse(rows[0]) : reponse({ code: "PGRST116", message: "0 lignes" }, 406)) : reponse(rows));
  const refuser = (message: string, code = "23514") => reponse({ code, message, details: null, hint: null }, 400);

  // Compte de la session (e-mail du jeton) : le chauffeur de test (fiche 6) ou un autre chauffeur (fiche 7).
  // Sans session (clé anonyme), comme en production : rien n'est lu ni écrit.
  if (path.includes("/rest/v1/") && !charge.email) return reponse({ code: "42501", message: "permission denied", details: null, hint: null }, 401);
  const emailJeton: string = charge.email ?? E2E.email;
  const fiche = emailJeton === E2E.email ? 6 : 7;
  const s = sessionE2E(3600, emailJeton, charge.e2e);
  if (path.endsWith("/auth/v1/token")) return reponse(sessionE2E(3600, rtEmail ?? E2E.email, rtBanc));
  if (path.endsWith("/auth/v1/user")) return reponse(s.user);
  if (path.endsWith("/auth/v1/logout")) return reponse({});
  const table = /\/rest\/v1\/([a-z_]+)$/.exec(path)?.[1];
  const rpc = /\/rest\/v1\/rpc\/([a-z_]+)$/.exec(path)?.[1];
  if (rpc) {
    const a = (corps ?? {}) as Record<string, unknown>;
    if (rpc === "ouvrir_bon") {
      const ch = Number(a.p_chauffeur_id ?? fiche);
      const enCours = [...e.lvs.values()].filter((l) => l.chauffeur_id === ch && l.statut === "en_cours" && !l.preparee && !l.deleted_at).sort((x, y) => x.id - y.id)[0];
      if (enCours) return reponse({ ...enCours, source: "en_cours" });
      const nouveau = {
        ...[...e.lvs.values()][0], id: ++e.n, numero: `KER-0${3000 + e.n}`, statut: "en_cours", client_id: null, chauffeur_id: ch,
        owner_email: emailJeton, created_at: new Date().toISOString(),
      };
      e.lvs.set(nouveau.id, nouveau);
      return reponse({ ...nouveau, source: "nouveau" });
    }
    if (rpc === "lv_terminer") {
      const lv = e.lvs.get(Number(a.p_lv_id));
      if (!lv) return refuser("Lettre introuvable");
      if (lv.statut === "a_signer") return reponse({ lv_id: lv.id, numero: lv.numero, statut: "a_signer" });
      if (lv.statut !== "en_cours") return refuser("Seule une lettre en cours peut être validée");
      if (lv.client_id == null) return refuser("Client obligatoire pour valider le bon");
      e.lvs.set(lv.id, { ...lv, statut: "a_signer" });
      return reponse({ lv_id: lv.id, numero: lv.numero, statut: "a_signer" });
    }
    if (rpc === "creer_tour" || rpc === "creer_ligne") {
      const m = rpc === "creer_tour" ? e.tours : e.lignes;
      const deja = [...m.values()].find((r) => r.client_uid === a.p_client_uid);
      if (deja) return reponse(deja);
      const champs = (a.p_champs ?? {}) as Record<string, unknown>;
      const base = rpc === "creer_tour"
        ? { ordre: [...e.tours.values()].filter((t) => t.lv_id === champs.lv_id && !t.deleted_at).length + 1, deleted_at: null, avec_retour: false, heure_depart: null, site_chargement_id: null, site_dechargement_id: null, expediteur: null, destinataire: null }
        : { article_id: null, quantite: null, unite: null, sens: "aller" };
      const row = { id: ++e.n, ...base, ...champs, client_uid: a.p_client_uid, created_at: new Date().toISOString() };
      m.set(row.id, row);
      return reponse(row);
    }
    if (rpc === "signaler_saisie_refusee") {
      e.refus.push(a);
      return reponse(e.refus.length);
    }
    return reponse(null);
  }
  if (table === "profil") return rendre([{ id: fiche, email: emailJeton, nom: "Chauffeur E2E", role: "chauffeur", roles: ["chauffeur"], actif: true }]);
  if (table === "chauffeurs") return rendre([{ id: fiche, nom: "Chauffeur E2E", email: emailJeton, camion_id: null, actif: true }]);
  if (table === "clients")
    return rendre([{ id: 1, raison_sociale: "Client Essai", nom: "Client Essai", actif: true }, { id: 2, raison_sociale: "Client Bureau", nom: "Client Bureau", actif: true }]);
  const m = table === "lettres_voiture" ? e.lvs : table === "tours" ? e.tours : table === "tour_lignes" ? e.lignes : null;
  if (!m) return rendre([]);
  const f = filtre(url);
  if (methode === "GET") return rendre([...m.values()].filter(f).sort((x, y) => Number(x.ordre ?? x.id) - Number(y.ordre ?? y.id)));
  if (methode === "PATCH") {
    const touches = [...m.values()].filter(f);
    // Bon signé : plus rien de modifiable (comme trg_lv_signee_immuable / trg_verrou_signature).
    const lvDe = (r: Ligne) =>
      table === "lettres_voiture" ? r
      : table === "tours" ? e.lvs.get(Number(r.lv_id))
      : e.lvs.get(Number(e.tours.get(Number(r.tour_id))?.lv_id));
    if (touches.some((r) => lvDe(r)?.statut === "signee")) return refuser("Lettre signée : modification impossible", "42501");
    for (const r of touches) m.set(r.id, { ...r, ...(corps as Record<string, unknown>), updated_at: new Date().toISOString() });
    return rendre(touches.map((r) => m.get(r.id)!));
  }
  if (methode === "DELETE") {
    for (const r of [...m.values()].filter(f)) m.delete(r.id);
    return rendre([]);
  }
  if (methode === "POST") {
    const row = { id: ++e.n, ...(corps as Record<string, unknown>) };
    m.set(row.id, row);
    return rendre([row]);
  }
  return rendre([]);
}
