/**
 * Logique de connexion portée de front/assets/app.js (beta.27 passkeys, beta.36
 * profil hors ligne) : messages d'erreur, report de l'offre Face ID, cache du
 * profil, rôles. Aucune dépendance React.
 */
import type { Profil } from "@/lib/api/types";
import { readStorage, writeStorage } from "@/lib/safe-storage";
import { STORAGE } from "@/lib/storage-keys";

/** Face ID non reproposé pendant 7 jours après « Plus tard » (app.js PASSKEY_SNOOZE_MS). */
export const PASSKEY_SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;
/** Délai avant « Renvoyer le code » (app.js startOtpResendCountdown(60)). */
export const OTP_RESEND_SECONDS = 60;

export function passkeySnoozed(now = Date.now()): boolean {
  const until = parseInt(readStorage(STORAGE.local.passkeySnooze) ?? "0", 10);
  return Number.isFinite(until) && now < until;
}

export function snoozePasskeyOffer(now = Date.now()): void {
  writeStorage(STORAGE.local.passkeySnooze, String(now + PASSKEY_SNOOZE_MS));
}

function messageOf(err: unknown): string {
  if (err && typeof err === "object" && "message" in err) return String((err as { message: unknown }).message ?? "");
  return typeof err === "string" ? err : "";
}

/** app.js otpErrorMessage : message métier, jamais le message technique seul. */
export function otpErrorMessage(err: unknown, online = typeof navigator === "undefined" ? true : navigator.onLine): string {
  const msg = messageOf(err);
  if (!online) return "Connexion réseau indisponible. Vérifiez votre connexion et réessayez.";
  if (/expired|invalid|token/i.test(msg)) return "Code invalide ou expiré. Vérifiez le code reçu ou demandez-en un nouveau.";
  if (/rate limit|too many/i.test(msg)) return "Trop de tentatives. Patientez quelques instants avant de réessayer.";
  // Adresse hors liste blanche : refus 403 « Accès non autorisé » du serveur (beta.7).
  if (/non autoris|forbidden|403/i.test(msg)) return "Accès non autorisé pour cette adresse. Contactez le bureau.";
  return "La connexion n'a pas abouti. Réessayez dans un instant.";
}

/** app.js wirePasskeyLogin : erreur de connexion Face ID. */
export function passkeyLoginErrorMessage(err: unknown): string {
  return /no.*credential|not.*found|NotAllowed|aucune/i.test(messageOf(err))
    ? "Aucune clé d'accès trouvée sur cet appareil. Utilisez le code par mail."
    : "Connexion Face ID impossible. Utilisez le code par mail.";
}

/** Annulation volontaire de la boîte Face ID : pas d'alerte (app.js wirePasskeyReglages). */
export function isUserCancel(err: unknown): boolean {
  return /NotAllowed|cancel|abort/i.test(messageOf(err));
}

type CachedProfil = Pick<Profil, "id" | "email" | "nom" | "role" | "roles" | "actif">;

/** Dernier profil connu (démarrage hors ligne, beta.36). `null` purge. */
export function rememberProfil(p: Profil | null): void {
  if (!p) return writeStorage(STORAGE.local.profilCache, null);
  const { id, email, nom, role, roles, actif } = p;
  writeStorage(STORAGE.local.profilCache, JSON.stringify({ id, email, nom, role, roles, actif } satisfies CachedProfil));
}

export function cachedProfil(email: string | null | undefined): Profil | null {
  try {
    const p = JSON.parse(readStorage(STORAGE.local.profilCache) ?? "null") as CachedProfil | null;
    if (p && email && String(p.email).toLowerCase() === String(email).toLowerCase()) return p as Profil;
  } catch {
    /* cache illisible */
  }
  return null;
}

/** Rôles effectifs : `roles` si renseigné, sinon le rôle unique (app.js handleSessionChange). */
export function rolesOf(p: Pick<Profil, "role" | "roles"> | null): string[] {
  if (!p) return [];
  if (Array.isArray(p.roles) && p.roles.length) return p.roles;
  return p.role ? [p.role] : [];
}

/** `?demo=1&role=chauffeur|bureau|admin` : rôle forcé pour les captures (app.js). */
export function demoForcedRoles(search: string): string[] | null {
  const forced = new URLSearchParams(search).get("role");
  if (forced === "chauffeur") return ["chauffeur"];
  if (forced === "bureau") return ["bureau"];
  if (forced === "admin") return ["bureau", "chauffeur", "admin"];
  return null;
}
