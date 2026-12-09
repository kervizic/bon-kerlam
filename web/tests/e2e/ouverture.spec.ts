/** Page d'ouverture : Bon la première fois, puis la dernière page visitée (Manu 09/12/2026). */
import { expect, test } from "@playwright/test";
import { STORAGE } from "../../src/lib/storage-keys";

const CLE = STORAGE.local.dernieresPages;

test("stockage vide : Bon ; après Documents, la réouverture rouvre Documents", async ({ page }) => {
  await page.goto("?demo=1");
  await expect(page).toHaveURL(/#\/today$/);
  await page.goto("?demo=1#/mes-documents");
  await page.locator("[data-doc-id]").first().waitFor();
  await page.goto("about:blank");
  await page.goto("?demo=1");
  await expect(page).toHaveURL(/#\/mes-documents$/);
});

test("valeur invalide : Bon", async ({ page }) => {
  await page.addInitScript(([k]) => localStorage.setItem(k!, "{pas du json"), [CLE]);
  await page.goto("?demo=1");
  await expect(page).toHaveURL(/#\/today$/);
  await page.addInitScript(([k]) => localStorage.setItem(k!, JSON.stringify({ chauffeur: "inconnue" })), [CLE]);
  await page.goto("?demo=1");
  await expect(page).toHaveURL(/#\/today$/);
});

test("lien direct prioritaire sur la page mémorisée", async ({ page }) => {
  await page.addInitScript(([k]) => localStorage.setItem(k!, JSON.stringify({ chauffeur: "mes-documents" })), [CLE]);
  await page.goto("?demo=1#/mes-lv");
  await expect(page).toHaveURL(/#\/mes-lv$/);
  await expect(page.getByText("KER-03042").first()).toBeVisible();
});

test("bureau : tableau de bord par défaut, puis la dernière page du bureau", async ({ page }) => {
  await page.goto("?demo=1#/dashboard");
  await page.getByText("Camions actifs").waitFor();
  await page.goto("?demo=1");
  await expect(page).toHaveURL(/#\/dashboard$/);
  await page.goto("?demo=1#/planning");
  await page.getByRole("heading", { level: 1, name: "Planning" }).waitFor();
  await page.goto("about:blank");
  await page.goto("?demo=1");
  await expect(page).toHaveURL(/#\/planning$/);
});
