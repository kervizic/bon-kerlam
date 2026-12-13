import { describe, expect, it } from "vitest";
import { refusSignature } from "./sign-launcher";

const CH = "chauffeur@kerlam.fr";
const bon = (statut: string, id = 42, owner = CH) => ({ id, statut, owner_email: owner }) as never;
const rien = () => 0;

describe("envoi en signature : garde-fous (Manu 13/12/2026)", () => {
  it("sans réseau : refusé avec un message clair", () => {
    expect(refusSignature([bon("a_signer")], { email: CH, bureau: false }, false, rien)).toMatch(/demande du réseau/);
  });
  it("saisies pas encore parties, ou bon provisoire : refusé", () => {
    expect(refusSignature([bon("en_cours")], { email: CH, bureau: false }, true, () => 2)).toMatch(/pas encore enregistrées/);
    expect(refusSignature([bon("en_cours", -5)], { email: CH, bureau: false }, true, rien)).toMatch(/pas encore enregistrées/);
  });
  it("bureau : jamais un bon en cours de chauffeur ; un bon validé, oui", () => {
    const bureau = { email: "bureau@kerlam.fr", bureau: true };
    expect(refusSignature([bon("en_cours")], bureau, true, rien)).toMatch(/qu'une fois validé/);
    expect(refusSignature([bon("a_signer")], bureau, true, rien)).toBeNull();
  });
  it("chauffeur sur son propre bon en cours (et bureau qui est aussi ce chauffeur) : permis", () => {
    expect(refusSignature([bon("en_cours")], { email: CH, bureau: false }, true, rien)).toBeNull();
    expect(refusSignature([bon("en_cours")], { email: CH, bureau: true }, true, rien)).toBeNull();
  });
});
