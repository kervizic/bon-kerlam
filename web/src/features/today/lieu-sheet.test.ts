// @vitest-environment node
import { describe, expect, it } from "vitest";
import type { Site } from "@/lib/api/types";
import { formatDistance, groupSites, haversine } from "./lieu-sheet";

describe("distances (front/)", () => {
  it("haversine (R = 6 371 000 m) et format « m » / « km »", () => {
    const paris = { lat: 48.8566, lon: 2.3522 };
    const claye = { lat: 48.946, lon: 2.687 };
    const d = haversine(paris, claye);
    expect(d).toBeGreaterThan(26_000);
    expect(d).toBeLessThan(27_000);
    expect(formatDistance(850.4)).toBe("850 m");
    expect(formatDistance(26_412)).toBe("26.4 km");
    expect(haversine(paris, paris)).toBe(0);
  });
});

describe("groupSites (sites groupés par société)", () => {
  const site = (id: number, nom: string, societe_id: number | null, extra: Partial<Site> = {}): Site =>
    ({ id, nom, adresse: null, lat: null, lon: null, type: null, portee: "commun", client_id: null, societe_id, statut: "actif", derniere_utilisation: null, ...extra }) as Site;
  const socs = [
    { id: 1, nom: "Cemex", actif: true },
    { id: 2, nom: "RFM", actif: true },
    { id: 3, nom: "Fermée", actif: false },
  ];
  it("une société à plusieurs adresses = un groupe ; une seule adresse = choix direct ; tri alphabétique", () => {
    const g = groupSites([site(1, "Cemex Ivry", 1), site(2, "Cemex Nanterre", 1), site(3, "RFM Bondy", 2), site(4, "Dépôt", null)], socs, null);
    expect(g.map((x) => [x.societe?.nom ?? x.sites[0]!.nom, x.sites.length])).toEqual([
      ["Cemex", 2],
      ["Dépôt", 1],
      ["RFM", 1],
    ]);
  });
  it("sites terminés, fusionnés ou de société inactive exclus", () => {
    const g = groupSites([site(1, "A", null, { statut: "termine" }), site(2, "B", null, { merged_into_id: 9 }), site(3, "C", 3), site(4, "D", null)], socs, null);
    expect(g.map((x) => x.sites[0]!.nom)).toEqual(["D"]);
  });
});
