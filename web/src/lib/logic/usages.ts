/**
 * « Les plus utilisés » des listes de choix (Manu 09/12/2026), MUTUALISÉS PAR CLIENT :
 * pour un client, les habitudes du chauffeur d'abord, complétées par celles des collègues
 * pour ce même client (un remplaçant voit celles du titulaire). Sans client ou sans
 * historique pour ce client : les plus utilisés du chauffeur tous clients confondus.
 * Données : compteurs seulement (api.usages_habituels, migration 0050).
 */
export interface UsageHabituel {
  client_id: number;
  type: "chargement" | "dechargement" | "contact" | "projet" | "client";
  ref_id: number;
  nb_chauffeur: number;
  nb_tous: number;
}

export const PLUS_UTILISES_MAX = 5;

/** Identifiants (texte) à proposer en tête, dans l'ordre, au plus `max`. */
export function plusUtilises(
  usages: readonly UsageHabituel[] | null | undefined,
  type: UsageHabituel["type"],
  clientId: number | string | null | undefined,
  max = PLUS_UTILISES_MAX,
): string[] {
  const rows = (usages || []).filter((u) => u.type === type);
  if (type !== "client" && clientId != null && clientId !== "") {
    const duClient = rows
      .filter((u) => String(u.client_id) === String(clientId) && Number(u.nb_tous) > 0)
      .sort((a, b) => Number(b.nb_chauffeur) - Number(a.nb_chauffeur) || Number(b.nb_tous) - Number(a.nb_tous) || a.ref_id - b.ref_id);
    if (duClient.length) return duClient.slice(0, max).map((u) => String(u.ref_id));
  }
  // Sans client (ou sans historique pour lui) : les habitudes du chauffeur, tous clients.
  const parRef = new Map<number, number>();
  for (const u of rows) if (Number(u.nb_chauffeur) > 0) parRef.set(u.ref_id, (parRef.get(u.ref_id) ?? 0) + Number(u.nb_chauffeur));
  return [...parRef.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, max).map(([id]) => String(id));
}
