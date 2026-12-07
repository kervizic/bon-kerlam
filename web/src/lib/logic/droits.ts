/**
 * Droit de MODIFIER une fiche partagée (site, projet, client, contact) côté
 * interface, calqué sur les politiques serveur de la migration 0018
 * (`*_update`) : le bureau modifie tout ; un chauffeur seulement ce qu'il a créé
 * (`created_by` = e-mail de la session, comparé sans casse). Le serveur reste
 * juge : un refus est affiché par la fiche rapide.
 */
export function peutModifier(
  row: { created_by?: string | null } | null | undefined,
  profile: { roles?: readonly string[] | null; email?: string | null } | null | undefined,
): boolean {
  if (!row || !profile) return false;
  if ((profile.roles ?? []).includes("bureau")) return true;
  const moi = (profile.email ?? "").trim().toLowerCase();
  return !!moi && (row.created_by ?? "").trim().toLowerCase() === moi;
}
