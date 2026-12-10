/**
 * Panneau « Signer » à une action (maquette validée par Manu le 10/12/2026) : comptage exact des
 * appels d'envoi et signataire sans e-mail (cas absent des données de démo, d'où ce test isolé).
 */
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mockMatchMedia } from "@/test/match-media";

const parMail = vi.fn(async (_ids: number[]) => {
  await new Promise((r) => setTimeout(r, 30));
});
vi.mock("@/lib/api/queries", async (orig) => ({
  ...(await orig<typeof import("@/lib/api/queries")>()),
  loadData: async () => ({
    listContacts: async () => [
      { id: 1, nom: "Claire Fontaine", email: "claire@exemple.fr" },
      { id: 2, nom: "Didier Martin", email: null },
    ],
    workerSignatureParMail: parMail,
  }),
}));

import { SignatureFlow } from "./signature-flow";
import { startSignature } from "./sign-launcher";

const lv = (id: number, contact_id: number) => ({ id, numero: `KER-0${id}`, contact_id, statut: "a_signer" }) as never;

function monter() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <SignatureFlow />
    </QueryClientProvider>,
  );
}

describe("panneau Signer à une action", () => {
  beforeEach(() => {
    parMail.mockClear();
    mockMatchMedia((q) => q.includes("min-width")); // ordinateur : fenêtre (pas de tiroir)
  });

  it("un bloc par signataire ; sans e-mail : « E-mail manquant », boutons inactifs", async () => {
    monter();
    act(() => void startSignature([lv(1, 1), lv(2, 1), lv(3, 2)]));
    const dlg = await screen.findByRole("dialog", { name: "Signer" });
    const claire = within(dlg).getByRole("region", { name: "Claire Fontaine" });
    expect(claire.textContent).toContain("claire@exemple.fr · 2 lettres");
    const didier = within(dlg).getByRole("region", { name: "Didier Martin" });
    expect(didier.textContent).toContain("E-mail manquant");
    expect((within(didier).getByRole("button", { name: "Signer sur place : Didier Martin" }) as HTMLButtonElement).disabled).toBe(true);
    expect((within(didier).getByRole("button", { name: "Envoyer par mail pour signature : Didier Martin" }) as HTMLButtonElement).disabled).toBe(true);
    expect(within(dlg).queryByRole("radio")).toBeNull();
    expect(within(dlg).queryByRole("checkbox")).toBeNull();
    expect(within(dlg).queryByRole("tab")).toBeNull();
  });

  it("« Par mail » : un toucher envoie tout de suite, à CE signataire, une seule fois même en double toucher", async () => {
    monter();
    act(() => void startSignature([lv(1, 1), lv(2, 1), lv(3, 2)]));
    const dlg = await screen.findByRole("dialog", { name: "Signer" });
    const bouton = within(dlg).getByRole("button", { name: "Envoyer par mail pour signature : Claire Fontaine" });
    fireEvent.click(bouton);
    fireEvent.click(bouton);
    await waitFor(() => expect(parMail).toHaveBeenCalledTimes(1));
    expect(parMail).toHaveBeenCalledWith([1, 2]);
    await new Promise((r) => setTimeout(r, 80));
    expect(parMail).toHaveBeenCalledTimes(1);
  });
});
