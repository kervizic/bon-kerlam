import type { Locator, Page } from "@playwright/test";

/**
 * Glisse une ligne vers la gauche. Chromium : vrais événements tactiles (CDP
 * Input.dispatchTouchEvent). WebKit (pas de CDP) : pointeur souris, même chemin
 * de code côté appli (événements pointer de motion).
 */
export async function glisserAGauche(page: Page, row: Locator, distance = 200) {
  const box = (await row.boundingBox())!;
  const y = box.y + box.height / 2;
  const x0 = box.x + box.width * 0.75;
  if (page.context().browser()?.browserType().name() === "chromium") {
    const cdp = await page.context().newCDPSession(page);
    const pt = (x: number) => [{ x, y, id: 1, radiusX: 4, radiusY: 4, force: 1 }];
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: pt(x0) });
    for (let i = 1; i <= 12; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: pt(x0 - (distance * i) / 12) });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await cdp.detach();
  } else {
    await page.mouse.move(x0, y);
    await page.mouse.down();
    await page.mouse.move(x0 - distance, y, { steps: 12 });
    await page.mouse.up();
  }
  await page.waitForTimeout(450);
}

/**
 * Active un bouton comme un lecteur d'écran ou un clavier (focus puis Entrée) : marche pour
 * les actions masquées à l'œil (sr-only) des lignes à glisser comme pour les icônes au survol.
 */
export async function activerSansGeste(bouton: Locator) {
  await bouton.focus();
  await bouton.press("Enter");
}
