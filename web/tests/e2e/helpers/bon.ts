/** Onglet Bon en démo (chauffeur) : ouvrir le bon et changer son client (fiche dépliée sur téléphone). */
import { expect, type Page } from "@playwright/test";

/** Ouvre l'onglet Bon (bon de démo : client Travaux Publics Chantereine). */
export async function ouvrirBon(page: Page, demo = "?demo=1&role=chauffeur") {
  await page.goto(`${demo}#/today`);
  await page.getByRole("heading", { name: "Informations" }).waitFor();
  await deplierFiche(page);
  await expect(page.locator("#f_client_search")).toHaveValue(/Chantereine/);
}
/** Téléphone : la fiche du bon est résumée ; « Modifier » l'ouvre. */
export async function deplierFiche(page: Page) {
  const champ = page.locator("#f_client_search");
  const modifier = page.locator('[aria-controls="fiche-contenu"][aria-expanded="false"]');
  // La fiche peut se replier une fois les tours chargés : on la rouvre jusqu'à voir le champ.
  await expect(async () => {
    if (await modifier.count()) await modifier.click();
    await expect(champ).toBeVisible({ timeout: 1500 });
  }).toPass({ timeout: 15_000 });
}
export async function changerClient(page: Page, texte: string) {
  await deplierFiche(page);
  const client = page.locator("#f_client_search");
  await client.click();
  await client.fill(texte);
  await page.getByRole("option", { name: new RegExp(texte, "i") }).first().click();
  await expect(client).toHaveValue(new RegExp(texte, "i"));
}
