import { etatsLettres, nouvelleLettre } from "./helpers/screens";
import { expect, test, type Page } from "@playwright/test";
import { expectNoAxeViolations } from "./helpers/axe";
import { boutonFiche, ouvrirFiche, signerLeBon } from "./helpers/fiche";

/** Fiche du bon repliable (piste D, validée par Manu le 07/12/2026). */
async function nouveauBon(page: Page) {
  await page.goto("?demo=1#/mes-lv");
  await nouvelleLettre(page);
  await expect(page.getByRole("region", { name: "En-tête de la lettre" })).toBeVisible();
}
const ajouterTour = (page: Page) => page.getByRole("button", { name: "Ajouter un tour" }).click();
const resume = (page: Page) => page.getByRole("region", { name: "En-tête de la lettre" }).locator("dl");

test("« Informations » : même mise en page que « Tours » (titre hors de la carte, même style)", async ({ page }) => {
  await nouveauBon(page);
  const info = page.getByRole("heading", { level: 2, name: "Informations" });
  const tours = page.getByRole("heading", { level: 2, name: /^Tours/ });
  await expect(info).toBeVisible();
  await expect(page.getByText("Fiche du bon", { exact: true })).toHaveCount(0);
  const style = (h: typeof info) => h.evaluate((el) => [getComputedStyle(el).fontSize, getComputedStyle(el).fontWeight].join(" "));
  expect(await style(info)).toBe(await style(tours));
  // Titre hors de la carte : son parent n'a pas de bordure de carte.
  expect(await info.evaluate((el) => !!el.closest(".rounded-xl.border"))).toBe(false);
  expect(await tours.evaluate((el) => !!el.closest(".rounded-xl.border"))).toBe(false);
});

test.describe("Fiche du bon repliable (mobile)", () => {
  test.beforeEach(({ isMobile }) => test.skip(!isMobile, "mobile : la fiche se replie"));

  test("matin dépliée, repliée au premier tour : résumé en 4 lignes, contenu caché", async ({ page }) => {
    await nouveauBon(page);
    const btn = boutonFiche(page);
    await expect(btn).toHaveAttribute("aria-expanded", "true");
    await expect(btn).toHaveAttribute("aria-controls", "fiche-contenu");
    await expect(page.locator("#f-date")).toBeVisible();
    await ajouterTour(page);
    await expect(page.getByRole("article", { name: "Tour n°1" })).toBeVisible();
    await expect(btn).toHaveAttribute("aria-expanded", "false");
    await expect(btn).toHaveText("Modifier");
    await expect(page.locator("#fiche-contenu")).toBeHidden();
    for (const terme of ["Client", "Camion", "Contact", "Date", "Prestations"]) await expect(resume(page).getByText(terme, { exact: true })).toBeVisible();
    // Bon neuf : la première prestation de la dernière lettre est reprise (rétabli 09/12/2026),
    // jamais en alerte.
    await expect(resume(page).getByText("Prestations", { exact: true }).locator("xpath=following-sibling::*[1]")).not.toHaveClass(/text-destructive/);
    await expect(resume(page)).toContainText(/\d{2}:\d{2}/); // horaires dans la ligne Date
    // « Modifier » déplie ; tous les champs restent atteignables.
    await ouvrirFiche(page);
    await expect(page.locator("#f_client_search")).toBeVisible();
    await expect(page.getByLabel("Début du créneau 1")).toBeVisible();
    await expectNoAxeViolations(page);
  });

  test("date qui n'est pas celle du jour : la fiche reste dépliée au premier tour", async ({ page }) => {
    await nouveauBon(page);
    await page.locator("#f-date").fill("2026-12-02");
    await expect(page.getByText("Ce n'est pas la date du jour.")).toBeVisible();
    await page.locator("#f-date").blur(); // clavier fermé : la barre du bas revient
    await ajouterTour(page);
    await expect(page.getByRole("article", { name: "Tour n°1" })).toBeVisible();
    await expect(boutonFiche(page)).toHaveAttribute("aria-expanded", "true");
  });

  test("bon rouvert, complet avec des tours : replié ; anciens tours repliés", async ({ page }) => {
    await page.goto("?demo=1#/mes-lv");
    await page.getByRole("listitem").filter({ hasText: "KER-03042" }).getByRole("button", { name: /^KER-03042/ }).click();
    await expect(page.getByRole("article", { name: "Tour n°1" })).toBeVisible();
    await expect(boutonFiche(page)).toHaveAttribute("aria-expanded", "false");
    await expect(resume(page).getByText("à renseigner")).toHaveCount(0);
  });

  test("champ manquant : Terminer passe (information neutre) ; Signer déplie la fiche sur le champ, en rouge", async ({ page }) => {
    await nouveauBon(page);
    await page.locator("#f-dest-mode").selectOption("autre_client");
    await page.locator("#f-dest-mode").blur();
    await ajouterTour(page);
    await expect(boutonFiche(page)).toHaveAttribute("aria-expanded", "false");
    const manque = resume(page).getByText("à renseigner");
    await expect(manque).toBeVisible();
    await expect(manque).not.toHaveClass(/text-destructive/);
    // Terminer : jamais refusé (Manu 08/12/2026), une ligne d'information sans alerte.
    await page.getByRole("button", { name: "Terminer le bon" }).click();
    const conf = page.getByRole("dialog", { name: /^Terminer KER-/ });
    await expect(conf.getByText("Il manquera le destinataire pour signer.")).toBeVisible();
    await expect(conf.getByRole("alert")).toHaveCount(0);
    await conf.getByRole("button", { name: "Fermer" }).click(); // la croix pour renoncer (Manu 09/12/2026)
    // Signer : refusé, fiche dépliée sur le champ, bandeau « À compléter ».
    await signerLeBon(page);
    await expect(boutonFiche(page)).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator("#f_dest_client_search")).toBeFocused();
    await expect(page.getByRole("alert").filter({ hasText: "À compléter" })).toContainText("Destinataire : à renseigner");
    await page.locator("#f_dest_client_search").blur();
    await boutonFiche(page).click();
    await expect(resume(page).getByText("à renseigner")).toHaveClass(/text-destructive/);
  });

  test("bon terminé incomplet : Signer propose « Rouvrir pour corriger » ; groupé, il est écarté", async ({ page }) => {
    await nouveauBon(page);
    const numero = (await page.locator("#page-title > span:not(.sr-only)").textContent()) ?? "";
    await page.locator("#f-dest-mode").selectOption("autre_client");
    await page.locator("#f-dest-mode").blur();
    await page.getByRole("button", { name: "Terminer le bon" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Terminer", exact: true }).click();
    await expect(page.getByText(`${numero} terminé : à signer quand vous voulez.`)).toBeVisible();
    // Mes lettres : marquée « à compléter » ; signée avec une lettre complète, elle est écartée.
    await page.evaluate(() => (window.location.hash = "#/mes-lv"));
    const liste = page.getByRole("list", { name: "Lettres à signer" });
    const ligne = liste.getByRole("listitem").filter({ hasText: numero });
    await expect(ligne).toContainText("à compléter");
    await ligne.getByRole("checkbox").click();
    await liste.getByRole("listitem").filter({ hasText: "KER-03042" }).getByRole("checkbox").click();
    await page.getByRole("region", { name: "Sélection" }).getByRole("button", { name: "Signer" }).click();
    await expect(page.getByText(new RegExp(`${numero} : à compléter avant la signature, non envoyée`))).toBeVisible();
    await expect(page.getByRole("dialog", { name: "Signer" })).toBeVisible(); // l'autre lettre part
    await page.keyboard.press("Escape");
    // Ouverte : Signer -> bandeau avec « Rouvrir pour corriger » (fiche en lecture seule).
    await ligne.getByRole("button", { name: new RegExp(`^${numero}`) }).click();
    await signerLeBon(page);
    const bandeau = page.getByRole("alert").filter({ hasText: "À compléter" });
    await expect(bandeau).toContainText("rouvrez-le pour compléter");
    await bandeau.getByRole("button", { name: "Rouvrir pour corriger" }).click();
    await expect(page.getByText(`${numero} rouvert : vous pouvez le corriger.`)).toBeVisible();
    await expect(page.locator("#f-dest-mode")).toBeEnabled();
    await expectNoAxeViolations(page);
  });

  test("lettre signée : fiche en lecture seule, « Détails », ni menu ni barre", async ({ page }) => {
    await page.goto("?demo=1#/mes-lv");
    await etatsLettres(page, ["Signées"]);
    await page.getByRole("list", { name: "Lettres signées" }).getByRole("listitem").first().getByRole("button").first().click();
    await expect(page.getByText("Lettre signée : elle n'est plus modifiable.")).toBeVisible();
    await expect(boutonFiche(page)).toHaveText("Détails");
    await expect(page.getByRole("button", { name: "Autres actions" })).toHaveCount(0);
    // Signée : « Terminer » seul (ouvre le bon suivant), jamais « Signer » (Manu 08/12/2026).
    const fin = page.getByRole("group", { name: "Fin du bon" });
    await expect(fin.getByRole("button")).toHaveCount(1);
    await expect(fin.getByRole("button", { name: /^Terminer/ })).toBeVisible();
    await ouvrirFiche(page);
    await expect(page.locator("#f-date")).toBeDisabled();
  });
});

test.describe("Bon sans tour, prestations dans la fiche (Manu 08/12/2026)", () => {
  test("bon sans tour : « Terminer le bon » et « Signer » dans la barre ; terminer ouvre un bon neuf", async ({ page }) => {
    await nouveauBon(page);
    const bar = page.getByRole("group", { name: "Fin du bon" });
    await expect(bar.getByRole("button", { name: "Terminer le bon" })).toBeVisible();
    await expect(bar.getByRole("button", { name: "Signer" })).toBeVisible();
    await expect(bar.getByRole("button", { name: "Ajouter un tour" })).toHaveCount(0);
    await expect(page.getByRole("region", { name: "Tours" }).getByRole("button", { name: "Ajouter un tour" })).toBeVisible();
    const numero = await page.locator("#page-title > span:not(.sr-only)").textContent();
    await bar.getByRole("button", { name: "Terminer le bon" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Terminer", exact: true }).click();
    await expect(page.getByText(`${numero} terminé : à signer quand vous voulez.`)).toBeVisible();
  });

  test("bon sans tour : « Signer » ouvre le choix de signature", async ({ page }) => {
    await nouveauBon(page);
    await signerLeBon(page);
    await expect(page.getByRole("dialog", { name: /Signer/ })).toBeVisible();
  });

  test("prestations dans la fiche : ligne du résumé, quantité 1, pas de repli pendant la saisie", async ({ page, isMobile }) => {
    await nouveauBon(page);
    const fiche = page.getByRole("region", { name: "En-tête de la lettre" });
    await expect(fiche.getByRole("region", { name: "Prestations" })).toBeAttached();
    await page.getByRole("button", { name: "Ajouter un tour" }).click();
    await page.getByRole("article", { name: "Tour n°1" }).waitFor();
    await ouvrirFiche(page); // heures supplémentaires en fin de journée : « Modifier » puis Prestations
    // Bon neuf : la prestation de la dernière lettre est déjà reprise (une ligne).
    await expect(fiche.getByRole("list", { name: "Prestations de la lettre" }).getByRole("listitem")).toHaveCount(1);
    await fiche.getByRole("button", { name: "Ajouter une prestation" }).click();
    await expect(fiche.getByRole("list", { name: "Prestations de la lettre" }).getByRole("listitem")).toHaveCount(2);
    const ligne = fiche.getByRole("list", { name: "Prestations de la lettre" }).getByRole("listitem").last();
    await ligne.getByLabel(/^Prestation \d/).selectOption({ index: 1 });
    await expect(ligne.getByLabel(/^Quantité de la prestation/)).toHaveValue("1");
    await ligne.getByLabel(/^Quantité de la prestation/).fill("2");
    await ligne.getByLabel(/^Quantité de la prestation/).blur();
    if (!isMobile) return;
    await expect(boutonFiche(page)).toHaveAttribute("aria-expanded", "true"); // jamais replié pendant la saisie
    await boutonFiche(page).click();
    // Prestation reprise de la dernière lettre + celle ajoutée : deux prestations au résumé.
    await expect(resume(page)).toContainText(/Prestations\s*2 prestations/);
  });

  test("appli rouverte (retour au premier plan) : date décalée => fiche dépliée", async ({ page, isMobile }) => {
    test.skip(!isMobile, "mobile");
    await nouveauBon(page);
    await page.getByRole("button", { name: "Ajouter un tour" }).click();
    await expect(boutonFiche(page)).toHaveAttribute("aria-expanded", "false");
    await ouvrirFiche(page);
    await page.locator("#f-date").fill("2026-12-02");
    await page.locator("#f-date").blur();
    await boutonFiche(page).click(); // replié à la main…
    await expect(boutonFiche(page)).toHaveAttribute("aria-expanded", "false");
    // … puis l'appli revient au premier plan (lendemain) : nouvelle ouverture.
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await expect(boutonFiche(page)).toHaveAttribute("aria-expanded", "true");
  });
});

test("ordinateur : deux colonnes, fiche toujours dépliée, « Ajouter un tour » en tête des Tours", async ({ page, isMobile }) => {
  test.skip(isMobile, "ordinateur");
  await nouveauBon(page);
  await ajouterTour(page);
  await expect(page.getByRole("article", { name: "Tour n°1" })).toBeVisible();
  await expect(boutonFiche(page)).toHaveCount(0);
  await expect(page.locator("#fiche-contenu")).toBeVisible();
  const fiche = await page.getByRole("region", { name: "En-tête de la lettre" }).boundingBox();
  const tours = await page.getByRole("region", { name: "Tours" }).boundingBox();
  expect(fiche && tours).toBeTruthy();
  if (fiche && tours) {
    expect(tours.x).toBeGreaterThan(fiche.x + fiche.width - 1);
    expect(Math.abs(tours.y - fiche.y)).toBeLessThan(40);
  }
  await expectNoAxeViolations(page);
});

test.describe("Fin du bon : deux boutons côte à côte, sans titre (Manu 08/12/2026)", () => {
  for (const largeur of [393, 360, 320]) {
    test(`${largeur} px : une ligne, 48 px, libellés entiers`, async ({ page, isMobile }) => {
      test.skip(!isMobile, "mobile");
      await page.setViewportSize({ width: largeur, height: 800 });
      await nouveauBon(page);
      await expect(page.getByRole("heading", { name: "Fin du bon" })).toHaveCount(0);
      const groupe = page.getByRole("group", { name: "Fin du bon" });
      const terminer = groupe.getByRole("button", { name: "Terminer le bon" });
      const signer = groupe.getByRole("button", { name: "Signer" });
      await terminer.scrollIntoViewIfNeeded();
      await page.waitForTimeout(400); // fin du rendu (enregistrement, polices)
      const t = (await terminer.boundingBox())!;
      const s = (await signer.boundingBox())!;
      expect(Math.abs(t.y - s.y)).toBeLessThan(1); // même ligne
      expect(t.x).toBeLessThan(s.x); // « Terminer » à gauche, « Signer » à droite
      expect(Math.abs(t.width - s.width)).toBeLessThanOrEqual(1); // moitié / moitié (Manu 08/12/2026)
      await expect(terminer).toHaveText("Terminer");
      expect(Math.round(t.height)).toBeGreaterThanOrEqual(48);
      expect(Math.round(s.height)).toBeGreaterThanOrEqual(48);
      for (const b of [terminer, signer]) {
        const tronque = await b.evaluate((el) => el.scrollWidth > el.clientWidth + 1);
        expect(tronque).toBe(false);
      }
    });
  }
});

test("bon terminé : « Rouvrir » et « Signer » de même largeur à 320 px", async ({ page, isMobile }) => {
  test.skip(!isMobile, "mobile");
  await page.setViewportSize({ width: 320, height: 800 });
  await nouveauBon(page);
  const numero = (await page.locator("#page-title > span:not(.sr-only)").textContent()) ?? "";
  await page.getByRole("group", { name: "Fin du bon" }).getByRole("button", { name: "Terminer le bon" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Terminer", exact: true }).click();
  await expect(page.getByText(`${numero} terminé : à signer quand vous voulez.`)).toBeVisible();
  await page.evaluate(() => (window.location.hash = "#/mes-lv"));
  await page.getByRole("list", { name: "Lettres à signer" }).getByRole("listitem").filter({ hasText: numero }).getByRole("button", { name: new RegExp(`^${numero}`) }).click();
  const groupe = page.getByRole("group", { name: "Fin du bon" });
  await groupe.scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  const r = (await groupe.getByRole("button", { name: "Rouvrir pour corriger" }).boundingBox())!;
  const s = (await groupe.getByRole("button", { name: "Signer" }).boundingBox())!;
  expect(Math.abs(r.width - s.width)).toBeLessThanOrEqual(1);
  expect(Math.abs(r.y - s.y)).toBeLessThan(1);
  await expect(groupe.getByRole("button", { name: "Rouvrir pour corriger" })).toHaveText("Rouvrir");
});

