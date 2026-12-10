import { describe, expect, it } from "vitest";
import type { DocumentPartage, DocumentPartageFichier } from "@/lib/api/types";
import {
  cheminFichier, deplacer, docsDuClient, docsEntreprise, dossiersClients, erreurDocPartage, fichiersTries,
  nbFichiersTexte, titreDocPartage, trierDocsPartages, TYPES_PAR_PORTEE,
} from "./doc-partages";

const doc = (p: Partial<DocumentPartage>): DocumentPartage => ({
  id: p.id ?? "d1", portee: "entreprise", client_id: null, chauffeur_id: null, type: "duer",
  libelle: null, date_document: null, expiration: null, ...p,
});
const fic = (id: string, ordre: number): DocumentPartageFichier => ({ id, document_id: "d1", ordre, path: `d/d1/${id}.jpg` });

describe("doc-partages", () => {
  it("types par portée : mêmes listes que la base (0052)", () => {
    expect(TYPES_PAR_PORTEE.entreprise).toEqual(["licence_transport", "duer", "recepisse_dechets", "autre"]);
    expect(TYPES_PAR_PORTEE.client).toContain("attestation_louageur");
    expect(TYPES_PAR_PORTEE.client).not.toContain("duer");
  });

  it("règles de saisie (comme la base)", () => {
    expect(erreurDocPartage(doc({ type: "charte" }), 1)).toMatch(/non prévu/);
    expect(erreurDocPartage(doc({ portee: "client", type: "charte" }), 1)).toBe("Choisissez le client.");
    expect(erreurDocPartage(doc({ portee: "client", type: "attestation_louageur", client_id: 3 }), 1)).toBe("Choisissez le chauffeur.");
    expect(erreurDocPartage(doc({ type: "autre" }), 1)).toBe("Donnez un nom au document.");
    expect(erreurDocPartage(doc({}), 0)).toBe("Ajoutez au moins un fichier.");
    expect(erreurDocPartage(doc({}), 31)).toMatch(/30 fichiers/);
    expect(erreurDocPartage(doc({ portee: "client", type: "attestation_louageur", client_id: 3, chauffeur_id: 7 }), 2)).toBeNull();
  });

  it("titre : libellé, sinon type ; attestation de louageur avec le chauffeur", () => {
    expect(titreDocPartage(doc({ type: "licence_transport" }))).toBe("Licences de transport");
    expect(titreDocPartage(doc({ libelle: "DUER du 18/02/2026" }))).toBe("DUER du 18/02/2026");
    expect(titreDocPartage(doc({ type: "attestation_louageur", chauffeur_id: 7 }), () => "Andy Largitte")).toBe("Attestation de louageur : Andy Largitte");
  });

  it("chemin storage contrôlé par la base", () => {
    expect(cheminFichier("aaa", "bbb", "pdf")).toBe("d/aaa/bbb.pdf");
  });

  it("album : tri, monter / descendre, renumérotation", () => {
    const l = fichiersTries([fic("c", 2), fic("a", 0), fic("b", 1)]);
    expect(l.map((f) => f.id)).toEqual(["a", "b", "c"]);
    expect(deplacer(l, 2, -1).map((f) => [f.id, f.ordre])).toEqual([["a", 0], ["c", 1], ["b", 2]]);
    expect(deplacer(l, 0, -1).map((f) => f.id)).toEqual(["a", "b", "c"]);
    expect(nbFichiersTexte({ fichiers: l })).toBe("3 fichiers");
    expect(nbFichiersTexte({ fichiers: [l[0]!] })).toBe("1 fichier");
  });

  it("entreprise, client (avec fusion), dossiers triés par nom", () => {
    const docs = [
      doc({ id: "e", type: "duer" }),
      doc({ id: "f1", portee: "client", type: "charte", client_id: 1 }),
      doc({ id: "f2", portee: "client", type: "attestation_louageur", client_id: 9, client_effectif_id: 1, chauffeur_id: 4 }),
      doc({ id: "s", portee: "client", type: "protocole_securite", client_id: 2 }),
    ];
    expect(docsEntreprise(docs).map((d) => d.id)).toEqual(["e"]);
    expect(docsDuClient(docs, 1).map((d) => d.id)).toEqual(["f1", "f2"]);
    const noms: Record<string, string> = { 1: "Franciliane", 2: "STPS" };
    expect(dossiersClients(docs, (id) => noms[String(id)] ?? null).map((g) => [g.nom, g.docs.length])).toEqual([["Franciliane", 2], ["STPS", 1]]);
  });

  it("tri par type puis titre", () => {
    const t = trierDocsPartages([doc({ id: "b", type: "recepisse_dechets" }), doc({ id: "a", type: "licence_transport" }), doc({ id: "c", type: "duer" })]);
    expect(t.map((d) => d.id)).toEqual(["a", "c", "b"]);
  });

  it("aucun tiret long dans les libellés", () => {
    for (const p of ["entreprise", "client"] as const)
      for (const ty of TYPES_PAR_PORTEE[p]) expect(titreDocPartage(doc({ type: ty }))).not.toMatch(/[–—]/);
  });
});
