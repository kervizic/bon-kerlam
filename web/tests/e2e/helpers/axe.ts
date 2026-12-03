import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

/**
 * axe WCAG 2.1 A/AA. Exceptions ciblées, documentées :
 * - logo KERLAM : WCAG 1.4.3 exempte les logotypes (couleurs imposées par la charte) ;
 * - règle `list` sur le <ul> du menu latéral @fluid (calques de survol en <div>,
 *   composant du registre non modifié, décision Manu) ;
 * - règle `nested-interactive` sur les options du RadioGroup @fluid (role="radio"
 *   contenant un élément tabindex=-1 : défaut du composant du registre, non
 *   modifié ; la navigation clavier et la lecture restent correctes, vérifiées en e2e).
 */
export async function expectNoAxeViolations(page: Page) {
  const { violations: all } = await new AxeBuilder({ page } as unknown as ConstructorParameters<typeof AxeBuilder>[0])
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .exclude("[data-logo]")
    .analyze();
  const violations = all
    .map((v) => ({
      ...v,
      nodes:
        v.id === "list"
          ? v.nodes.filter((n) => !n.html.includes('data-sidebar="menu"'))
          : v.id === "nested-interactive"
            ? v.nodes.filter((n) => !n.html.includes('role="radio"'))
            : v.nodes,
    }))
    .filter((v) => v.nodes.length > 0);
  expect(
    violations.map((v) => `${v.id}: ${v.nodes.map((n) => `${n.target.join(" ")} ${n.failureSummary ?? ""}`).join(" | ")}`),
  ).toEqual([]);
}
