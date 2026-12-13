/**
 * Événements du bon sur le téléphone, sans dépendance lourde (les écrans s'y abonnent sans
 * charger le moteur) : saisies parties, identifiants provisoires reliés à ceux du serveur.
 */
export type EvenementBon = { liens?: Record<string, number>; envoye?: boolean };
const abonnes = new Set<(e: EvenementBon) => void>();
export function surEnvoiDuBon(f: (e: EvenementBon) => void): () => void {
  abonnes.add(f);
  return () => abonnes.delete(f);
}
export function signalerEvenementBon(e: EvenementBon): void {
  abonnes.forEach((f) => f(e));
}
