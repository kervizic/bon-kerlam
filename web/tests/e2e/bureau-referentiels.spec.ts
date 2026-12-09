import { expect, test } from "@playwright/test";
import { activerSansGeste } from "./helpers/glisser";
import { expectNoAxeViolations } from "./helpers/axe";

const SCREENS = [
  ["projets", "Projets"],
  ["camions", "Camions"],
  ["chauffeurs", "Chauffeurs"],
  ["articles", "Articles"],
  ["prestations", "Prestations"],
  ["utilisateurs", "Utilisateurs"],
] as const;

test.describe("bureau : référentiels (mode démo)", () => {
  for (const [route, title] of SCREENS) {
    test(`${title} : liste (tableau ou cartes), recherche, fiche, axe`, async ({ page, isMobile }) => {
      await page.goto(`?demo=1#/${route}`);
      await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
      const list = isMobile ? page.getByRole("list", { name: title }) : page.getByRole("region", { name: title }).getByRole("table");
      await expect(list).toBeVisible();
      const open = list.getByRole("button", { name: /^Ouvrir / }).first();
      await open.click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await expectNoAxeViolations(page);
      await page.keyboard.press("Escape");
      if (isMobile) await page.getByRole("button", { name: `Rechercher : ${title}` }).click();
      await page.getByRole("searchbox", { name: `Rechercher : ${title}` }).fill("zzzzzz-introuvable");
      await expect(page.getByText("Aucun résultat")).toBeVisible();
    });
  }

  test("Camions : création (immatriculation en majuscules), champ enregistré à la volée, tri", async ({ page, isMobile }) => {
    await page.goto("?demo=1#/camions");
    await page.getByRole("button", { name: "Nouveau camion" }).click();
    await page.getByLabel("Immatriculation du nouveau camion").fill("zz-123-zz");
    await page.getByRole("button", { name: "Créer" }).click();
    const sheet = page.getByRole("dialog", { name: "ZZ-123-ZZ" });
    await expect(sheet).toBeVisible();
    await sheet.getByLabel("Type").fill("Semi benne");
    await sheet.getByLabel("Type").blur();
    await page.keyboard.press("Escape");
    await expect(page.getByText("Semi benne")).toBeVisible();
    if (!isMobile) {
      // En-tête en français : un clic trie directement (croissant puis décroissant).
      const th = page.getByRole("columnheader", { name: /Immatriculation/ });
      await th.getByRole("button").click();
      await expect(th).toHaveAttribute("aria-sort", "ascending");
      await th.getByRole("button").click();
      await expect(th).toHaveAttribute("aria-sort", "descending");
    }
  });

  test("Utilisateurs : le rôle Admin n'est modifiable que par un admin", async ({ page }) => {
    await page.goto("?demo=1&role=bureau#/utilisateurs");
    await page.getByRole("button", { name: /^Ouvrir / }).first().click();
    await expect(page.getByRole("checkbox", { name: "Admin" })).toBeDisabled();
    await expect(page.getByText("Le rôle Admin n'est donné ou retiré que par un administrateur.")).toBeVisible();
    await page.goto("?demo=1&role=admin#/utilisateurs");
    await page.reload();
    await page.getByRole("button", { name: /^Ouvrir / }).first().click();
    await expect(page.getByRole("checkbox", { name: "Admin" })).toBeEnabled();
  });

  test("compte chauffeur seul : écran bureau inaccessible", async ({ page }) => {
    await page.goto("?demo=1&role=chauffeur#/camions");
    await expect(page.getByRole("heading", { level: 1, name: "Camions" })).toHaveCount(0);
    await expect(page).toHaveURL(/#\/mes-lv$/);
  });
});

test.describe("bureau : compléments (mode démo)", () => {
  test("Articles : « Fusionner avec… » sans fonction serveur = message explicatif", async ({ page }) => {
    await page.goto("?demo=1#/articles");
    await page.getByRole("button", { name: /^Ouvrir / }).first().click();
    await page.getByLabel("Article cible de la fusion").selectOption({ index: 1 });
    await page.getByRole("dialog").getByRole("button", { name: "Fusionner", exact: true }).click();
    await expect(page.getByText("Fusion non disponible dans cette bêta")).toBeVisible();
  });

  test("Chauffeurs : section « Documents » pour l'admin seulement", async ({ page }) => {
    await page.goto("?demo=1&role=admin#/chauffeurs");
    await page.getByRole("button", { name: /^Ouvrir / }).first().click();
    await expect(page.getByRole("dialog").getByRole("heading", { name: "Documents" })).toBeVisible();
    await page.goto("?demo=1&role=bureau#/chauffeurs");
    await page.reload();
    await page.getByRole("button", { name: /^Ouvrir / }).first().click();
    await expect(page.getByRole("dialog").getByRole("button", { name: "Départ du salarié" })).toBeVisible();
    await expect(page.getByRole("dialog").getByRole("heading", { name: "Documents" })).toHaveCount(0);
  });
});

test("clavier : tri au clavier, ouverture d'une fiche par Entrée, fermeture par Échap", async ({ page, isMobile }) => {
  test.skip(isMobile, "tableau : ordinateur");
  await page.goto("?demo=1#/camions");
  const sortBtn = page.getByRole("columnheader", { name: /Immatriculation/ }).getByRole("button");
  await sortBtn.focus();
  await page.keyboard.press("Enter"); // tri direct, sans menu
  await expect(page.getByRole("columnheader", { name: /Immatriculation/ })).toHaveAttribute("aria-sort", "ascending");
  const open = page.getByRole("button", { name: /^Ouvrir / }).first();
  await open.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  // Le focus revient dans la ligne qui a ouvert la fiche (bouton ou ligne, arrêt clavier du DataTable).
  await expect.poll(() => page.evaluate(() => document.activeElement?.closest("tr")?.textContent ?? "")).not.toBe("");
});

test("Chauffeurs (admin) : documents avec les briques du chauffeur (écran dans la fiche, sélecteur, glisser)", async ({ page }) => {
  await page.goto("?demo=1&role=admin#/chauffeurs");
  await page.getByRole("button", { name: /^Ouvrir / }).first().click();
  const fiche = page.getByRole("dialog").first();
  // Même liste que le chauffeur : vignette + type + échéance, partage en icône.
  await expect(fiche.getByRole("list", { name: "Documents" })).toBeVisible();
  await expect(fiche.getByRole("button", { name: "Partager les documents" })).toBeVisible();
  await fiche.getByRole("button", { name: "Ajouter un document" }).click();
  // Écran du document DANS la fiche (plus de panneau par-dessus un panneau).
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await fiche.getByRole("button", { name: /^CACES/ }).click();
  await expect(fiche.getByLabel("N° (facultatif)")).toHaveCount(0);
  await expect(fiche.locator('input[type="file"]:visible')).toHaveCount(0); // plus de champ fichier brut
  const chooser = page.waitForEvent("filechooser");
  await fiche.getByRole("button", { name: "Ajouter le recto" }).click();
  await (await chooser).setFiles({ name: "caces.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n%%EOF\n") });
  await expect(fiche.getByRole("button", { name: "Remplacer" })).toBeVisible();
  await fiche.getByLabel("Valable jusqu'au").fill("2027-03-01");
  await expect(fiche.getByRole("status").filter({ hasText: /^Enregistré/ })).toBeVisible();
  await fiche.getByRole("button", { name: "Documents" }).first().click();
  const ligne = fiche.getByRole("list", { name: "Documents" }).getByRole("listitem").filter({ hasText: "CACES" });
  await expect(ligne).toContainText("Valable jusqu'au 01/03/2027");
  await activerSansGeste(fiche.getByRole("button", { name: "Supprimer : CACES" }).first());
  await page.getByRole("alertdialog").getByRole("button", { name: "Supprimer" }).click();
  await expect(fiche.getByRole("list", { name: "Documents" }).getByText("Valable jusqu'au 01/03/2027")).toHaveCount(0);
});

test("ancienne adresse « Documents des chauffeurs » : admin -> Chauffeurs, sinon Mes documents", async ({ page }) => {
  await page.goto("?demo=1&role=admin#/documents-chauffeurs");
  await expect(page).toHaveURL(/#\/chauffeurs$/);
  await expect(page.getByRole("heading", { level: 1, name: "Chauffeurs" })).toBeVisible();
  await page.goto("?demo=1&role=chauffeur#/documents-chauffeurs");
  await page.reload();
  await expect(page).toHaveURL(/#\/mes-documents$/);
});

test("mobile : recherche repliable (loupe, croix, chevron, pastille, Échap)", async ({ page, isMobile }) => {
  test.skip(!isMobile, "mobile");
  await page.goto("?demo=1#/camions");
  const loupe = page.getByRole("button", { name: "Rechercher : Camions" });
  await expect(page.getByRole("searchbox")).toHaveCount(0);
  await expect(loupe).toHaveAttribute("aria-expanded", "false");
  await loupe.click();
  const box = page.getByRole("searchbox", { name: "Rechercher : Camions" });
  await expect(box).toBeFocused();
  await box.fill("GH");
  await expect(page.getByRole("list", { name: "Camions" }).getByRole("listitem")).toHaveCount(1);
  await page.getByRole("button", { name: "Replier la recherche" }).click();
  await expect(page.getByRole("searchbox")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Rechercher : Camions (filtre actif)" })).toBeVisible();
  await expect(page.getByRole("list", { name: "Camions" }).getByRole("listitem")).toHaveCount(1);
  await page.getByRole("button", { name: "Rechercher : Camions (filtre actif)" }).click();
  await expect(box).toHaveValue("GH");
  await page.getByRole("button", { name: "Effacer la recherche" }).click();
  await expect(box).toHaveValue("");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("searchbox")).toHaveCount(0);
});

test("tableau : tri en trois états (croissant, décroissant, ordre par défaut)", async ({ page, isMobile }) => {
  test.skip(isMobile, "tableau : ordinateur");
  await page.goto("?demo=1#/camions");
  const th = page.getByRole("columnheader", { name: /Immatriculation/ });
  const b = th.getByRole("button");
  await b.click();
  await expect(th).toHaveAttribute("aria-sort", "ascending");
  await b.click();
  await expect(th).toHaveAttribute("aria-sort", "descending");
  await b.click();
  await expect(th).not.toHaveAttribute("aria-sort", /ascending|descending/);
});
