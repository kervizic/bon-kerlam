// @vitest-environment node
/* completeness.test.ts — contrôle de complétude d'une lettre (beta.20). */
import { describe, expect, it } from "vitest";
import { entityMissingFields, lvCompleteness, phraseManquePourSigner } from "./completeness";

const REFS = {
  clients: [
    { id: 1, raison_sociale: "YPREMA", adresse: "6 rue Freycinet, 77400 Lagny" },
    { id: 2, raison_sociale: "Sans adresse", adresse: "" },
  ],
  contacts: [
    { id: 10, nom: "Jean", email: "jean@kerlam.fr" },
    { id: 11, nom: "Sans mail", email: "" },
  ],
};

const FULL_LV = { client_id: 1, date_etablissement: "2026-11-15", contact_id: 10, dest_identique: true };
const FULL_TOURS = [{ site_chargement_id: 5, site_dechargement_id: 6, lignes: [{ article_id: 3 }] }];

describe("completeness", () => {
  it("lettre complète : aucun manque", () => {
    expect(lvCompleteness(FULL_LV, FULL_TOURS, REFS)).toStrictEqual([]);
  });

  it("tours facultatifs : lettre complète SANS aucun tour -> 0 manque, signature autorisée", () => {
    // beta.21.1 : les tours ne bloquent jamais l'envoi en signature.
    expect(lvCompleteness(FULL_LV, [], REFS)).toStrictEqual([]);
  });

  it("tours facultatifs : aucune règle liée au nombre/contenu des tours", () => {
    // Tours vides, sans chargement/déchargement/marchandise : aucun manque de type tour.
    const codes = lvCompleteness(FULL_LV, [{ lignes: [] }, {}], REFS).map((m) => m.code);
    expect(codes.every((c) => !c.startsWith("tour")), `aucun code tour attendu, reçu : ${codes.join(", ")}`).toBe(true);
    expect(lvCompleteness(FULL_LV, [{ lignes: [] }, {}], REFS)).toStrictEqual([]);
  });

  it("lettre vide : liste les manques principaux (sans règle de tour)", () => {
    const codes = lvCompleteness({}, [], REFS).map((m) => m.code);
    expect(codes.includes("client")).toBe(true);
    expect(codes.includes("date")).toBe(true);
    expect(codes.includes("contact")).toBe(true);
    expect(!codes.includes("tours"), "la règle « Aucun tour » doit avoir disparu").toBe(true);
  });

  it("contact sans e-mail -> contact_email", () => {
    const codes = lvCompleteness({ ...FULL_LV, contact_id: 11 }, FULL_TOURS, REFS).map((m) => m.code);
    expect(codes.includes("contact_email")).toBe(true);
  });

  it("destinataire distinct sans adresse -> destinataire_adresse", () => {
    const lv = { ...FULL_LV, dest_identique: false, destinataire_client_id: 2 };
    const codes = lvCompleteness(lv, FULL_TOURS, REFS).map((m) => m.code);
    expect(codes.includes("destinataire_adresse")).toBe(true);
  });

  it("destinataire identique mais client sans adresse -> adresse du client", () => {
    const lv = { client_id: 2, date_etablissement: "2026-11-15", contact_id: 10, dest_identique: true };
    const codes = lvCompleteness(lv, FULL_TOURS, REFS).map((m) => m.code);
    expect(codes.includes("destinataire_adresse")).toBe(true);
  });

  it("chaque manque porte un anchor non vide", () => {
    for (const m of lvCompleteness({}, [{ lignes: [] }], REFS)) {
      expect(m.anchor && m.anchor.length > 0, `anchor manquant pour ${m.code}`).toBeTruthy();
    }
  });

  it("entityMissingFields : client sans adresse, contact sans e-mail", () => {
    expect(entityMissingFields("clients", { raison_sociale: "X", adresse: "" })).toStrictEqual(["Adresse"]);
    expect(entityMissingFields("contacts", { nom: "X", email: "" })).toStrictEqual(["E-mail"]);
    expect(entityMissingFields("clients", { raison_sociale: "X", adresse: "Y" })).toStrictEqual([]);
  });
});

describe("phrase « il manquera » (Terminer, Manu 08/12/2026)", () => {
  it("rien, un, plusieurs manques", () => {
    expect(phraseManquePourSigner([])).toBeNull();
    expect(phraseManquePourSigner([{ code: "contact" }])).toBe("Il manquera le contact pour signer.");
    expect(phraseManquePourSigner([{ code: "client" }, { code: "contact" }, { code: "date" }])).toBe("Il manquera le client, le contact et la date pour signer.");
  });
});

describe("manquePourValider (0056) : client et date obligatoires, contact et tours facultatifs", () => {
  it("client absent puis date absente ; complet sans contact : rien", async () => {
    const { manquePourValider } = await import("./completeness");
    expect(manquePourValider({ client_id: null, date_etablissement: "2026-12-11" })).toBe("client");
    expect(manquePourValider({ client_id: 3, date_etablissement: "" })).toBe("date");
    expect(manquePourValider({ client_id: 3, date_etablissement: null })).toBe("date");
    expect(manquePourValider({ client_id: 3, date_etablissement: "2026-12-10" })).toBeNull();
  });
});
