import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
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
    window.history.replaceState(null, "", "/react/");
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
