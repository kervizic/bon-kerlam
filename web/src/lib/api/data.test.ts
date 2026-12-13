import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type DataModule = typeof import("./data");

/** Importe une instance neuve de la façade pour l'URL donnée (le mode est figé au chargement). */
async function loadData(url: string): Promise<DataModule> {
  window.history.replaceState(null, "", url);
  vi.resetModules();
  return import("./data");
}

afterEach(() => {
  vi.restoreAllMocks();
  delete window.BON_CFG;
  window.history.replaceState(null, "", "/");
});

describe("data.ts en mode démo (?demo=1)", () => {
  let fetchSpy: ReturnType<typeof vi.spyOn>;
  let data: DataModule;

  beforeEach(async () => {
    fetchSpy = vi.spyOn(globalThis, "fetch");
    data = await loadData("/react/?demo=1&screen=planning&theme=sombre");
  });

  it("« Mes documents » d'un admin : seulement SES documents (beta.38.2)", async () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
    fetchSpy.mockResolvedValue(new Response("{}", { status: 200 }));
    const { DEMO_PROFILE } = await import("./demo-data");
    await data.sendDocumentOp({ kind: "upsert", docId: "autre-1", row: { id: "autre-1", owner_id: 999, type: "permis", recto_path: "u/999/autre-1/r.jpg" } });
    const mine = await data.listDocumentsChauffeur(DEMO_PROFILE.id);
    expect(mine.some((d) => d.id === "autre-1")).toBe(false);
    expect(mine.every((d) => String(d.owner_id) === String(DEMO_PROFILE.id))).toBe(true);
  });

  it("photo d'origine (0055) : déposée pour une face existante, refus silencieux sinon, suppression liée", async () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
    fetchSpy.mockResolvedValue(new Response("{}", { status: 200 }));
    const lire = () => new Map((window as unknown as { __originauxDemo: () => Array<[string, Blob]> }).__originauxDemo());
    const b = new Blob(["o"], { type: "image/jpeg" });
    const r1 = "u/1/orig-1/11111111-1111-4111-8111-111111111111.jpg";
    const r2 = "u/1/orig-1/22222222-2222-4222-8222-222222222222.jpg";
    await data.sendDocumentOp({ kind: "upsert", docId: "orig-1", row: { id: "orig-1", type: "permis", recto_path: r1 } });
    await data.sendDocumentOp({ kind: "original", docId: "orig-1", files: { [r1]: b } });
    expect(lire().has(r1)).toBe(true);
    // Redépôt (409) et face inconnue (refus) : jamais d'erreur.
    await data.sendDocumentOp({ kind: "original", docId: "orig-1", files: { [r1]: b, "u/1/orig-1/inconnu.jpg": b } });
    expect(lire().has("u/1/orig-1/inconnu.jpg")).toBe(false);
    // Face remplacée : l'ancien original part ; puis document supprimé : le nouveau aussi.
    await data.sendDocumentOp({ kind: "upsert", docId: "orig-1", row: { id: "orig-1", recto_path: r2 } });
    expect(lire().has(r1)).toBe(false);
    await data.sendDocumentOp({ kind: "original", docId: "orig-1", files: { [r1]: b } }); // ancienne face : refusé
    expect(lire().has(r1)).toBe(false);
    await data.sendDocumentOp({ kind: "original", docId: "orig-1", files: { [r2]: b } });
    await data.sendDocumentOp({ kind: "delete", docId: "orig-1" });
    expect(lire().has(r2)).toBe(false);
  });

  it("photo d'origine hors réseau : l'erreur remonte pour que la file attende", async () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    await expect(data.sendDocumentOp({ kind: "original", docId: "x", files: { "u/1/x/y.jpg": new Blob(["o"]) } })).rejects.toThrow(/Failed to fetch/);
  });

  it("détecte le mode démo et ré-exporte les paramètres d'URL", () => {
    expect(data.isDemoMode()).toBe(true);
    expect(data.demoScreenParam()).toBe("planning");
    expect(data.demoThemeParam()).toBe("sombre");
  });

  it("n'instancie aucun client Supabase", () => {
    expect(data.sb).toBeNull();
  });

  it("lit le jeu de démo", async () => {
    expect((await data.listCamions()).length).toBeGreaterThan(0);
    expect((await data.listClients()).length).toBeGreaterThan(0);
    expect((await data.listLettresVoiture()).length).toBeGreaterThan(0);
    const profil = await data.getProfil();
    expect(profil?.roles).toEqual(expect.arrayContaining(["bureau", "chauffeur"]));
    const session = await data.getSession();
    expect(session?.user.email).toBe(profil?.email);
  });

  it("persiste les écritures en mémoire", async () => {
    const created = await data.createCamion({ immatriculation: "ZZ-999-ZZ", actif: true });
    const camions = await data.listCamions();
    expect(camions.some((c) => c.id === created.id && c.immatriculation === "ZZ-999-ZZ")).toBe(true);

    const lv = await data.createLv({ chauffeur_id: 1, date_etablissement: "2026-12-03" });
    expect(lv.statut).toBe("en_cours");
    await data.updateLv(lv.id, { expediteur: "Démo test" });
    expect((await data.getLv(lv.id))?.expediteur).toBe("Démo test");

    // Premier tour : numéro attribué comme par le trigger serveur.
    await data.createTour({ lv_id: lv.id });
    expect((await data.getLv(lv.id))?.numero).toMatch(/^KER-0\d+$/);
  });

  it("n'appelle jamais fetch", async () => {
    await data.listSites();
    await data.listArticles();
    await data.getChauffeurByEmail("demo.chauffeur@kerlam.fr");
    await data.rpcLvPoids(1);
    await data.workerLvRecap(1);
    await data.searchAddress("rue");
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe("data.ts hors démo", () => {
  it("sans window.BON_CFG : le chargement échoue comme dans front/ (createClient sans URL)", async () => {
    // front/ : cfg = window.BON_CFG || {} puis createClient(undefined, ...) au chargement
    // du module -> supabase-js lève « supabaseUrl is required. ».
    await expect(loadData("/react/")).rejects.toThrow(/supabaseUrl is required/);
  });

  it("photo d'une ligne créée hors réseau : elle attend que la ligne soit enregistrée (erreur réseau = reste en file)", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("Failed to fetch"));
    window.BON_CFG = { API_URL: "https://api.example.test", ANON_KEY: "anon-test", GOOGLE_ENABLED: false };
    const data = await loadData("/react/");
    const { isPermanentError } = await import("@/lib/logic/photo-queue");
    const item = { id: "p1", ligneId: -1797000000000001, tourId: -1797000000000000, lvId: 42, type: "avant", blob: new Blob(["x"]), thumb: new Blob(["y"]) };
    const err = await data.uploadLignePhoto(item as never).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(TypeError);
    expect(isPermanentError(err)).toBe(false);
  });

  it("avec window.BON_CFG : client créé, mode démo inactif, aucun appel réseau au chargement", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("réseau coupé (test)"));
    window.BON_CFG = { API_URL: "https://api.example.test", ANON_KEY: "anon-test", GOOGLE_ENABLED: false };
    const data = await loadData("/react/");
    expect(data.isDemoMode()).toBe(false);
    expect(data.demoScreenParam()).toBeNull();
    expect(data.sb).not.toBeNull();
    expect(data.webauthnSupported()).toBe(typeof window.PublicKeyCredential === "function");
    await Promise.resolve();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe("envoi d'un document : champs connus seulement (0049)", () => {
  it("retire « numero » (envoi en attente laissé par la bêta) et tout champ inconnu", async () => {
    const { documentRowPermis } = await import("./supabase-client");
    expect(documentRowPermis({ id: "d1", type: "permis", numero: "123", expiration: null, recto_path: "u/1/d1/x.jpg", files: {} } as Record<string, unknown>)).toEqual({ id: "d1", type: "permis", expiration: null, recto_path: "u/1/d1/x.jpg" });
  });
});
