/** Formats d'affichage repris de front/assets/app.js (formatDateFr, daysUntil). */

/** « 2026-12-03 » -> « 03/12/2026 » ; vide ou invalide -> « — ». */
export function formatDateFr(iso: string | null | undefined): string {
  if (!iso) return "—";
  const [y, m, d] = String(iso).slice(0, 10).split("-");
  if (!y || !m || !d) return "—";
  return `${d}/${m}/${y}`;
}

/** Jours entiers jusqu'à une date (négatif si passée) ; null si invalide. */
export function daysUntil(iso: string | null | undefined, today = new Date()): number | null {
  if (!iso) return null;
  const target = new Date(String(iso).slice(0, 10) + "T00:00:00");
  if (isNaN(target.getTime())) return null;
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((target.getTime() - start.getTime()) / 86_400_000);
}

/** Date du jour LOCALE au format AAAA-MM-JJ (front/ todayIso). */
export function todayLocalIso(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
