import { describe, expect, it } from "vitest";
import { plusUtilises, type UsageHabituel } from "./usages";

const u = (client_id: number, type: UsageHabituel["type"], ref_id: number, nb_chauffeur: number, nb_tous: number): UsageHabituel => ({ client_id, type, ref_id, nb_chauffeur, nb_tous });

describe("les plus utilisés, mutualisés par client", () => {
  const usages = [
    u(1, "dechargement", 10, 3, 3), u(1, "dechargement", 11, 0, 9), u(1, "dechargement", 12, 1, 1),
    u(2, "dechargement", 20, 7, 7),
    u(1, "client", 1, 4, 13), u(2, "client", 2, 7, 7), u(3, "client", 3, 0, 5),
  ];
  it("client choisi : le chauffeur d'abord, puis les collègues pour ce client", () => {
    expect(plusUtilises(usages, "dechargement", 1)).toEqual(["10", "12", "11"]);
  });
  it("remplaçant sans historique : ceux du titulaire pour ce client", () => {
    expect(plusUtilises([u(1, "dechargement", 11, 0, 9), u(1, "dechargement", 10, 0, 3)], "dechargement", 1)).toEqual(["11", "10"]);
  });
  it("sans client ou sans historique pour lui : ses plus utilisés tous clients", () => {
    expect(plusUtilises(usages, "dechargement", null)).toEqual(["20", "10", "12"]);
    expect(plusUtilises(usages, "dechargement", 99)).toEqual(["20", "10", "12"]);
  });
  it("clients : les plus utilisés par le chauffeur ; au plus 5", () => {
    expect(plusUtilises(usages, "client", null)).toEqual(["2", "1"]);
    const beaucoup = Array.from({ length: 8 }, (_, i) => u(1, "contact", i, 8 - i, 8 - i));
    expect(plusUtilises(beaucoup, "contact", 1)).toHaveLength(5);
  });
});
