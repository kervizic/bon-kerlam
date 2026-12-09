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
const ECRANS = ["features", "app", "partage"].map((d) => join(SRC, d));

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

/**
 * Uniformisation VISIBLE (Manu 09/12/2026 : « que l'on retrouve les mêmes styles partout !!
 * et pas 50 différents ! ») : UNE variante par rôle. Chaque règle nomme la brique unique.
 */
describe("une seule variante par rôle (uniformisation visible)", () => {
  const fautifs = (re: RegExp, permis: string[] = []) => sources.filter(({ p, s }) => !permis.includes(p) && re.test(s)).map(({ p }) => p);

  it("boutons : principal = BrandButton, secondaire = SecondaryButton, texte = TextAction ; jamais le Button du registre dans un écran", () => {
    expect(fautifs(/from "@\/components\/ui\/button"/)).toEqual([]);
  });

  it("action en texte : icône DEVANT, toujours (icon=), jamais d'icône après le texte", () => {
    const sans = sources.filter(({ s }) => (s.match(/<TextAction\b[^>]*?>/gs) ?? []).some((t) => !/\bicon=/.test(t))).map(({ p }) => p);
    expect(sans).toEqual([]);
    expect(fautifs(/trailingIcon=/)).toEqual([]);
  });

  it("étiquette d'état : Etiquette, plus de pastille (fond arrondi) ni de Badge du registre", () => {
    expect(fautifs(/components\/ui\/badge/)).toEqual([]);
    expect(fautifs(/rounded-full[^"`]*\bpx-2/)).toEqual([]);
  });

  it("carte / ligne : rounded-xl, bord simple ; ni carte en rounded-lg / rounded-2xl, ni barre de couleur sur un côté, ni marge intérieure en p-5", () => {
    expect(fautifs(/rounded-lg border\b|rounded-2xl|border-l-4|md:p-5/)).toEqual([]);
  });

  it("recherche de liste : ListSearch dans ListToolbar (toujours visible) ; plus de loupe repliable", () => {
    expect(fautifs(/collapsible-search|useCollapsibleSearch/)).toEqual([]);
  });

  it("pages : même espacement vertical entre les blocs (gap-4)", () => {
    // Écrans centrés hors coquille (erreur de configuration, accès refusé) : leur propre mise en page.
    const permis = ["features/auth/config-error-screen.tsx", "features/auth/unauthorized-screen.tsx"];
    expect(fautifs(/mx-auto[^"`]*flex-col[^"`]*gap-(?!4\b)\d/, permis)).toEqual([]);
  });

  it("liste déroulante : apparence du champ (aucun rendu natif du navigateur)", () => {
    const css = readFileSync(join(SRC, "styles", "brand.css"), "utf8");
    expect(css).toMatch(/select \{[^}]*appearance: none;[^}]*background-image: var\(--chevron-champ\)/s);
  });

  it("contours : un seul style au repos et un seul focus pour les champs encadrés et les boutons secondaires", () => {
    const css = readFileSync(join(SRC, "styles", "brand.css"), "utf8");
    expect(css).toMatch(/:is\(\.champ, input\[data-slot="input"\], textarea\[data-slot="textarea"\]\):focus[^{]*\{[^}]*border-color: var\(--champ-focus\);[^}]*box-shadow: 0 0 0 1px var\(--champ-focus\)/s);
    expect(css).toMatch(/\.btn-secondaire > span:first-child \{[^}]*var\(--champ-bord\)/s);
    expect(css).toMatch(/\.barre-recherche:has\(input\[type="search"\]:focus\)/);
    const champ = readFileSync(join(SRC, "components", "app", "form-field.tsx"), "utf8");
    const natif = champ.slice(champ.indexOf("export const nativeControlClass"), champ.indexOf("export function FormField"));
    expect(natif).toContain('"champ ');
    expect(natif).not.toMatch(/focus:border|focus-visible:ring|focus:ring/);
    // Aucun écran ne redéfinit le contour de focus d'un champ.
    expect(fautifs(/focus:border-|focus:ring-/)).toEqual([]);
    // Tout champ de saisie d'un écran passe par la brique (nativeControlClass), sauf cases,
    // fichiers et la recherche fondue dans la barre d'outils.
    const hors = sources.flatMap(({ p, s }) =>
      [...s.matchAll(/<(input|textarea|select)\b([^>]*?)\/?>/gs)]
        .filter((m) => !/type="(checkbox|radio|file|hidden)"|type=\{[^}]*"(radio|checkbox)"/.test(m[2]!) && !/nativeControlClass/.test(m[2]!))
        .map(() => p),
    );
    expect(hors).toEqual([]);
  });
});
