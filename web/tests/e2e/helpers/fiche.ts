import { expect, type Page } from "@playwright/test";

/** Bouton de divulgation de la fiche du bon (absent sur ordinateur : fiche toujours dépliée). */
export const boutonFiche = (page: Page) =>
  page.getByRole("region", { name: "En-tête de la lettre" }).getByRole("button", { name: /^(Modifier|Détails|Replier)$/ });

/** Déplie la fiche du bon si elle est repliée (mobile, piste D) ; sans effet sur ordinateur. */
export async function ouvrirFiche(page: Page) {
  const btn = boutonFiche(page);
  if ((await btn.count()) === 0) return;
  if ((await btn.getAttribute("aria-expanded")) === "false") await btn.click();
  await expect(btn).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator("#fiche-contenu")).toBeVisible();
}

/** « Signer » : section « Fin du bon » en fin de page (Manu 08/12/2026), même sans tour. */
export async function signerLeBon(page: Page) {
  await page.getByRole("region", { name: "Fin du bon" }).getByRole("button", { name: "Signer" }).click();
}
