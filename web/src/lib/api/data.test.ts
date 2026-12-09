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
