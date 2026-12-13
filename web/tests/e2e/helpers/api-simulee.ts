/**
 * API simulée des tests e2e HORS démo (démarrage réel : session supabase, profil, bon), servie
 * par le serveur de prévisualisation des tests sous /e2e-api quand BON_E2E_CONFIG est défini.
 * Servie par le serveur (et non par Playwright) : sous WebKit, les appels d'une page contrôlée par
 * le service worker échappent aux interceptions de Playwright.
 */
export const E2E = {
  email: "chauffeur.e2e@kerlam.fr",
  userId: "11111111-1111-4111-8111-111111111111",
  numero: "KER-03042",
} as const;

const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
export function jetonE2E(exp: number): string {
  return [b64({ alg: "HS256", typ: "JWT" }), b64({ sub: E2E.userId, email: E2E.email, role: "authenticated", exp }), "c2ln"].join(".");
}
export function sessionE2E(dansS: number) {
  const exp = Math.floor(Date.now() / 1000) + dansS;
  const user = { id: E2E.userId, email: E2E.email, aud: "authenticated", role: "authenticated" };
  return { access_token: jetonE2E(exp), refresh_token: "refresh-e2e", token_type: "bearer", expires_in: dansS, expires_at: exp, user };
}

type Req = { url?: string; method?: string; headers?: Record<string, string | string[] | undefined>; socket?: { destroy(): void } };

/** Écritures reçues par contexte de test (cookie e2e_id) : prouve qu'aucun bon n'est créé. */
const journal = new Map<string, string[]>();
const cookie = (req: Req, nom: string) => new RegExp(`(?:^|;\\s*)${nom}=([^;]+)`).exec(String(req.headers?.cookie ?? ""))?.[1] ?? null;
type Res = { statusCode: number; setHeader(k: string, v: string): void; end(b?: string): void };

export function apiSimulee(req: Req, res: Res): void {
  const url = new URL(req.url ?? "/", "http://x");
  const path = url.pathname;
  if (path.endsWith("/__journal")) {
    res.setHeader("Content-Type", "application/json");
    return res.end(JSON.stringify(journal.get(url.searchParams.get("id") ?? "") ?? []));
  }
  // Coupure (cookie e2e_coupure=1) : connexion fermée sans réponse, comme un réseau absent.
  if (cookie(req, "e2e_coupure") === "1") return req.socket?.destroy();
  const id = cookie(req, "e2e_id");
  if (id && req.method && req.method !== "GET" && req.method !== "HEAD") journal.set(id, [...(journal.get(id) ?? []), `${req.method} ${path}`]);
  const json = (body: unknown) => {
    res.statusCode = 200;
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "no-store");
    res.end(JSON.stringify(body));
  };
  const s = sessionE2E(3600);
  if (path.endsWith("/auth/v1/token")) return json(s);
  if (path.endsWith("/auth/v1/user")) return json(s.user);
  if (path.endsWith("/rest/v1/profil")) return json([{ id: 6, email: E2E.email, nom: "Chauffeur E2E", role: "chauffeur", roles: ["chauffeur"], actif: true }]);
  if (path.endsWith("/rest/v1/chauffeurs")) return json([{ id: 6, nom: "Chauffeur E2E", email: E2E.email, camion_id: null, actif: true }]);
  if (path.endsWith("/rest/v1/rpc/ouvrir_bon"))
    return json({ id: 42, numero: E2E.numero, statut: "en_cours", chauffeur_id: 6, owner_email: E2E.email, date_etablissement: new Date().toISOString().slice(0, 10), preparee: false, client_id: null, heures: [], source: "en_cours" });
  if (path.includes("/rest/v1/rpc/")) return json(null);
  return json([]);
}
