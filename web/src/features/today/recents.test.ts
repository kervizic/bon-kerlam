import { describe, expect, it } from "vitest";
import { STORAGE } from "@/lib/storage-keys";
import { getRecents, orderWithRecents, pushRecent, recentsKey } from "./recents";

describe("récents des listes (front/ combobox.js)", () => {
  it("clé par entité et chauffeur, 5 max, le plus récent en tête, sans doublon", () => {
    const k = recentsKey("client", 7);
    expect(k).toBe(`${STORAGE.local.recentsPrefix}_client_7`);
    expect(recentsKey("camion", null)).toMatch(/_camion_anon$/);
    for (const v of ["1", "2", "3", "4", "5", "6", "3"]) pushRecent(k, v);
    expect(getRecents(k)).toEqual(["3", "6", "5", "4", "2"]);
  });
  it("récents d'abord puis ordre alphabétique français", () => {
    const opts = [{ value: "a", label: "Zèbre" }, { value: "b", label: "Été" }, { value: "c", label: "Abri" }];
    expect(orderWithRecents(opts, ["a"]).map((o) => o.label)).toEqual(["Zèbre", "Abri", "Été"]);
  });
});
