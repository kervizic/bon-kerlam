/* Règles bureau pures (testées), portées de front/assets/app.js. */
import type { Pill } from "@/components/app/entity-list";
import { daysUntil, formatDateFr } from "@/lib/format";

/** front/ getAlerteJours : réglage `alerte_jours`, 60 par défaut. */
export function alerteJours(reglages: readonly { cle: string; valeur: string | null }[] | undefined): number {
  const v = reglages?.find((r) => r.cle === "alerte_jours")?.valeur;
  const n = v != null ? parseInt(v, 10) : NaN;
  return Number.isNaN(n) ? 60 : n;
}

/** front/ statusPillHtml : « Expiré (date) », « Dans N j (date) » ou la date. */
export function echeancePill(iso: string | null | undefined, seuil = 60, today = new Date()): Pill | null {
  if (!iso) return null;
  const j = daysUntil(iso, today);
  if (j == null) return null;
  if (j < 0) return { label: `Expiré (${formatDateFr(iso)})`, tone: "expired" };
  if (j <= seuil) return { label: `Dans ${j} j (${formatDateFr(iso)})`, tone: "soon" };
  return { label: formatDateFr(iso), tone: "ok" };
}

export interface AlerteRow {
  sujet: string;
  detail: string;
  date: string;
  j: number;
}

/** front/ loadDashboard : échéances camions actifs + chauffeurs présents, triées. */
export function dashboardAlertes(
  camions: readonly { immatriculation: string; actif: boolean | null; ct_echeance: string | null; chrono_echeance: string | null }[],
  chauffeurs: readonly { nom: string; date_sortie: string | null; fco_echeance: string | null; carte_echeance: string | null }[],
  seuil: number,
  today = new Date(),
): AlerteRow[] {
  const rows: AlerteRow[] = [];
  const push = (sujet: string, detail: string, date: string | null) => {
    const j = daysUntil(date, today);
    if (date && j != null && j <= seuil) rows.push({ sujet, detail, date, j });
  };
  for (const c of camions) {
    if (!c.actif) continue;
    push(`Camion ${c.immatriculation}`, "Contrôle technique", c.ct_echeance);
    push(`Camion ${c.immatriculation}`, "Chronotachygraphe", c.chrono_echeance);
  }
  for (const c of chauffeurs) {
    if (c.date_sortie) continue;
    push(c.nom, "FCO / code 95", c.fco_echeance);
    push(c.nom, "Carte conducteur", c.carte_echeance);
  }
  return rows.sort((a, b) => a.j - b.j);
}

/** front/ (utilisateurs) : rôle principal recalculé à partir des rôles cochés. */
export function rolePrincipal(roles: readonly string[]): "bureau" | "chauffeur" | "desactive" {
  return roles.includes("bureau") ? "bureau" : roles.includes("chauffeur") ? "chauffeur" : "desactive";
}

/**
 * Rôles modifiables : chauffeur et bureau pour tout le bureau ; « admin »
 * seulement si l'utilisateur connecté est admin (migration 0034 : le bureau ne
 * peut pas se l'octroyer).
 */
export function editableRoles(currentUserRoles: readonly string[]): string[] {
  return currentUserRoles.includes("admin") ? ["chauffeur", "bureau", "admin"] : ["chauffeur", "bureau"];
}

/** Bascule d'un rôle : refusée pour « admin » si l'utilisateur connecté n'est pas admin. */
export function toggleRole(roles: readonly string[], role: string, on: boolean, currentUserRoles: readonly string[]): string[] | null {
  if (!editableRoles(currentUserRoles).includes(role)) return null;
  const set = new Set(roles);
  if (on) set.add(role);
  else set.delete(role);
  return [...set];
}
