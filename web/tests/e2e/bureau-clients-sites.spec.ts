import { expect, test } from "@playwright/test";
import { activerSansGeste } from "./helpers/glisser";
import { expectNoAxeViolations } from "./helpers/axe";

test.describe("bureau : clients et sites (mode démo)", () => {
  test("Clients : fiche avec adresses et contacts signataires, axe", async ({ page }) => {
    await page.goto("?demo=1#/clients");
    // Titre de page réservé aux lecteurs d'écran (Manu 10/12/2026).
    await expect(page.getByRole("heading", { level: 1, name: "Clients" })).toBeAttached();
    await page.locator("#section-clients").getByRole("button", { name: /^Ouvrir / }).first().click();
    const sheet = page.getByRole("dialog");
    await expect(sheet.getByRole("heading", { name: "Contacts signataires" })).toBeVisible();
    await expect(sheet.getByText("Signe les lettres de voiture.")).toBeVisible();
    await sheet.getByRole("button", { name: "Ajouter un contact" }).click();
    await expect(sheet.getByLabel("Nom").last()).toHaveValue("Nouveau contact");
    await expectNoAxeViolations(page);
  });

  test("Clients : fusion réversible (garder une fiche, toast « Annuler »)", async ({ page }) => {
    await page.goto("?demo=1#/clients");
    await page.getByRole("button", { name: "Fusionner", exact: true }).first().click();
    const sheet = page.getByRole("dialog", { name: "Fusionner des clients" });
    const confirmBtn = sheet.getByRole("button", { name: /^Fusionner/ });
    await expect(confirmBtn).toBeDisabled();
    const boxes = sheet.getByRole("checkbox");
    await boxes.nth(0).click();
    await boxes.nth(1).click();
    await expect(confirmBtn).toHaveText("Fusionner 2 fiches dans la gardée");
    await confirmBtn.click();
    await expect(page.getByText("Fusion effectuée (2 fiches).")).toBeVisible();
    await page.getByRole("button", { name: "Annuler" }).click();
    await expect(page.getByText("Fusion annulée.")).toBeVisible();
  });

  test("Sites : société en colonne, « Près de moi », client visible seulement pour un chantier", async ({ page, context, isMobile }) => {
    await context.grantPermissions(["geolocation"]);
    await context.setGeolocation({ latitude: 48.8234, longitude: 2.3908 });
    await page.goto("?demo=1#/sites");
    // Menu du bureau : Sites est une partie de « Sites et chantiers » (page Clients).
    const sec = page.locator("#section-sites-chantiers");
    await expect(sec.getByRole("heading", { name: /^Sites et chantiers/ })).toBeVisible();
    const near = sec.getByRole("button", { name: "Près de moi" });
    await near.click();
    await expect(near).toHaveAttribute("aria-pressed", "true");
    const first = sec.getByRole("button", { name: /^Ouvrir / }).first();
    await expect(first).toHaveAccessibleName(/^Ouvrir Cemex Ivry béton/);
    if (!isMobile) await expect(sec.getByRole("columnheader", { name: /Distance/ })).toBeVisible();
    await first.click();
    const sheet = page.getByRole("dialog");
    await expect(sheet.getByLabel("Client (chantier uniquement)")).toHaveCount(0);
    await sheet.getByLabel("Portée").selectOption("chantier");
    await expect(sheet.getByLabel("Client (chantier uniquement)")).toBeVisible();
    await expectNoAxeViolations(page);
  });
});

test("Sites : onglet « Terminés », réouverture d'un site (écart voulu avec front/)", async ({ page }) => {
  await page.goto("?demo=1#/sites");
  await expect(page.locator("#section-sites-chantiers").getByRole("heading", { name: /^Sites et chantiers/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Ouvrir Centrale à béton Démo Gournay/ })).toHaveCount(0);
  await page.getByRole("tab", { name: "Terminés" }).click();
  const open = page.getByRole("button", { name: /^Ouvrir Centrale à béton Démo Gournay/ });
  await expect(open).toBeVisible();
  const row = page.getByRole("row").filter({ has: open }).or(page.getByRole("listitem").filter({ has: open }));
  await activerSansGeste(row.getByRole("button", { name: /^Rouvrir le site/ }));
  await expect(page.getByText("Site rouvert : Centrale à béton Démo Gournay")).toBeVisible();
  await expect(page.getByText("Aucun site terminé.")).toBeVisible();
  await page.getByRole("tab", { name: "Actifs" }).click();
  await expect(page.getByRole("button", { name: /^Ouvrir Centrale à béton Démo Gournay/ })).toBeVisible();
});

test.describe("Doublons : « Pas un doublon » et paires écartées (0042, bureau)", () => {
  test("écarter une paire, la retrouver dans « Paires écartées », la rétablir", async ({ page }) => {
    await page.goto("?demo=1#/sites");
    const alerte = page.getByRole("region", { name: /^Doublons possibles/ });
    await expect(alerte).toContainText("Rapprochées car :");
    await expect(alerte).toContainText("même adresse");
    await alerte.getByRole("button", { name: "Pas un doublon" }).first().click();
    await expect(page.getByText("Paire écartée : elle ne sera plus proposée.")).toBeVisible();
    await expect(alerte).toHaveCount(0);
    const repli = page.getByRole("button", { name: "Paires écartées (1)" });
    await expect(repli).toHaveAttribute("aria-expanded", "false");
    await repli.click();
    const liste = page.getByRole("list", { name: "Paires écartées" });
    await expect(liste.getByRole("listitem")).toContainText("RFM Bondy · Plateforme Bondy");
    await expectNoAxeViolations(page);
    await liste.getByRole("button", { name: "Rétablir" }).click();
    await expect(page.getByRole("region", { name: /^Doublons possibles/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Paires écartées/ })).toHaveCount(0);
  });
});
