import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Profil } from "@/lib/api/types";
import { SessionProvider, useSession, type AuthApi } from "./session";

function api(profil: Profil | null | Error, email = "marc@kerlam.fr"): () => Promise<AuthApi> {
  const a = {
    getSession: async () => ({ user: { id: "u1", email } }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    getProfil: async () => {
      if (profil instanceof Error) throw profil;
      return profil;
    },
  } as unknown as AuthApi;
  return async () => a;
}

function Status() {
  const s = useSession();
  return <p data-testid="s">{`${s.status}|${s.email ?? ""}|${s.profile?.roles.join("+") ?? ""}`}</p>;
}

const P: Profil = { id: 1, email: "marc@kerlam.fr", nom: "Marc", role: "chauffeur", roles: [], actif: true };

describe("session (hors démo, API simulée)", () => {
  it("profil trouvé : prêt, rôles dérivés", async () => {
    window.history.replaceState(null, "", "/");
    render(<SessionProvider api={api(P)}><Status /></SessionProvider>);
    expect((await screen.findByText(/^ready/)).textContent).toBe("ready|marc@kerlam.fr|chauffeur");
  });
  it("sans profil (hors liste blanche, désactivé) : accès non autorisé avec l'e-mail", async () => {
    render(<SessionProvider api={api(null, "inconnu@x.fr")}><Status /></SessionProvider>);
    expect((await screen.findByText(/^unauthorized/)).textContent).toBe("unauthorized|inconnu@x.fr|");
  });
  it("hors ligne : dernier profil connu du même utilisateur", async () => {
    localStorage.clear();
    const { rememberProfil } = await import("@/features/auth/auth-logic");
    rememberProfil(P);
    render(<SessionProvider api={api(new Error("Failed to fetch"))}><Status /></SessionProvider>);
    expect((await screen.findByText(/^ready/)).textContent).toContain("ready|marc@kerlam.fr");
  });
});

describe("serveur qui traîne (13/12/2026) : repli sur le téléphone au bout de 6 s", () => {
  afterEach(() => vi.useRealTimers());
  const jamais = () => new Promise<never>(() => {});

  function apiLente(opts: { session?: "lente"; profil?: "lent" | Profil; profilTardif?: Profil }) {
    let livrer: ((p: Profil) => void) | null = null;
    const a = {
      getSession: async () => (opts.session === "lente" ? jamais() : { user: { id: "u1", email: "marc@kerlam.fr" } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      getProfil: () => (opts.profil === "lent" ? new Promise<Profil>((r) => (livrer = r)) : Promise.resolve(opts.profil as Profil)),
      cleSession: () => "undefined",
    } as unknown as AuthApi;
    return { api: async () => a, livrer: (p: Profil) => livrer?.(p) };
  }

  it("profil qui ne répond pas, profil connu sur le téléphone : prêt au bout de 6 s, puis mis à jour quand il arrive", async () => {
    localStorage.clear();
    const { rememberProfil } = await import("@/features/auth/auth-logic");
    rememberProfil(P);
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const x = apiLente({ profil: "lent" });
    render(<SessionProvider api={x.api}><Status /></SessionProvider>);
    await vi.advanceTimersByTimeAsync(5000);
    expect(screen.getByTestId("s").textContent).toMatch(/^loading/);
    await vi.advanceTimersByTimeAsync(1100);
    expect((await screen.findByText(/^ready/)).textContent).toBe("ready|marc@kerlam.fr|chauffeur");
    x.livrer({ ...P, roles: ["bureau", "chauffeur"] });
    expect((await screen.findByText(/bureau\+chauffeur/)).textContent).toBe("ready|marc@kerlam.fr|bureau+chauffeur");
  });

  it("profil qui ne répond pas et AUCUN profil connu : message « Pas de réseau » à 6 s (jamais « non autorisé » à tort), puis prêt quand il répond", async () => {
    localStorage.clear();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const x = apiLente({ profil: "lent" });
    render(<SessionProvider api={x.api}><Status /></SessionProvider>);
    await vi.advanceTimersByTimeAsync(5000);
    expect(screen.getByTestId("s").textContent).toMatch(/^loading/);
    await vi.advanceTimersByTimeAsync(1100);
    expect((await screen.findByText(/^hors-ligne/)).textContent).toMatch(/^hors-ligne/);
    x.livrer(P);
    expect((await screen.findByText(/^ready/)).textContent).toBe("ready|marc@kerlam.fr|chauffeur");
  });

  it("session qui ne répond pas (jeton à rafraîchir) : session et profil du téléphone au bout de 6 s", async () => {
    localStorage.clear();
    // Clé réelle en production : « undefined » (storageKey undefined explicite à la création du client).
    localStorage.setItem("undefined", JSON.stringify({ user: { id: "u1", email: "marc@kerlam.fr" } }));
    const { rememberProfil } = await import("@/features/auth/auth-logic");
    rememberProfil(P);
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const x = apiLente({ session: "lente", profil: "lent" });
    render(<SessionProvider api={x.api}><Status /></SessionProvider>);
    await vi.advanceTimersByTimeAsync(6100); // 6 s en tout, pas 6 + 6
    expect((await screen.findByText(/^ready/)).textContent).toBe("ready|marc@kerlam.fr|chauffeur");
  });
});

describe("iPhone hors réseau (13/12/2026)", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });
  const jamais = () => new Promise<never>(() => {});
  const apiMuette = () =>
    (async () =>
      ({
        getSession: jamais,
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
        getProfil: jamais,
        cleSession: () => "undefined",
      }) as unknown as AuthApi);

  it("mode avion : session et profil du téléphone tout de suite, sans attendre 6 s, jamais déconnecté", async () => {
    localStorage.clear();
    localStorage.setItem("undefined", JSON.stringify({ user: { id: "u1", email: "marc@kerlam.fr" } }));
    const { rememberProfil } = await import("@/features/auth/auth-logic");
    rememberProfil(P);
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<SessionProvider api={apiMuette()}><Status /></SessionProvider>);
    await vi.advanceTimersByTimeAsync(300);
    expect((await screen.findByText(/^ready/)).textContent).toBe("ready|marc@kerlam.fr|chauffeur");
  });

  it("serveur muet, aucune session sur le téléphone : « Pas de réseau » à 6 s, pas l'écran de connexion", async () => {
    localStorage.clear();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<SessionProvider api={apiMuette()}><Status /></SessionProvider>);
    await vi.advanceTimersByTimeAsync(6100);
    expect((await screen.findByText(/^hors-ligne/)).textContent).toMatch(/^hors-ligne/);
  });
});

describe("jeton expiré hors réseau : pas de déconnexion (13/12/2026)", () => {
  it("« INITIAL_SESSION » sans session (rafraîchissement impossible) ignoré si une session est sur le téléphone ; « SIGNED_OUT » déconnecte", async () => {
    localStorage.clear();
    localStorage.setItem("undefined", JSON.stringify({ user: { id: "u1", email: "marc@kerlam.fr" } }));
    const { rememberProfil } = await import("@/features/auth/auth-logic");
    rememberProfil(P);
    let emettre!: (e: string, s: null) => void;
    const a = {
      getSession: async () => ({ user: { id: "u1", email: "marc@kerlam.fr" } }),
      onAuthStateChange: (cb: (e: string, s: null) => void) => ((emettre = cb), { data: { subscription: { unsubscribe() {} } } }),
      getProfil: async () => P,
      cleSession: () => "undefined",
    } as unknown as AuthApi;
    render(<SessionProvider api={async () => a}><Status /></SessionProvider>);
    await screen.findByText(/^ready/);
    emettre("INITIAL_SESSION", null);
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.getByTestId("s").textContent).toMatch(/^ready/);
    emettre("SIGNED_OUT", null);
    expect((await screen.findByText(/^signed-out/)).textContent).toMatch(/^signed-out/);
  });
});
