import { QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeAll, describe, expect, it } from "vitest";
import { createQueryClient, useCamionsQuery, useProfilQuery } from "./queries";

describe("requêtes TanStack Query (mode démo)", () => {
  beforeAll(() => window.history.replaceState(null, "", "/react/?demo=1"));
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={createQueryClient()}>{children}</QueryClientProvider>
  );

  it("profil démo (rôles bureau + chauffeur)", async () => {
    const { result } = renderHook(() => useProfilQuery(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.roles).toEqual(["bureau", "chauffeur"]);
  });

  it("liste des camions démo non vide", async () => {
    const { result } = renderHook(() => useCamionsQuery(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.length).toBeGreaterThan(0);
  });
});
