/**
 * Blocage Face ID (Manu 09/12/2026 : « je clique sur connexion avec Face ID, rien ne se passe ») :
 * une mise à jour annoncée PENDANT la demande Face ID ne doit jamais être appliquée tant que la
 * connexion est en cours ; Face ID a une limite de temps avec un message ; une mise à jour déjà
 * en attente est appliquée avant toute connexion.
 */
import { expect, test } from "@playwright/test";

const majAppliquees = (page: import("@playwright/test").Page) => page.evaluate(() => (window as Window & { __majAppliquee?: number }).__majAppliquee ?? 0);

test("mise à jour annoncée pendant Face ID : jamais appliquée tant que la connexion est en cours", async ({ page }) => {
  await page.goto("?demo=1&screen=connexion&faceid=attente&maj=1500&faceidDelai=6000");
  const bouton = page.getByRole("button", { name: "Se connecter avec Face ID" });
  await bouton.click();
  await page.waitForTimeout(3500); // la mise à jour arrive à 1,5 s, Face ID est encore ouvert
  expect(await majAppliquees(page)).toBe(0);
  // Limite de temps : bouton réactivé et message court, puis la mise à jour passe.
  await expect(page.getByText("Face ID n'a pas répondu. Réessayez.")).toBeVisible({ timeout: 6000 });
  await expect(bouton).toBeEnabled();
  await expect.poll(() => majAppliquees(page), { timeout: 8000 }).toBe(1);
});

test("mise à jour déjà en attente : appliquée avant toute connexion", async ({ page }) => {
  await page.goto("?demo=1&screen=connexion&faceid=attente&maj=0");
  await expect.poll(() => majAppliquees(page), { timeout: 3000 }).toBe(1);
});
