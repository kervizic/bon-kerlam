// @vitest-environment node
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { PRODUCTION_NAMES, STORAGE, TEST_NAMES, USE_PRODUCTION_NAMES } from "./storage-keys";

const frontDir = fileURLToPath(new URL("../../../front/", import.meta.url));
const frontSources = [
  ...readdirSync(frontDir + "assets")
    .filter((f) => f.endsWith(".js") && !f.startsWith("config"))
    .map((f) => readFileSync(frontDir + "assets/" + f, "utf8")),
  readFileSync(frontDir + "sw.js", "utf8"),
  readFileSync(frontDir + "index.html", "utf8"),
].join("\n");

function leaves(tree: unknown): string[] {
  if (tree === null) return [];
  if (typeof tree === "string") return [tree];
  return Object.values(tree as Record<string, unknown>).flatMap(leaves);
}

describe("noms de stockage", () => {
  it("bascule (09/12/2026) : l'application utilise les noms définitifs de front/", () => {
    expect(USE_PRODUCTION_NAMES).toBe(true);
    expect(STORAGE).toBe(PRODUCTION_NAMES);
  });

  it("aucun nom de test ne coïncide avec un nom de la bêta (front/)", () => {
    const prod = new Set(leaves(PRODUCTION_NAMES));
    for (const name of leaves(TEST_NAMES)) {
      expect(prod.has(name)).toBe(false);
      expect(name.startsWith("bonr")).toBe(true);
    }
  });

  it("les noms définitifs repris de front/ existent bien dans front/ (sidebarOpen et lvEtats exceptés)", () => {
    const { sidebarOpen: _nouveau, lvEtats: _nouveau2, dernieresPages: _nouveau3, vueMemorisee: _nouveau4, journalConnexion: _nouveau5, sectionsRepliees: _nouveau8, scannerEssai: _nouveau9, ...local } = PRODUCTION_NAMES.local;
    // 0052 : cache des documents d'entreprise et de clients, nouveau (absent de front/).
    const { partagesCache: _nouveau6, partagesCacheDemo: _nouveau7, ...indexedDb } = PRODUCTION_NAMES.indexedDb;
    const names = leaves({ ...PRODUCTION_NAMES, local, indexedDb });
    for (const name of names) expect(frontSources, name).toMatch(new RegExp(`["\`]${name}`));
  });

  it("noms de test et définitifs ont la même forme (même arborescence de clés)", () => {
    expect(Object.keys(TEST_NAMES.local)).toEqual(Object.keys(PRODUCTION_NAMES.local));
    expect(Object.keys(TEST_NAMES.indexedDb)).toEqual(Object.keys(PRODUCTION_NAMES.indexedDb));
    expect(Object.keys(TEST_NAMES.session)).toEqual(Object.keys(PRODUCTION_NAMES.session));
  });
});
