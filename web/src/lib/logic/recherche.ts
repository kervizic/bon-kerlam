/**
 * Recherche « par morceaux » (Manu 09/12/2026 : « guil franc » -> les bons de Guillaume
 * pour Franciliane) : la saisie est découpée par espaces ; un élément correspond si CHAQUE
 * morceau se retrouve QUELQUE PART dans son texte (pas seulement en début de mot), sans
 * tenir compte des majuscules ni des accents. Ordre des morceaux indifférent.
 */
export function sansAccents(s: string | null | undefined): string {
  return String(s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

export function morceaux(saisie: string): string[] {
  return sansAccents(saisie).split(/\s+/).filter(Boolean);
}

export function correspond(texte: string, saisie: string): boolean {
  const m = morceaux(saisie);
  if (!m.length) return true;
  const t = sansAccents(texte);
  return m.every((x) => t.includes(x));
}
