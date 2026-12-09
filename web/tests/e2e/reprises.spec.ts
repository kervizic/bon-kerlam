/** Reprises sur une lettre neuve (Manu 09/12/2026 : « ne me remet pas la prestation de la dernière ! Ni la qté. Ni le dernier site de chargement »). */
import { expect, test } from "@playwright/test";
import { nouvelleLettre } from "./helpers/screens";
import { ouvrirFiche } from "./helpers/fiche";

test("lettre neuve : prestation + quantité de la dernière lettre ; dernier site de chargement proposé puis enregistré", async ({ page }) => {
  await page.goto("?demo=1#/mes-lv");
  await page.getByText("KER-03042").first().waitFor();
  await nouvelleLettre(page);
  const tour = page.getByRole("article", { name: "Tour n°1" });
  await tour.waitFor();
  // Prestation reprise ET enregistrée, avec sa quantité.
  await ouvrirFiche(page);
  const prestations = page.getByRole("list", { name: "Prestations de la lettre" }).getByRole("listitem");
  await expect(prestations).toHaveCount(1);
  await expect(prestations.first().getByLabel(/^Prestation \d/)).not.toHaveValue("");
  await expect(prestations.first().getByLabel(/^Quantité de la prestation/)).not.toHaveValue("");
  // Dernier site de chargement proposé sur le tour vide…
  const charge = tour.getByRole("button", { name: /Lieu de chargement : (?!Choisir)/ });
  await expect(charge).toBeVisible();
  const nom = ((await charge.getAttribute("aria-label")) ?? "").replace(/^Lieu de chargement : /, "");
  // … et enregistré avec le tour au premier choix (déchargement).
  await tour.getByRole("button", { name: /Lieu de déchargement/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: /Plateforme recyclage Démo/ }).first().click();
  await expect(tour.getByRole("button", { name: `Lieu de chargement : ${nom}` })).toBeVisible();
  await expect(tour.getByRole("button", { name: /Lieu de déchargement : Plateforme recyclage Démo/ })).toBeVisible();
  // Articles du dernier aller vers ce site : article ET quantité.
  await expect(tour.getByLabel("Article de la ligne 1")).not.toHaveValue("");
  await expect(tour.getByLabel("Quantité de la ligne 1")).not.toHaveValue("");
});
