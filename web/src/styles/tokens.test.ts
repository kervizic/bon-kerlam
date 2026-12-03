// @vitest-environment node
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { contrastRatio } from "@/lib/contrast";

/* Garde-fou de la charte : lit tokens.css, résout les variables du thème clair et
 * du thème sombre, et vérifie les contrastes WCAG AA. Le nom de chaque test porte
 * le ratio mesuré (visible avec `vitest --reporter=verbose`). Remplace pour web/
 * le contrôle CI « pas de texte blanc sur l'orange » de front/. */

const css = readFileSync(fileURLToPath(new URL("./tokens.css", import.meta.url)), "utf8");

function block(source: string, start: string, end: string): string {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from + start.length);
  if (from < 0 || to < 0) throw new Error(`Bloc introuvable : ${start}`);
  return source.slice(from + start.length, to);
}

function declarations(source: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of source.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)) out[m[1]!] = m[2]!.trim();
  return out;
}

const rootBody = block(css, ":root {", "\n}\n");
const lightDecl = declarations(rootBody.slice(0, rootBody.indexOf("@variant dark")));
const darkDecl = { ...lightDecl, ...declarations(block(rootBody, "@variant dark {", "}")) };

function resolve(vars: Record<string, string>, name: string, depth = 0): string {
  const raw = vars[name];
  if (raw === undefined) throw new Error(`Token absent : ${name}`);
  const ref = /^var\((--[a-z0-9-]+)\)$/.exec(raw);
  if (ref) {
    if (depth > 5) throw new Error(`Boucle de variables : ${name}`);
    return resolve(vars, ref[1]!, depth + 1);
  }
  return raw;
}

const TEXT = 4.5;
const NON_TEXT = 3;

/** [premier plan, fond, seuil] */
const PAIRS: Array<[string, string, number]> = [
  ["--foreground", "--background", TEXT],
  ["--card-foreground", "--card", TEXT],
  ["--popover-foreground", "--popover", TEXT],
  ["--muted-foreground", "--background", TEXT],
  ["--muted-foreground", "--card", TEXT],
  ["--muted-foreground", "--muted", TEXT],
  ["--brand-foreground", "--brand", TEXT],
  ["--brand-foreground", "--brand-strong", TEXT],
  ["--brand-text", "--background", TEXT],
  ["--brand-text", "--card", TEXT],
  ["--brand-text", "--sidebar", TEXT],
  ["--brand-text", "--brand-subtle", TEXT],
  ["--sidebar-foreground", "--sidebar", TEXT],
  ["--sidebar-foreground", "--sidebar-accent", TEXT],
  ["--secondary-foreground", "--secondary", TEXT],
  ["--destructive", "--card", TEXT],
  ["--destructive", "--background", TEXT],
  ["--info", "--card", TEXT],
  ["--status-ok", "--status-ok-bg", TEXT],
  ["--status-ok", "--card", TEXT],
  ["--status-soon", "--status-soon-bg", TEXT],
  ["--status-soon", "--card", TEXT],
  ["--status-expired", "--status-expired-bg", TEXT],
  ["--status-expired", "--card", TEXT],
  ["--ring", "--background", NON_TEXT],
  ["--ring", "--card", NON_TEXT],
];

describe.each([
  ["clair", lightDecl],
  ["sombre", darkDecl],
] as const)("contrastes du thème %s", (_theme, vars) => {
  for (const [fg, bg, min] of PAIRS) {
    const ratio = contrastRatio(resolve(vars, fg), resolve(vars, bg));
    it(`${fg} sur ${bg} : ${ratio.toFixed(2)}:1 (≥ ${min})`, () => {
      expect(ratio).toBeGreaterThanOrEqual(min);
    });
  }
});

describe("charte", () => {
  it("logo : KER #808080 et LAM #FD8008, identiques dans les deux thèmes", () => {
    expect(resolve(lightDecl, "--ker").toLowerCase()).toBe("#808080");
    expect(resolve(lightDecl, "--lam").toLowerCase()).toBe("#fd8008");
    expect(darkDecl["--ker"]).toBe(lightDecl["--ker"]);
    expect(darkDecl["--lam"]).toBe(lightDecl["--lam"]);
  });

  it("le texte sur l'orange de marque n'est jamais blanc", () => {
    for (const vars of [lightDecl, darkDecl]) {
      expect(resolve(vars, "--brand-foreground").toLowerCase()).not.toMatch(/^#(fff|ffffff)$/);
      expect(resolve(vars, "--primary-foreground").toLowerCase()).not.toMatch(/^#(fff|ffffff)$/);
    }
  });
});

describe("index.css (fichier réécrit par le CLI shadcn à chaque ajout)", () => {
  const indexCss = readFileSync(fileURLToPath(new URL("../index.css", import.meta.url)), "utf8");
  it("aucune variante sombre basée sur la classe .dark (le thème passe par data-theme)", () => {
    expect(indexCss).not.toMatch(/@custom-variant\s+dark/);
    expect(indexCss).not.toMatch(/\.dark\b/);
  });
});
