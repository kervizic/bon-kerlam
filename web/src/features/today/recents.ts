/**
 * « Récents » des listes de choix (port de front/assets/combobox.js) : par
 * entité et par chauffeur, 5 au plus, le plus récent en tête, mémorisés sur
 * l'appareil (clé STORAGE.local.recentsPrefix + _<entité>_<id chauffeur|anon>).
 */
import { readStorage, writeStorage } from "@/lib/safe-storage";
import { STORAGE } from "@/lib/storage-keys";

export const MAX_RECENTS = 5;

export function recentsKey(entity: string, driverId: string | number | null | undefined): string {
  return `${STORAGE.local.recentsPrefix}_${entity}_${driverId == null ? "anon" : driverId}`;
}

export function getRecents(key: string): string[] {
  try {
    const v = JSON.parse(readStorage(key) ?? "[]");
    return Array.isArray(v) ? v.map(String) : [];
  } catch {
    return [];
  }
}

export function pushRecent(key: string, value: string): void {
  if (!value) return;
  writeStorage(key, JSON.stringify([value, ...getRecents(key).filter((v) => v !== value)].slice(0, MAX_RECENTS)));
}

/** Récents d'abord (ordre d'usage), puis le reste par ordre alphabétique français. */
export function orderWithRecents<T extends { value: string; label: string }>(options: T[], recents: string[]): T[] {
  const rank = new Map(recents.map((v, i) => [v, i]));
  return [...options].sort((a, b) => {
    const ra = rank.get(a.value);
    const rb = rank.get(b.value);
    if (ra != null || rb != null) return (ra ?? Infinity) - (rb ?? Infinity);
    return a.label.localeCompare(b.label, "fr");
  });
}
