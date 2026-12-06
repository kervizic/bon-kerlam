import { describe, expect, it } from "vitest";
import { translateLabel } from "./registry-labels-fr";

describe("translateLabel", () => {
  it("traduit les noms anglais du registre", () => {
    expect(translateLabel("Clear")).toBe("Effacer");
    expect(translateLabel("Open")).toBe("Ouvrir la liste");
    expect(translateLabel("Remove Sable")).toBe("Retirer Sable");
    expect(translateLabel("Effacer")).toBeNull();
  });
});
