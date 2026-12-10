import { describe, expect, it, vi } from "vitest";
import type { Chauffeur, Utilisateur } from "@/lib/api/types";
import { ajouterPersonne, erreurFiche, FICHE_VIDE, nomComplet } from "./personne-logic";

const fiche = { ...FICHE_VIDE, nom: "LARGITTE", prenom: "Swann", mobile: "06 12 34 56 78", email: " LargitteSwann@yahoo.fr " };
const compte = { id: 42, email: "largitteswann@yahoo.fr" } as Utilisateur;

describe("Ajouter une personne", () => {
  it("e-mail déjà pris (casse et espaces ignorés) : message en français, rien n'est créé", () => {
    expect(erreurFiche(fiche, [{ email: "largitteswann@YAHOO.fr" }])).toBe("Cet e-mail a déjà un compte : ouvrez la personne dans la liste.");
    expect(erreurFiche(fiche, [{ email: "autre@kerlam.fr" }])).toBeNull();
  });
  it("champs requis et au moins un rôle", () => {
    expect(erreurFiche({ ...fiche, nom: " " }, [])).toBe("Indiquez le nom.");
    expect(erreurFiche({ ...fiche, prenom: "" }, [])).toBe("Indiquez le prénom.");
    expect(erreurFiche({ ...fiche, email: "pas-un-mail" }, [])).toBe("Indiquez un e-mail valide.");
    expect(erreurFiche({ ...fiche, chauffeur: false, bureau: false }, [])).toBe("Cochez au moins un rôle.");
  });
  it("compte PUIS fiche chauffeur, mêmes nom et e-mail", async () => {
    const creerCompte = vi.fn(async () => compte);
    const creerFiche = vi.fn(async () => ({ id: 7 }) as Chauffeur);
    const r = await ajouterPersonne({ ...fiche, bureau: true }, { creerCompte, creerFiche, supprimerCompte: vi.fn() });
    expect(r.ok).toBe(true);
    expect(creerCompte).toHaveBeenCalledWith({ email: "largitteswann@yahoo.fr", nom: "LARGITTE Swann", roles: ["chauffeur", "bureau"], role: "bureau", actif: true });
    expect(creerFiche).toHaveBeenCalledWith({ nom: "LARGITTE Swann", tel: "06 12 34 56 78", email: "largitteswann@yahoo.fr", actif: true });
    expect(creerCompte.mock.invocationCallOrder[0]).toBeLessThan(creerFiche.mock.invocationCallOrder[0]!);
  });
  it("bureau seul : pas de fiche chauffeur", async () => {
    const creerFiche = vi.fn();
    const r = await ajouterPersonne({ ...fiche, chauffeur: false, bureau: true }, { creerCompte: async () => compte, creerFiche, supprimerCompte: vi.fn() });
    expect(r.ok).toBe(true);
    expect(creerFiche).not.toHaveBeenCalled();
  });
  it("la fiche chauffeur échoue : le compte est annulé, message en français", async () => {
    const supprimerCompte = vi.fn(async () => undefined);
    const r = await ajouterPersonne(fiche, { creerCompte: async () => compte, creerFiche: async () => { throw new Error("duplicate key value violates unique constraint"); }, supprimerCompte });
    expect(supprimerCompte).toHaveBeenCalledWith(42);
    expect(r).toEqual({ ok: false, message: "La fiche chauffeur n'a pas pu être créée : le compte a été annulé. Réessayez." });
  });
  it("le compte échoue : rien d'autre, message en français (jamais le texte anglais de la base)", async () => {
    const creerFiche = vi.fn();
    const r = await ajouterPersonne(fiche, { creerCompte: async () => { throw new Error("new row violates row-level security policy"); }, creerFiche, supprimerCompte: vi.fn() });
    expect(creerFiche).not.toHaveBeenCalled();
    expect(r.ok === false && r.message).toBe("Le compte n'a pas pu être créé. Vérifiez le réseau puis réessayez.");
  });
  it("nom affiché « NOM Prénom »", () => {
    expect(nomComplet({ ...fiche, nom: " LARGITTE ", prenom: " Swann " })).toBe("LARGITTE Swann");
  });
});
