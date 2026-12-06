import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SessionProvider, type AuthApi } from "@/app/session";
import { LoginScreen } from "./login-screen";

function fakeApi(over: Partial<AuthApi> = {}): AuthApi {
  return {
    getSession: async () => null,
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    getProfil: async () => null,
    signOut: async () => undefined,
    signInWithGoogle: async () => undefined,
    sendEmailOtp: vi.fn(async () => undefined),
    verifyEmailOtp: vi.fn(async () => undefined),
    signInWithPasskey: async () => undefined,
    webauthnSupported: () => false,
    listPasskeys: async () => [],
    registerPasskey: async () => undefined,
    deletePasskey: async () => undefined,
    ...over,
  };
}

function boot(api: AuthApi) {
  window.history.replaceState(null, "", "/react/");
  return render(
    <SessionProvider profile={null} api={async () => api}>
      <LoginScreen />
    </SessionProvider>,
  );
}

describe("écran de connexion", () => {
  it("sans Face ID : code par mail mis en avant (bouton marque), Google en dessous", async () => {
    boot(fakeApi());
    const mail = await screen.findByRole("button", { name: "Recevoir un code par mail" });
    expect(mail.className).toContain("btn-principal");
    expect(screen.queryByRole("button", { name: "Se connecter avec Face ID" })).toBeNull();
    expect(screen.getByRole("button", { name: "Continuer avec Google" })).toBeTruthy();
  });

  it("avec Face ID : Face ID en premier et seul mis en avant", async () => {
    boot(fakeApi({ webauthnSupported: () => true }));
    const faceId = await screen.findByRole("button", { name: "Se connecter avec Face ID" });
    expect(faceId.className).toContain("btn-principal");
    const mail = screen.getByRole("button", { name: "Recevoir un code par mail" });
    expect(mail.className).not.toContain("btn-principal");
    expect(faceId.compareDocumentPosition(mail) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("code par mail en 2 étapes, renvoi bloqué 60 s, erreur métier", async () => {
    const api = fakeApi({
      verifyEmailOtp: vi.fn(async () => {
        throw new Error("Token has expired or is invalid");
      }),
    });
    boot(api);
    fireEvent.click(await screen.findByRole("button", { name: "Recevoir un code par mail" }));
    fireEvent.change(screen.getByLabelText("Adresse e-mail"), { target: { value: "marc@kerlam.fr" } });
    fireEvent.click(screen.getByRole("button", { name: "Recevoir le code" }));
    await waitFor(() => expect(api.sendEmailOtp).toHaveBeenCalledWith("marc@kerlam.fr"));
    expect(await screen.findByText("Code envoyé à marc@kerlam.fr")).toBeTruthy();
    expect((screen.getByRole("button", { name: /Renvoyer le code \(60 s\)/ }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Code reçu par e-mail"), { target: { value: "12a3456" } });
    expect((screen.getByLabelText("Code reçu par e-mail") as HTMLInputElement).value).toBe("123456");
    fireEvent.click(screen.getByRole("button", { name: "Valider" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/Code invalide ou expiré/);
  });
});
