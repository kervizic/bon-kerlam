/**
 * « Ajouter une personne » (Manu 10/12/2026 : « pourquoi on a nouveu Chauffeur / Nouvel
 * utilisateur ? C'est pas la meme chause ? » puis « ok »). Une fiche : nom, prénom, mobile,
 * e-mail, rôle. Crée le COMPTE (liste blanche, aucun mail envoyé) PUIS la fiche chauffeur si le
 * rôle Chauffeur est coché ; si la seconde création échoue, la première est annulée. Interface
 * seule : les deux tables restent distinctes. Messages en français uniquement.
 */
import type { Chauffeur, Utilisateur } from "@/lib/api/types";
import { rolePrincipal } from "./bureau-logic";

export interface FichePersonne {
  nom: string;
  prenom: string;
  mobile: string;
  email: string;
  chauffeur: boolean;
  bureau: boolean;
}

export const FICHE_VIDE: FichePersonne = { nom: "", prenom: "", mobile: "", email: "", chauffeur: true, bureau: false };
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const cle = (e: string | null | undefined) => String(e ?? "").trim().toLowerCase();

/** Message à afficher, ou null si la fiche peut être enregistrée. */
export function erreurFiche(f: FichePersonne, comptes: readonly Pick<Utilisateur, "email">[]): string | null {
  if (!f.nom.trim()) return "Indiquez le nom.";
  if (!f.prenom.trim()) return "Indiquez le prénom.";
  if (!EMAIL.test(f.email.trim())) return "Indiquez un e-mail valide.";
  if (!f.chauffeur && !f.bureau) return "Cochez au moins un rôle.";
  if (comptes.some((u) => cle(u.email) === cle(f.email))) return "Cet e-mail a déjà un compte : ouvrez la personne dans la liste.";
  return null;
}

/** Nom affiché, comme les fiches existantes : « NOM Prénom ». */
export const nomComplet = (f: FichePersonne) => `${f.nom.trim()} ${f.prenom.trim()}`.replace(/\s+/g, " ");

export interface ActionsPersonne {
  creerCompte: (u: Partial<Utilisateur>) => Promise<Utilisateur>;
  creerFiche: (c: Partial<Chauffeur>) => Promise<Chauffeur>;
  supprimerCompte: (id: Utilisateur["id"]) => Promise<void>;
}

export type ResultatPersonne =
  | { ok: true; compte: Utilisateur; fiche: Chauffeur | null }
  | { ok: false; message: string };

/**
 * Compte puis fiche chauffeur. `ficheExistante` : une fiche chauffeur a déjà cet e-mail (sans
 * compte) => on ne la double pas, le compte s'y rattache par l'e-mail.
 */
export async function ajouterPersonne(f: FichePersonne, a: ActionsPersonne, ficheExistante = false): Promise<ResultatPersonne> {
  const roles = [...(f.chauffeur ? ["chauffeur"] : []), ...(f.bureau ? ["bureau"] : [])];
  const email = cle(f.email);
  let compte: Utilisateur;
  try {
    compte = await a.creerCompte({ email, nom: nomComplet(f), roles, role: rolePrincipal(roles), actif: true });
  } catch {
    return { ok: false, message: "Le compte n'a pas pu être créé. Vérifiez le réseau puis réessayez." };
  }
  if (!f.chauffeur || ficheExistante) return { ok: true, compte, fiche: null };
  try {
    const fiche = await a.creerFiche({ nom: nomComplet(f), tel: f.mobile.trim() || null, email, actif: true });
    return { ok: true, compte, fiche };
  } catch {
    try {
      await a.supprimerCompte(compte.id);
      return { ok: false, message: "La fiche chauffeur n'a pas pu être créée : le compte a été annulé. Réessayez." };
    } catch {
      return { ok: false, message: "La fiche chauffeur n'a pas pu être créée et le compte n'a pas pu être annulé : ouvrez la personne dans la liste pour compléter ou supprimer." };
    }
  }
}
