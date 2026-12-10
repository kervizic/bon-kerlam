import { nouvelleLettre } from "./helpers/screens";
import { expect, test } from "@playwright/test";
import { ouvrirFiche } from "./helpers/fiche";
import { expectNoAxeViolations } from "./helpers/axe";

async function newLetter(page: import("@playwright/test").Page) {
  await page.goto("?demo=1#/mes-lv");
  await nouvelleLettre(page);
  await expect(page.getByRole("heading", { level: 1, name: /^Bon\b/ })).toBeVisible();
}

test.describe("Aujourd'hui : tours aller / retour et lignes (mode démo)", () => {
  test("tour vide d'office ; choisir les lieux crée le tour ; retour chargé ; inversion", async ({ page }) => {
    await newLetter(page);
    const tour = page.getByRole("article", { name: "Tour n°1" });
    await expect(tour).toBeVisible();
    // Lettre neuve : le chargement du dernier tour de la dernière lettre est proposé (09/12/2026).
    await expect(tour.getByRole("button", { name: /Lieu de chargement : (?!Choisir)/ })).toBeVisible();
    // pas de retour possible sur le tour vide
    await expect(tour.getByRole("button", { name: /Retour chargé/ })).toHaveCount(0);

    await tour.getByRole("button", { name: /Lieu de chargement/ }).click();
    await page.getByRole("dialog").getByRole("listitem").first().getByRole("button").first().click();
    await expect(tour.getByRole("button", { name: /Lieu de chargement : (?!Choisir)/ })).toBeVisible();
    // Action « + Ajouter un retour chargé vers … » MASQUÉE tant que les deux lieux ne sont pas remplis.
    await expect(tour.getByRole("button", { name: /retour chargé/i })).toHaveCount(0);

    await tour.getByRole("button", { name: /Lieu de déchargement/ }).click();
    await page.getByLabel("Rechercher un lieu").fill("12 rue du Port, 93460 Gournay-sur-Marne");
    await page.getByRole("button", { name: /Utiliser cette adresse/ }).click();
    await expect(tour.getByRole("button", { name: /Lieu de déchargement : 12 rue du Port/ })).toBeVisible();

    await tour.getByRole("button", { name: /^Ajouter un retour chargé vers / }).click();
    await expect(tour.getByRole("list", { name: "Marchandises du retour" })).toBeVisible();
    // Plus de titre « Aller » (Manu 09/12/2026) ; « Retour » reste quand il y a un retour.
    await expect(tour.getByRole("heading", { name: "Aller" })).toHaveCount(0);
    await expect(tour.getByText(/^Aller$/)).toHaveCount(0);
    await expect(tour.getByRole("heading", { name: "Retour" })).toBeVisible();
    // Lecteur d'écran : l'itinéraire du tour garde un nom explicite.
    await expect(tour.getByRole("list", { name: "Itinéraire du tour n°1" })).toBeVisible();
    await expect(tour.getByRole("list", { name: "Itinéraire du retour" })).toBeVisible();

    await tour.getByRole("button", { name: "Inverser chargement et déchargement" }).click();
    await expect(tour.getByRole("button", { name: /Lieu de chargement : 12 rue du Port/ })).toBeVisible();
  });

  test("quantité 1 par défaut en benne : jamais enregistrée sans article, effacée au changement d'unité", async ({ page }) => {
    await newLetter(page);
    const tour = page.getByRole("article", { name: "Tour n°1" });
    await tour.getByRole("button", { name: /Lieu de chargement/ }).click();
    await page.getByRole("dialog").getByRole("listitem").first().getByRole("button").first().click();
    const qte = tour.getByLabel("Quantité de la ligne 1");
    await expect(qte).toHaveValue("1");
    // Sans article : rien d'enregistré (le résumé du tour replié ne compte pas la ligne).
    const toggle = tour.getByRole("button", { name: "Tour n°1 : replier ou déplier" });
    await toggle.click();
    await expect(tour.getByText(/benne/)).toHaveCount(0);
    await toggle.click();
    // Avec un article : le 1 est enregistré avec lui.
    // Article sans dernière mesure en démo : règle du 1 benne.
    await tour.getByLabel("Article de la ligne 1").selectOption({ label: "Enrobé à chaud 0/10" });
    await toggle.click();
    await expect(tour.getByText(/1 benne/)).toBeVisible();
    await toggle.click();
    // Unité changée sans saisie : le 1 automatique s'efface.
    await tour.getByLabel("Unité de la ligne 1").selectOption("t");
    await expect(qte).toHaveValue("");
    // Quantité saisie : un changement d'unité n'y touche plus.
    await qte.fill("2");
    await qte.blur();
    await tour.getByLabel("Unité de la ligne 1").selectOption("benne");
    await expect(qte).toHaveValue("2");
  });

  test("ligne d'article : unité benne par défaut, quantité à virgule, ajout de tour", async ({ page }) => {
    await newLetter(page);
    const tour = page.getByRole("article", { name: "Tour n°1" });
    await tour.getByRole("button", { name: /Lieu de chargement/ }).click();
    await page.getByRole("dialog").getByRole("listitem").first().getByRole("button").first().click();
    await expect(tour.getByLabel("Unité de la ligne 1")).toHaveValue("benne");
    await tour.getByLabel("Quantité de la ligne 1").fill("3,5");
    await tour.getByLabel("Quantité de la ligne 1").blur();
    await expect(page.getByText("Enregistré")).toBeVisible();
    await page.getByRole("button", { name: "Ajouter un tour" }).click();
    // le plus récent en haut, numérotation chronologique
    const cards = page.getByRole("article");
    await expect(cards.first()).toHaveAccessibleName("Tour n°2");
  });

  test("sites groupés par société : « Cemex - 4 adresses » se déplie, adresses sans préfixe", async ({ page }) => {
    await newLetter(page);
    const tour = page.getByRole("article", { name: "Tour n°1" });
    await tour.getByRole("button", { name: /Lieu de chargement/ }).click();
    const sheet = page.getByRole("dialog", { name: /^Chargement - tour n°/ });
    const soc = sheet.getByRole("button", { name: "Cemex - 4 adresses" });
    await expect(soc).toHaveAttribute("aria-expanded", "false");
    await soc.click();
    await expect(soc).toHaveAttribute("aria-expanded", "true");
    await sheet.getByRole("button", { name: /^Ivry béton/ }).click();
    await expect(tour.getByRole("button", { name: /Lieu de chargement : Cemex Ivry béton/ })).toBeVisible();
  });

  test("règle des articles (site de déchargement) + nouveau tour après un tour avec retour", async ({ page }) => {
    await newLetter(page);
    const tour = page.getByRole("article", { name: "Tour n°1" });
    await tour.getByRole("button", { name: /Lieu de chargement/ }).click();
    await page.getByRole("dialog").getByRole("button", { name: /Site Nord Valoris/ }).first().click();
    // Le chargement ne reprend plus d'articles (Manu 09/12/2026 : c'est le déchargement qui compte).
    await expect(tour.getByText(/^Repris du dernier chargement|^Articles du dernier aller/)).toHaveCount(0);
    await tour.getByRole("button", { name: /Lieu de déchargement/ }).click();
    await page.getByRole("dialog").getByRole("button", { name: /Plateforme recyclage Démo/ }).first().click();
    await expect(tour.getByText(/^Articles du dernier aller vers Plateforme recyclage Démo/)).toBeVisible();
    await expect(tour.getByLabel("Article de la ligne 1")).not.toHaveValue("");
    const article = await tour.getByLabel("Article de la ligne 1").inputValue();
    // Édition manuelle : la ligne est verrouillée.
    await tour.getByLabel("Quantité de la ligne 1").fill("7");
    await tour.getByLabel("Quantité de la ligne 1").blur();
    // Tour précédent AVEC retour : le nouveau tour refait l'aller (Manu 10/12/2026), donc même
    // site de déchargement et mêmes articles. Sans retour : lieux inversés (tour-lieux-suivant.spec).
    await tour.getByRole("button", { name: /^Ajouter un retour chargé vers / }).click();
    await expect(tour.getByRole("heading", { name: "Retour" })).toBeVisible();
    await page.getByRole("button", { name: "Ajouter un tour" }).click();
    const t2 = page.getByRole("article", { name: "Tour n°2" });
    await expect(t2.getByRole("button", { name: /Lieu de chargement : Site Nord Valoris/ })).toBeVisible();
    await expect(t2.getByRole("button", { name: /Lieu de déchargement : Plateforme recyclage Démo/ })).toBeVisible();
    // Articles : ceux du dernier aller vers ce site (le tour 1), AVEC leur quantité (rétabli 09/12/2026).
    await expect(t2.getByLabel("Article de la ligne 1")).toHaveValue(article);
    await expect(t2.getByLabel("Quantité de la ligne 1")).toHaveValue("7");
    // Ancien tour replié d'office, résumé lisible ; un toucher le déplie.
    const toggle = tour.getByRole("button", { name: "Tour n°1 : replier ou déplier" });
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    const resume = tour.getByText(/^Site Nord Valoris → Plateforme recyclage Démo/);
    await expect(resume).toBeVisible();
    await resume.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(tour.getByLabel("Quantité de la ligne 1").first()).toHaveValue("7"); // aller (le retour a aussi sa ligne 1)
  });

  for (const theme of ["clair", "sombre"] as const) {
    test(`axe tours (${theme})`, async ({ page }) => {
      await page.goto(`?demo=1&theme=${theme}#/mes-lv`);
      await nouvelleLettre(page);
      await expect(page.getByRole("article", { name: "Tour n°1" })).toBeVisible();
      await expectNoAxeViolations(page);
    });
  }
});

test.describe("Aujourd'hui : prestations (mode démo)", () => {
  test("ajout : unité jour, unité du catalogue appliquée, suppression annulable", async ({ page }) => {
    await page.goto("?demo=1#/mes-lv");
    await nouvelleLettre(page);
    const bloc = page.getByRole("region", { name: "Prestations" });
    const list = page.getByRole("list", { name: "Prestations de la lettre" });
    await expect(list.getByRole("listitem")).toHaveCount(1); // prestation reprise de la dernière lettre
    await page.getByRole("button", { name: "Ajouter une prestation" }).click();
    await expect(list.getByRole("listitem")).toHaveCount(2);
    const last = list.getByRole("listitem").nth(1);
    await expect(last.getByLabel(/^Unité de la prestation/)).toHaveValue("jour");
    await last.getByLabel(/^Prestation \d/).selectOption({ index: 1 });
    await expect(page.getByText("Enregistré")).toBeVisible();
    const count = await list.getByRole("listitem").count();
    await last.getByRole("button", { name: /Supprimer la prestation/ }).click();
    await expect(list.getByRole("listitem")).toHaveCount(count - 1);
    await page.getByRole("button", { name: "Annuler", exact: true }).click();
    await expect(list.getByRole("listitem")).toHaveCount(count);
    void bloc;
  });
});

test.describe("Retour : quantité et unité préremplies comme l'aller (Manu 07/12/2026)", () => {
  async function lieu(page: import("@playwright/test").Page, tour: import("@playwright/test").Locator, which: "chargement" | "déchargement", adresse: string) {
    await tour.getByRole("button", { name: new RegExp(`Lieu de ${which}`) }).click();
    await page.getByRole("searchbox", { name: "Rechercher un lieu" }).fill(adresse);
    await page.getByRole("button", { name: /Utiliser cette adresse/ }).click();
  }
  const retour = (tour: import("@playwright/test").Locator) => tour.getByRole("list", { name: "Marchandises du retour" });

  test("retour ajouté après coup : ligne d'office 1 benne ; « Ajouter une ligne » aussi", async ({ page }) => {
    await newLetter(page);
    const tour = page.getByRole("article", { name: "Tour n°1" });
    await lieu(page, tour, "chargement", "5 rue Inconnue, 77000 Melun");
    await lieu(page, tour, "déchargement", "8 rue Lointaine, 77000 Melun");
    await tour.getByRole("button", { name: /^Ajouter un retour chargé vers / }).click();
    await expect(retour(tour).getByLabel("Quantité de la ligne 1")).toHaveValue("1");
    await expect(retour(tour).getByLabel("Unité de la ligne 1")).toHaveValue("benne");
    await tour.getByRole("button", { name: "Ajouter une ligne" }).last().click();
    await expect(retour(tour).getByLabel("Quantité de la ligne 2")).toHaveValue("1");
    await expect(retour(tour).getByLabel("Unité de la ligne 2")).toHaveValue("benne");
    // Aller : même règle pour une ligne ajoutée.
    await tour.getByRole("button", { name: "Ajouter une ligne" }).first().click();
    await expect(tour.getByRole("list", { name: "Marchandises", exact: true }).getByLabel("Quantité de la ligne 2")).toHaveValue("1");
  });

  test("reprise du dernier chargement prioritaire sur le 1 benne", async ({ page }) => {
    await newLetter(page);
    const tour = page.getByRole("article", { name: "Tour n°1" });
    await lieu(page, tour, "chargement", "5 rue Inconnue, 77000 Melun");
    await tour.getByRole("button", { name: /Lieu de déchargement/ }).click();
    await page.getByRole("dialog").getByRole("button", { name: /Site Nord Valoris/ }).first().click();
    await tour.getByRole("button", { name: /^Ajouter un retour chargé vers / }).click();
    await expect(tour.getByText(/^Repris du dernier chargement à Site Nord Valoris/)).toBeVisible();
    await expect(retour(tour).getByLabel("Article de la ligne 1")).not.toHaveValue("");
    await expect(retour(tour).getByLabel("Quantité de la ligne 1")).not.toHaveValue("");
  });

  test("reprise d'une ligne SANS quantité en benne : 1 automatique (effacé si l'unité change)", async ({ page }) => {
    await newLetter(page);
    const t1 = page.getByRole("article", { name: "Tour n°1" });
    await lieu(page, t1, "chargement", "5 rue Inconnue, 77000 Melun");
    await lieu(page, t1, "déchargement", "8 rue Lointaine, 77000 Melun");
    // Ligne source : article choisi puis quantité effacée (benne, sans quantité).
    await t1.getByLabel("Article de la ligne 1").selectOption({ label: "Enrobé à chaud 0/10" });
    await t1.getByLabel("Quantité de la ligne 1").fill("");
    await t1.getByLabel("Quantité de la ligne 1").blur();
    await expect(page.getByText("Enregistré")).toBeVisible();
    await page.getByRole("button", { name: "Ajouter un tour" }).click();
    const t2 = page.getByRole("article", { name: "Tour n°2" });
    await lieu(page, t2, "déchargement", "5 rue Inconnue, 77000 Melun");
    await t2.getByRole("button", { name: /^Ajouter un retour chargé vers / }).click();
    await expect(t2.getByText(/^Repris du dernier chargement/)).toBeVisible();
    const q = retour(t2).getByLabel("Quantité de la ligne 1");
    await expect(q).toHaveValue("1");
    await retour(t2).getByLabel("Unité de la ligne 1").selectOption("t");
    await expect(q).toHaveValue("");
  });
});

test.describe("Dernière mesure (0043) : unité + quantité par chauffeur et article", () => {
  test("le choix de l'article reprend la dernière mesure ; une saisie n'est jamais écrasée", async ({ page }) => {
    await newLetter(page);
    const t1 = page.getByRole("article", { name: "Tour n°1" });
    await t1.getByRole("button", { name: /Lieu de chargement/ }).click();
    await page.getByRole("dialog").getByRole("listitem").first().getByRole("button").first().click();
    await t1.getByLabel("Article de la ligne 1").selectOption({ label: "Terre végétale" });
    await t1.getByLabel("Unité de la ligne 1").selectOption("t");
    await t1.getByLabel("Quantité de la ligne 1").fill("7");
    await t1.getByLabel("Quantité de la ligne 1").blur();
    await expect(page.getByText("Enregistré")).toBeVisible();
    await page.getByRole("button", { name: "Ajouter un tour" }).click();
    const t2 = page.getByRole("article", { name: "Tour n°2" });
    // Ligne NEUVE (la ligne 1 peut être une reprise du dernier chargement, prioritaire).
    await t2.getByRole("button", { name: "Ajouter une ligne" }).first().click();
    const n = await t2.getByLabel(/^Article de la ligne \d+$/).count();
    await t2.getByLabel(`Article de la ligne ${n}`).selectOption({ label: "Terre végétale" });
    await expect(t2.getByLabel(`Unité de la ligne ${n}`)).toHaveValue("t");
    await expect(t2.getByLabel(`Quantité de la ligne ${n}`)).toHaveValue("7");
    // Quantité saisie à la main puis changement d'article : la saisie reste.
    await t2.getByLabel(`Quantité de la ligne ${n}`).fill("3");
    await t2.getByLabel(`Quantité de la ligne ${n}`).blur();
    await t2.getByLabel(`Article de la ligne ${n}`).selectOption({ label: "Enrobé à chaud 0/10" });
    await expect(t2.getByLabel(`Quantité de la ligne ${n}`)).toHaveValue("3");
  });
});

test.describe("Suppression des lignes : toujours à droite, 48 px (retour Manu 07/12/2026)", () => {
  test("prestations, lignes d'articles et créneaux : même colonne que la corbeille du tour", async ({ page }) => {
    await page.goto("?demo=1#/mes-lv");
    await nouvelleLettre(page);
    const list = page.getByRole("list", { name: "Prestations de la lettre" });
    // Bon neuf : la prestation de la dernière lettre est reprise d'abord (une ligne).
    await expect(list.getByRole("listitem")).toHaveCount(1);
    await page.getByRole("button", { name: "Ajouter une prestation" }).click();
    await expect(list.getByRole("listitem")).toHaveCount(2);
    const presta = list.getByRole("listitem").nth(1);
    await presta.getByLabel(/^Prestation \d/).selectOption({ index: 1 });
    await expect(page.getByText("Enregistré").first()).toBeVisible();
    const tour = page.getByRole("article", { name: "Tour n°1" });
    await tour.getByLabel("Article de la ligne 1").selectOption({ index: 3 });
    await tour.getByRole("button", { name: /Ajouter une ligne/ }).click();
    await tour.getByLabel("Article de la ligne 2").selectOption({ index: 3 });
    await expect(tour.getByRole("button", { name: /^Supprimer la ligne 1/ })).toBeVisible();

    await ouvrirFiche(page); // le premier tour a replié la fiche (mobile)
    const del = presta.getByRole("button", { name: /^Supprimer la prestation \d+ \(.+\)$/ });
    const nom = await presta.getByLabel(/^Prestation \d/).boundingBox();
    const box = await del.boundingBox();
    expect(box && nom).toBeTruthy();
    if (!box || !nom) return;
    // 48 px, sur la rangée du nom (jamais entre deux champs), à droite de tous les champs.
    expect(Math.round(box.width)).toBe(48);
    expect(Math.round(box.height)).toBe(48);
    expect(Math.abs(box.y + box.height / 2 - (nom.y + nom.height / 2))).toBeLessThan(2);
    for (const champ of [/^Quantité de la prestation/, /^Unité de la prestation/, /^Matériel de la prestation/, /^Prestation \d/]) {
      const b = await presta.getByLabel(champ).boundingBox();
      expect(b && b.x + b.width).toBeLessThanOrEqual(box.x + 1);
    }
    const droite = async (loc: import("@playwright/test").Locator) => {
      const b = await loc.boundingBox();
      expect(b).toBeTruthy();
      return Math.round((b?.x ?? 0) + (b?.width ?? 0));
    };
    // Fiche (prestations, créneaux) : même bord droit ; tours (lignes, tour) : même bord droit.
    const fiche = [await droite(del), await droite(page.getByRole("button", { name: /^Supprimer le créneau 1/ }))];
    const tours = [await droite(tour.getByRole("button", { name: /^Supprimer la ligne 1/ })), await droite(tour.getByRole("button", { name: /^Supprimer le tour/ }))];
    expect(Math.abs(fiche[0] - fiche[1])).toBeLessThanOrEqual(1);
    expect(Math.abs(tours[0] - tours[1])).toBeLessThanOrEqual(1);
    // Une seule colonne (mobile) : toutes les suppressions sur le même bord droit.
    if ((page.viewportSize()?.width ?? 0) < 1024) expect(Math.abs(fiche[0] - tours[0])).toBeLessThanOrEqual(1);
  });
});

test.describe("Prestation : quantité 1 par défaut (Manu 07/12/2026)", () => {
  test("1 au choix, jamais sur une saisie, effacé si la prestation est retirée", async ({ page }) => {
    await page.goto("?demo=1#/mes-lv");
    await nouvelleLettre(page);
    const listeP = page.getByRole("list", { name: "Prestations de la lettre" });
    await expect(listeP.getByRole("listitem")).toHaveCount(1); // prestation reprise de la dernière lettre
    await page.getByRole("button", { name: "Ajouter une prestation" }).click();
    await expect(listeP.getByRole("listitem")).toHaveCount(2);
    const ligne = listeP.getByRole("listitem").nth(1);
    const qte = ligne.getByLabel(/^Quantité de la prestation/);
    await expect(qte).toHaveValue("");
    await ligne.getByLabel(/^Prestation \d/).selectOption({ index: 1 });
    await expect(qte).toHaveValue("1");
    await ligne.getByLabel(/^Prestation \d/).selectOption({ value: "" });
    await expect(qte).toHaveValue("");
    await qte.fill("2,5");
    await qte.blur();
    await ligne.getByLabel(/^Prestation \d/).selectOption({ index: 2 });
    await expect(qte).toHaveValue("2,5");
  });
});

test("tour replié sans lieux : « Lieux à choisir » et l'article, jamais « Choisir… »", async ({ page }) => {
  await newLetter(page);
  await page.getByRole("button", { name: /^Ajouter un tour$/ }).click();
  await page.getByRole("article", { name: "Tour n°1" }).getByLabel("Article de la ligne 1").selectOption({ label: "Enrobé à chaud 0/10" });
  await page.getByRole("button", { name: /^Ajouter un tour$/ }).click();
  await page.getByRole("article", { name: "Tour n°2" }).waitFor();
  const t1 = page.getByRole("article", { name: "Tour n°1" });
  await expect(t1.getByText(/^Lieux à choisir · Enrobé à chaud 0\/10 1 benne/)).toBeVisible();
  await expect(t1.getByText(/Choisir…/)).toHaveCount(0);
});

