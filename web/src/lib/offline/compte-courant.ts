/**
 * Compte connecté, vu par les files d'envoi (bon sur le téléphone, 13/12/2026) : l'empreinte de
 * l'e-mail (jamais l'e-mail en clair). null : personne de connecté, rien n'est envoyé.
 */
let empreinte: string | null = null;
export const compteCourant = (): string | null => empreinte;
export function fixerCompteCourant(e: string | null): void {
  empreinte = e;
}
