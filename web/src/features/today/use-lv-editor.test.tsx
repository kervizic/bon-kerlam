/**
 * Ouverture du bon sur réseau faible (13/12/2026) et règle des bons (0056, 11/12/2026) :
 * au-delà de 6 s, bon local « en attente » (rien créé côté serveur par l'appli), puis le bon du
 * serveur dès qu'il répond ; jamais de bon en plus.
 */
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const serveur = vi.hoisted(() => ({
  appels: 0,
  creations: 0,
  bon: null as null | { id: number; numero: string; statut: string; source: string },
  lent: false as boolean,
  horsLigne: false as boolean,
  enAttente: [] as Array<() => void>,
  patchs: [] as Array<{ id: unknown; patch: unknown }>,
}));

function ouvrirBon() {
  serveur.appels++;
  if (serveur.horsLigne) return Promise.reject(Object.assign(new TypeError("Failed to fetch"), {}));
  const repondre = () => {
    // Règle 0056 : le bon en cours existant, sinon UNE création.
    if (!serveur.bon) {
      serveur.creations++;
      serveur.bon = { id: 50, numero: "KER-03050", statut: "en_cours", source: "nouveau" };
    }
    return { ...serveur.bon, source: serveur.bon.source };
  };
  if (!serveur.lent) return Promise.resolve(repondre());
  return new Promise((r) => serveur.enAttente.push(() => r(repondre())));
}

vi.mock("@/lib/api/queries", () => ({
  loadData: async () => ({
    rpcOuvrirBon: () => ouvrirBon(),
    rpcPrefill: () => (serveur.lent || serveur.horsLigne ? new Promise(() => {}) : Promise.resolve({})),
    rpcDernieresHeures: () => (serveur.lent || serveur.horsLigne ? new Promise(() => {}) : Promise.resolve(null)),
    getLv: async () => null,
    createLv: async () => {
      throw new Error("createLv ne doit jamais être appelé pour un chauffeur");
    },
  }),
}));
vi.mock("@/lib/offline/sync", () => ({
  patchRemote: async (_t: string, id: unknown, patch: unknown) => void serveur.patchs.push({ id, patch }),
}));

import { useLvEditor } from "./use-lv-editor";

const ouvrir = () => renderHook(() => useLvEditor({ chauffeurId: 6, ownerEmail: "manu@kerlam.fr", request: {} }));

describe("ouverture du bon, réseau faible", () => {
  beforeEach(() => {
    Object.assign(serveur, { appels: 0, creations: 0, bon: null, lent: false, horsLigne: false, enAttente: [], patchs: [] });
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });
  afterEach(() => vi.useRealTimers());

  it("réseau normal : le bon du serveur, tout de suite", async () => {
    serveur.bon = { id: 42, numero: "KER-03025", statut: "en_cours", source: "en_cours" };
    const { result } = ouvrir();
    await waitFor(() => expect(result.current.lv?.id).toBe(42));
    expect(result.current.enAttente).toBe(false);
  });

  it("serveur qui ne répond pas : au bout de 6 s, bon local « en attente » ; puis le bon du serveur quand il répond ; aucun bon en plus", async () => {
    serveur.lent = true;
    serveur.bon = { id: 42, numero: "KER-03025", statut: "en_cours", source: "en_cours" };
    const { result } = ouvrir();
    await act(async () => void (await vi.advanceTimersByTimeAsync(5900)));
    expect(result.current.loading).toBe(true);
    await act(async () => void (await vi.advanceTimersByTimeAsync(1700))); // 6 s + 1,5 s de compléments
    expect(result.current.loading).toBe(false);
    expect(result.current.lv).toBeNull();
    expect(result.current.enAttente).toBe(true);
    // Le réseau répond enfin : le bon en cours connu du serveur est repris tel quel.
    await act(async () => serveur.enAttente.splice(0).forEach((f) => f()));
    await waitFor(() => expect(result.current.lv?.id).toBe(42));
    expect(result.current.enAttente).toBe(false);
    expect(result.current.draft.numero).toBe("KER-03025");
    expect(serveur.appels).toBe(1);
    expect(serveur.creations).toBe(0);
  });

  it("saisie pendant l'attente puis réponse : rattachée au MÊME bon, un seul bon au total", async () => {
    serveur.lent = true;
    const { result } = ouvrir();
    await act(async () => void (await vi.advanceTimersByTimeAsync(9000)));
    expect(result.current.enAttente).toBe(true);
    let saisie!: Promise<void>;
    act(() => void (saisie = result.current.save({ client_id: 7 } as never)));
    await waitFor(() => expect(serveur.enAttente.length).toBe(2)); // ouverture + rattachement
    await act(async () => serveur.enAttente.splice(0).forEach((f) => f()));
    await act(async () => void (await saisie));
    await waitFor(() => expect(result.current.lv?.id).toBe(50));
    expect(serveur.creations).toBe(1);
    expect(serveur.patchs.every((p) => p.id === 50)).toBe(true);
    expect(serveur.patchs.some((p) => (p.patch as { client_id?: number }).client_id === 7)).toBe(true);
  });

  it("hors ligne : bon local « en attente », rien créé côté serveur", async () => {
    serveur.horsLigne = true;
    const { result } = ouvrir();
    await act(async () => void (await vi.advanceTimersByTimeAsync(9000)));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.enAttente).toBe(true);
    expect(result.current.error).toBe(false);
    expect(serveur.creations).toBe(0);
  });
});
