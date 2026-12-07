/**
 * Règles de l'en-tête de lettre portées de front/assets/app.js (créneaux,
 * nom affiché d'un client, adresses, projets). Logique pure.
 */
import type { Client, ClientAdresse, Creneau, Projet } from "@/lib/api/types";

/** « 08:00:00 » -> « 08:00 » ; vide -> "". */
export function hhmm(v: string | null | undefined): string {
  const s = String(v ?? "").trim();
  return s ? s.slice(0, 5) : "";
}

/** Créneaux retenus : dès qu'une heure (début ou fin) est saisie ; fin < début accepté (astreinte). */
export function collectCreneaux(rows: Creneau[]): Creneau[] {
  return rows.map((r) => ({ debut: hhmm(r.debut), fin: hhmm(r.fin) })).filter((r) => r.debut || r.fin);
}

/** Affichage : au moins une ligne (vide) ; heures tronquées HH:MM. */
export function creneauxForDisplay(heures: Creneau[] | null | undefined): Creneau[] {
  const rows = Array.isArray(heures) ? heures.map((c) => ({ debut: hhmm(c.debut), fin: hhmm(c.fin) })) : [];
  return rows.length ? rows : [{ debut: "", fin: "" }];
}

/** Nouvelle lettre : créneaux de la dernière lettre du chauffeur, sinon 07:00–16:00. */
export function defaultCreneaux(last: Creneau[] | null | undefined): Creneau[] {
  return Array.isArray(last) && last.length ? last : [{ debut: "07:00", fin: "16:00" }];
}

/** Société à plusieurs adresses : nom de groupe (alias) ; sinon raison sociale. */
export function clientDisplayName(c: Pick<Client, "raison_sociale" | "alias" | "nb_adresses"> | null | undefined): string {
  if (!c) return "";
  if ((c.nb_adresses ?? 0) > 1 && c.alias && c.alias.trim()) return c.alias.trim();
  return c.raison_sociale || "";
}

/** Recherche : raison sociale + tous les alias. */
export function clientSearchText(c: Pick<Client, "raison_sociale" | "alias" | "aliases">): string {
  return [c.raison_sociale, c.alias, ...(Array.isArray(c.aliases) ? c.aliases : [])].filter(Boolean).join(" ");
}

export function adresseLabel(a: Pick<ClientAdresse, "id" | "libelle" | "adresse">): string {
  const lib = (a.libelle ?? "").trim();
  const adr = (a.adresse ?? "").trim();
  if (lib && adr) return `${lib} · ${adr}`;
  return adr || lib || `Adresse #${a.id}`;
}

/** Adresse proposée : la principale, sinon la première ; null si 0 ou 1 adresse (prise d'office). */
export function defaultAdresseId(adresses: Pick<ClientAdresse, "id" | "is_principale">[]): ClientAdresse["id"] | null {
  const p = adresses.find((a) => a.is_principale) ?? adresses[0];
  return p ? p.id : null;
}

/** Libellé de projet : nom, sinon adresse, sinon « Projet #id ». */
export function projetLabel(p: Pick<Projet, "id" | "nom" | "adresse">): string {
  return (p.nom ?? "").trim() || (p.adresse ?? "").trim() || `Projet #${p.id}`;
}

/** Puces : triées par libellé (ordre alphabétique français). */
export function sortProjets<T extends Pick<Projet, "id" | "nom" | "adresse">>(list: T[]): T[] {
  return [...list].sort((a, b) => projetLabel(a).localeCompare(projetLabel(b), "fr"));
}

/** Recherche sans accents ni casse (fiche « Projets de la lettre »). */
export function normalizeText(s: string | null | undefined): string {
  return String(s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

/* ------------------------------------------------------------------------- */
/* Fiche du bon repliable (piste D validée par Manu, 07/12/2026)             */
/* ------------------------------------------------------------------------- */

/**
 * À l'OUVERTURE d'un bon : fiche dépliée le matin (aucun tour : le chauffeur
 * vérifie le client prérempli), si la date n'est pas celle du jour, ou s'il
 * manque un champ obligatoire ; repliée sinon (complète et au moins un tour).
 */
export function ficheOuverteALouverture(e: { nbTours: number; decalee: boolean; incomplete: boolean }): boolean {
  return e.nbTours === 0 || e.decalee || e.incomplete;
}

/**
 * Au PREMIER tour créé (0 -> 1 ou plus) : la fiche se replie, jamais pendant la
 * saisie d'un champ de la fiche, ni quand la date n'est pas celle du jour.
 */
export function replierAuPremierTour(e: { avant: number; apres: number; decalee: boolean; saisieDansFiche: boolean }): boolean {
  return e.avant === 0 && e.apres > 0 && !e.decalee && !e.saisieDansFiche;
}

/** Champ (id) à qui donner le focus pour un manque de lvCompleteness. */
export function champDuManque(code: string): string {
  if (code === "date") return "f-date";
  if (code === "client") return "f_client_search";
  if (code.startsWith("contact")) return "f_interlocuteur_search";
  if (code === "destinataire") return "f_dest_client_search";
  if (code === "destinataire_adresse") return "f-dest-mode";
  return "f_client_search";
}

/** Résumé des horaires : « 07:00 - 12:00, 13:00 - 16:00 » ; vide sans créneau. */
export function resumeHoraires(rows: Creneau[]): string {
  return collectCreneaux(rows)
    .map((c) => `${hhmm(c.debut) || "?"} - ${hhmm(c.fin) || "?"}`)
    .join(", ");
}

/** Date courte du résumé : « lun. 7 déc. » (fuseau local, sans heure). */
export function dateCourte(iso: string | null | undefined): string {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Date(y, m - 1, d).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" });
}
