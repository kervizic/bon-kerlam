/**
 * Scanner de documents, parcours normal pour tous depuis le 10/12/2026 (Manu : « Vas y tu peux
 * la deplyer pour tout le monde ») : « Ajouter le recto / le verso », « Remplacer »… ouvrent
 * l'écran de prise de vue ; une image existante passe par « Photothèque », un PDF par « Fichiers ».
 */
import { expect, type Locator, type Page } from "@playwright/test";

type Fichier = string | { name: string; mimeType: string; buffer: Buffer };

const estPdf = (f: Fichier) => (typeof f === "string" ? /\.pdf$/i.test(f) : f.mimeType === "application/pdf" || /\.pdf$/i.test(f.name));

/** Bouton d'une face -> écran de prise de vue -> sélecteur (Photothèque ou Fichiers) -> fichier. */
export async function choisirPourDocument(page: Page, bouton: Locator, fichier: Fichier) {
  await bouton.click();
  const camera = page.getByRole("dialog", { name: "Photographier le document" });
  const chooser = page.waitForEvent("filechooser");
  await camera.getByRole("button", { name: estPdf(fichier) ? "Fichiers" : "Photothèque", exact: true }).click();
  await (await chooser).setFiles(fichier);
}

/** Écran de cadrage : attend la fin de la détection, puis valide. */
export async function validerCadrage(page: Page) {
  const cadrage = page.getByRole("dialog", { name: "Cadrer le document", exact: true });
  await expect(cadrage.getByTestId("cadrage-scene")).not.toHaveAttribute("data-detection", "en-cours", { timeout: 15_000 });
  // Plusieurs images : le cadrage suivant s'ouvre aussitôt sous le même nom ; on suit donc CETTE
  // fenêtre-ci (marquée) jusqu'à sa fermeture.
  await cadrage.evaluate((el) => el.setAttribute("data-cadrage-valide", "1"));
  await cadrage.getByRole("button", { name: "Valider", exact: true }).click();
  await expect(page.locator("[data-cadrage-valide]")).toHaveCount(0);
}
