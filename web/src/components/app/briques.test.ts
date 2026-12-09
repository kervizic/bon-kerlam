// @vitest-environment node
/**
 * Garde des briques partagées (Manu 09/12/2026 : « que lorsqu'on modifie un, ça modifie le
 * reste »). Les écrans (features/, app/) n'ont pas le droit de recréer localement une
 * action en icône, une action en texte, un retour, un panneau du bas ni un en-tête de
 * section : ils passent par src/components/app. Liste blanche commentée ci-dessous.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(__dirname, "..", "..");
const ECRANS = ["features", "app"].map((d) => join(SRC, d));

function fichiers(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return n === "viewer" ? [] : fichiers(p); // visionneuse : ses propres boutons
    return /\.tsx$/.test(n) && !/\.test\.tsx$/.test(n) ? [p] : [];
  });
}
const sources = ECRANS.flatMap(fichiers).map((p) => ({ p: relative(SRC, p), s: readFileSync(p, "utf8") }));
const balisesButton = (s: string) => s.match(/<Button\b[^>]*?>/gs) ?? [];

describe("briques partagées : pas de variante locale dans les écrans", () => {
  it("action en icône : uniquement IconAction (pas de Button size=\"icon\")", () => {
    const fautifs = sources.filter(({ s }) => balisesButton(s).some((b) => /size="icon"/.test(b))).map(({ p }) => p);
    expect(fautifs).toEqual([]);
  });

  it("action en texte et retour : TextAction / AddTextButton / BackAction (pas de Button variant=\"ghost\")", () => {
    const fautifs = sources.filter(({ s }) => balisesButton(s).some((b) => /variant="ghost"/.test(b))).map(({ p }) => p);
    expect(fautifs).toEqual([]);
  });

  it("orange d'action jamais écrit en dur dans un écran", () => {
    // Exception : l'anneau du motif CHOISI dans l'annulation (état sélectionné, pas une action).
    const permis = new Set(["features/mes-lv/annulation-sheet.tsx"]);
    const fautifs = sources.filter(({ p, s }) => !permis.has(p) && s.includes("--brand-outline")).map(({ p }) => p);
    expect(fautifs).toEqual([]);
  });

  it("panneau du bas : uniquement Sheet (components/app), jamais le tiroir du registre", () => {
    const fautifs = sources.filter(({ s }) => /from "@\/components\/ui\/drawer"/.test(s)).map(({ p }) => p);
    expect(fautifs).toEqual([]);
  });

  it("en-tête de section : SectionHeader ; titres de carte ou d'écran existants seulement", () => {
    // Titres qui ne sont pas des en-têtes de section d'écran (cartes de Réglages, tableau de
    // bord, étapes de connexion, fusion, installation, « Quel document ? » et titre d'un
    // document dans la fiche bureau). Tout NOUVEL usage doit passer par SectionHeader.
    const permis = new Set([
      "features/settings/settings-page.tsx",
      "features/settings/reglages-bureau.tsx",
      "features/install/install-button.tsx",
      "features/bureau/dashboard-planning.tsx",
      "features/bureau/fusion.tsx",
      "features/auth/login-screen.tsx",
      "features/documents/documents-page.tsx",
    ]);
    const fautifs = sources.filter(({ p, s }) => !permis.has(p) && s.includes("TYPO.titreSection")).map(({ p }) => p);
    expect(fautifs).toEqual([]);
  });
});
