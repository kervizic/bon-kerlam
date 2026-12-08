import { expect, test, type Page } from "@playwright/test";
import { expectNoAxeViolations } from "./helpers/axe";

/**
 * Incident bêta du 08/12/2026 (KER-03016) : après un envoi en signature par
 * e-mail, la lettre restait modifiable et « Signer » restait proposé. La version
 * React doit : relire la lettre, la passer en lecture seule, afficher l'état
 * « Envoyée en signature », empêcher un second envoi, l'exclure de la sélection
 * groupée et ouvrir un bon neuf ensuite.
 */
async function envoyerDepuisAujourdhui(page: Page) {
  await page.goto("?demo=1#/mes-lv");
  await page.getByRole("button", { name: "Nouvelle lettre de voiture" }).click();
  await page.getByRole("heading", { level: 1, name: "Bon", exact: true }).locator("xpath=following-sibling::*[1]").filter({ hasText: /KER-/ }).waitFor();
  const numero = (await page.getByRole("heading", { level: 1, name: "Bon", exact: true }).locator("xpath=following-sibling::*[1]").textContent()) ?? "";
  await page.getByRole("button", { name: "Ajouter un tour" }).click();
  await page.getByRole("article", { name: "Tour n°1" }).waitFor();
  await page.getByRole("group", { name: "Fin du bon" }).getByRole("button", { name: "Signer" }).click();
  const sheet = page.getByRole("dialog", { name: "Signer" });
  await sheet.getByRole("tab", { name: "Par mail" }).click();
  await sheet.getByRole("checkbox").first().check();
  // Double toucher : un seul envoi.
  const envoyer = sheet.getByRole("button", { name: "Envoyer par mail" });
  await envoyer.dblclick();
  return numero;
}

test.describe("Envoi en signature par e-mail (incident bêta du 08/12/2026)", () => {
  test("Aujourd'hui : relue, lecture seule, état « Envoyée », plus de Terminer / Signer", async ({ page }) => {
    const numero = await envoyerDepuisAujourdhui(page);
    await expect(page.getByText(/1 lot envoyé/).first()).toBeVisible();
    await page.waitForTimeout(800); // un second envoi aurait produit un second message
    await expect(page.getByText(/1 lot envoyé/)).toHaveCount(1);
    const etat = page.getByRole("status").filter({ hasText: "Envoyée en signature" });
    await expect(etat).toBeVisible();
    await expect(etat).toContainText(/le \d{2}\/\d{2} à \d{2}:\d{2}/);
    // Manu 08/12/2026 : à la place de « Terminer » / « Signer », même largeur : « Terminer » + « Relancer ou annuler ».
    const fin = page.getByRole("group", { name: "Fin du bon" });
    await expect(fin.getByRole("button", { name: "Signer" })).toHaveCount(0);
    await expect(fin.getByRole("button", { name: /^Terminer/ })).toBeVisible();
    const tb = (await fin.getByRole("button", { name: /^Terminer/ }).boundingBox())!;
    const rb = (await fin.getByRole("button", { name: "Relancer ou annuler" }).boundingBox())!;
    expect(Math.abs(tb.width - rb.width)).toBeLessThanOrEqual(1);
    expect(tb.x).toBeLessThan(rb.x);
    await expect(page.getByRole("button", { name: "Ajouter un tour" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Supprimer le tour/ })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Ajouter une prestation" })).toHaveCount(0);
    await expect(page.getByRole("article", { name: "Tour n°1" }).getByLabel("Quantité de la ligne 1")).toBeDisabled();
    await expectNoAxeViolations(page);
    // Actions existantes : relancer / annuler et recommencer (feuille dédiée).
    await fin.getByRole("button", { name: "Relancer ou annuler" }).click();
    await expect(page.getByRole("dialog", { name: "Signature déjà en cours" })).toBeVisible();
    await page.keyboard.press("Escape");
    // Mes lettres : pas de sélection pour signer ; Aujourd'hui : bon neuf.
    await page.evaluate(() => (window.location.hash = "#/mes-lv"));
    const ligne = page.getByRole("list", { name: "Lettres à signer" }).getByRole("listitem").filter({ hasText: numero });
    await expect(ligne.getByRole("checkbox")).toHaveCount(0);
    await page.evaluate(() => (window.location.hash = "#/today"));
    const sousTitre = page.getByRole("heading", { level: 1, name: "Bon", exact: true }).locator("xpath=following-sibling::*[1]");
    await expect(sousTitre).toHaveText(/^KER-\d+$/);
    await expect(sousTitre).not.toHaveText(numero);
    // Revenir sur la lettre envoyée : toujours en lecture seule, pas de second envoi.
    await page.evaluate(() => (window.location.hash = "#/mes-lv"));
    await ligne.getByRole("button", { name: new RegExp(`^${numero}`) }).click();
    await expect(page.getByRole("status").filter({ hasText: "Envoyée en signature" })).toBeVisible();
    await expect(page.getByRole("group", { name: "Fin du bon" }).getByRole("button", { name: "Signer" })).toHaveCount(0);
    const details = page.getByRole("region", { name: "En-tête de la lettre" }).getByRole("button", { name: "Détails" });
    if (await details.count()) await details.click();
    await expect(page.locator("#f-date")).toBeDisabled();
  });

  test("Mes lettres : signature groupée par e-mail, puis lettres exclues de la sélection", async ({ page }) => {
    await page.goto("?demo=1#/mes-lv");
    const liste = page.getByRole("list", { name: "Lettres à signer" });
    const ligne = liste.getByRole("listitem").filter({ hasText: "KER-03042" });
    await ligne.getByRole("checkbox").click();
    await page.getByRole("region", { name: "Sélection" }).getByRole("button", { name: "Signer" }).click();
    const sheet = page.getByRole("dialog", { name: "Signer" });
    await sheet.getByRole("tab", { name: "Par mail" }).click();
    await sheet.getByRole("checkbox").first().check();
    await sheet.getByRole("button", { name: "Envoyer par mail" }).dblclick();
    await expect(page.getByText(/1 lot envoyé/).first()).toBeVisible();
    await page.waitForTimeout(800); // un second envoi aurait produit un second message
    await expect(page.getByText(/1 lot envoyé/)).toHaveCount(1);
    await expect(ligne.getByRole("checkbox")).toHaveCount(0);
    await expect(ligne).toContainText(/Envoyée|En attente/);
  });

  test("« Annuler la demande » : le bon redevient modifiable (Manu : signature plantée)", async ({ page }) => {
    await envoyerDepuisAujourdhui(page);
    await expect(page.getByRole("status").filter({ hasText: "Envoyée en signature" })).toBeVisible();
    await page.getByRole("group", { name: "Fin du bon" }).getByRole("button", { name: "Relancer ou annuler" }).click();
    await page.getByRole("dialog", { name: "Signature déjà en cours" }).getByRole("button", { name: "Annuler la demande" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Annuler la demande" }).click();
    await expect(page.getByText(/Demande annulée : le bon est revenu « à signer »/)).toBeVisible();
    await expect(page.getByRole("status").filter({ hasText: "Envoyée en signature" })).toHaveCount(0);
    // Revenu « à signer » : Rouvrir pour corriger, puis modifiable.
    await page.getByRole("group", { name: "Fin du bon" }).getByRole("button", { name: "Rouvrir pour corriger" }).click();
    await expect(page.getByRole("article", { name: "Tour n°1" }).getByLabel("Quantité de la ligne 1")).toBeEnabled();
  });

  test("bon envoyé : « Terminer » ouvre le bon suivant sans rien modifier", async ({ page }) => {
    const numero = await envoyerDepuisAujourdhui(page);
    await page.getByRole("status").filter({ hasText: "Envoyée en signature" }).waitFor();
    await page.getByRole("group", { name: "Fin du bon" }).getByRole("button", { name: /^Terminer/ }).click();
    const sousTitre = page.getByRole("heading", { level: 1, name: "Bon", exact: true }).locator("xpath=following-sibling::*[1]");
    await expect(sousTitre).toHaveText(/^KER-\d+$/);
    await expect(sousTitre).not.toHaveText(numero);
    await page.evaluate(() => (window.location.hash = "#/mes-lv"));
    await expect(page.getByRole("list", { name: "Lettres à signer" }).getByRole("listitem").filter({ hasText: numero })).toContainText(/En attente du client|Envoyée/);
  });
});

