/** Contours au repos et au focus (sombre, 393 px). CT_DIR requis. Autonome (aussi joué sur l'ancienne version). */
import { test, type Page } from "@playwright/test";

const DIR = process.env.CT_DIR;
test.skip(!DIR, "captures à la demande (CT_DIR)");

async function nouvelle(page: Page) {
  await page.evaluate(() => {
    const idx = ((history.state as { idx?: number } | null)?.idx ?? 0) + 1;
    history.pushState({ usr: { nouvelle: true }, key: "cap", idx }, "", "#/today");
    window.dispatchEvent(new PopStateEvent("popstate", { state: history.state }));
  });
  await page.getByRole("article", { name: "Tour n°1" }).waitFor();
}

test("contours sombre", async ({ page, isMobile }) => {
  test.skip(!isMobile, "téléphone");
  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto("?demo=1&theme=sombre#/mes-lv");
  await page.getByText("KER-03042").first().waitFor();
  // 1. Barre de la Liste, champ actif.
  await page.getByRole("searchbox", { name: "Rechercher une lettre" }).click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${DIR}/1-liste-barre.png`, clip: { x: 0, y: 60, width: 393, height: 260 } });
  // 2. Bon : champ Client (combobox) actif.
  await nouvelle(page);
  const client = page.getByRole("combobox").first();
  await client.scrollIntoViewIfNeeded();
  await client.click();
  await page.waitForTimeout(400);
  const b = (await client.boundingBox())!;
  await page.keyboard.press("Escape");
  await page.screenshot({ path: `${DIR}/2-bon-champ.png`, clip: { x: 0, y: Math.max(0, b.y - 120), width: 393, height: 260 } });
  await client.click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${DIR}/2-bon-champ.png`, clip: { x: 0, y: Math.max(0, b.y - 120), width: 393, height: 260 } });
  await page.keyboard.press("Escape");
  // 3. Panneau « Chargement - tour 1 » : recherche active, « Ici » / « Près de moi ».
  await page.getByRole("article", { name: "Tour n°1" }).getByRole("button", { name: /Lieu de chargement/ }).click();
  const fen = page.getByRole("dialog", { name: /^Chargement - tour n°1/ });
  await fen.waitFor();
  await page.waitForTimeout(600);
  await fen.getByRole("searchbox", { name: "Rechercher un lieu" }).click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${DIR}/3-panneau-chargement.png` });
});
