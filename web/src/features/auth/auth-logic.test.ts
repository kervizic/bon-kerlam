import { describe, expect, it } from "vitest";
import { STORAGE } from "@/lib/storage-keys";
import type { Profil } from "@/lib/api/types";
import {
  cachedProfil,
  demoForcedRoles,
  isUserCancel,
  otpErrorMessage,
  passkeyLoginErrorMessage,
  passkeySnoozed,
  PASSKEY_SNOOZE_MS,
  rememberProfil,
  rolesOf,
  snoozePasskeyOffer,
} from "./auth-logic";

const P: Profil = { id: 7, email: "Marc@Kerlam.fr", nom: "Marc", role: "chauffeur", roles: [], actif: true };

describe("connexion : logique portée de front/", () => {
  it("Face ID « Plus tard » : non reproposé 7 jours", () => {
    expect(passkeySnoozed(1000)).toBe(false);
    snoozePasskeyOffer(1000);
    expect(localStorage.getItem(STORAGE.local.passkeySnooze)).toBe(String(1000 + PASSKEY_SNOOZE_MS));
    expect(passkeySnoozed(1000 + PASSKEY_SNOOZE_MS - 1)).toBe(true);
    expect(passkeySnoozed(1000 + PASSKEY_SNOOZE_MS)).toBe(false);
  });

  it("messages OTP métier (réseau, code expiré, trop de tentatives, défaut)", () => {
    expect(otpErrorMessage(new Error("x"), false)).toMatch(/réseau indisponible/);
    expect(otpErrorMessage(new Error("Token has expired or is invalid"), true)).toMatch(/Code invalide ou expiré/);
    expect(otpErrorMessage(new Error("rate limit exceeded"), true)).toMatch(/Trop de tentatives/);
    expect(otpErrorMessage(new Error("Accès non autorisé"), true)).toMatch(/Contactez le bureau/);
    const generic = otpErrorMessage(new Error("boom 500"), true);
    expect(generic).not.toContain("boom");
  });

  it("messages Face ID et annulation", () => {
    expect(passkeyLoginErrorMessage(new Error("NotAllowedError"))).toMatch(/Aucune clé d'accès/);
    expect(passkeyLoginErrorMessage(new Error("other"))).toMatch(/Connexion Face ID impossible/);
    expect(isUserCancel(new Error("The operation was aborted"))).toBe(true);
    expect(isUserCancel(new Error("server"))).toBe(false);
  });

  it("profil hors ligne : seulement pour le même e-mail, purgé avec null", () => {
    rememberProfil(P);
    expect(cachedProfil("marc@kerlam.fr")?.id).toBe(7);
    expect(cachedProfil("autre@kerlam.fr")).toBeNull();
    rememberProfil(null);
    expect(cachedProfil("marc@kerlam.fr")).toBeNull();
  });

  it("rôles : roles sinon role ; rôle forcé en démo", () => {
    expect(rolesOf(P)).toEqual(["chauffeur"]);
    expect(rolesOf({ role: "bureau", roles: ["bureau", "chauffeur"] })).toEqual(["bureau", "chauffeur"]);
    expect(rolesOf(null)).toEqual([]);
    expect(demoForcedRoles("?demo=1&role=chauffeur")).toEqual(["chauffeur"]);
    expect(demoForcedRoles("?demo=1")).toBeNull();
  });
});
