/**
 * Pages du bureau (Manu 09/12/2026 : menus Lettres · Clients · Entreprise · Réglages).
 * - Clients : Clients, Articles, Prestations (à côté des Articles), Sites et chantiers (Sites
 *   puis Projets, l'ancien écran Projets).
 * - Entreprise : Équipe (Chauffeurs + Utilisateurs), Documents (entreprise + clients, une seule
 *   source avec la fiche du client), Camions.
 * Les sections reprennent les écrans existants (mêmes listes, fiches, créations).
 */
import { useState } from "react";
import { PageSection, SectionsPage } from "@/components/app/page-section";
import { DocumentsPartagesSections } from "@/features/documents/documents-partages";
import { usePartages } from "@/features/documents/partages-store";
import { ClientsPage, SitesPage } from "./clients-sites";
import { EquipeSection } from "./equipe";
import { ArticlesPage, CamionsPage, PrestationsPage, ProjetsPage } from "./referentiels";

export const SECTIONS_CLIENTS = [
  { id: "clients", titre: "Clients" },
  { id: "articles", titre: "Articles" },
  { id: "prestations", titre: "Prestations" },
  { id: "sites-chantiers", titre: "Sites et chantiers" },
] as const;

export const SECTIONS_ENTREPRISE = [
  { id: "equipe", titre: "Équipe" },
  { id: "documents", titre: "Documents" },
  { id: "camions", titre: "Camions" },
] as const;

function SitesEtChantiers() {
  const [recherche, setRecherche] = useState("");
  return (
    <PageSection page="clients" id="sites-chantiers" titre="Sites et chantiers" recherche={{ valeur: recherche, onChange: setRecherche }}>
      <SitesPage integre={{ recherche }} />
      <ProjetsPage integre={{ recherche }} />
    </PageSection>
  );
}

function DocumentsSection() {
  const [recherche, setRecherche] = useState("");
  const nombre = usePartages().length;
  return (
    <PageSection page="entreprise" id="documents" titre="Documents" nombre={nombre} recherche={{ valeur: recherche, onChange: setRecherche }}>
      <DocumentsPartagesSections edition niveau="h3" recherche={recherche} />
    </PageSection>
  );
}

export function ClientsBureauPage() {
  return (
    <SectionsPage
      route="clients"
      titre="Clients"
      sections={[
        { ...SECTIONS_CLIENTS[0], rendu: <ClientsPage section={{ page: "clients", id: "clients" }} /> },
        { ...SECTIONS_CLIENTS[1], rendu: <ArticlesPage section={{ page: "clients", id: "articles" }} /> },
        { ...SECTIONS_CLIENTS[2], rendu: <PrestationsPage section={{ page: "clients", id: "prestations" }} /> },
        { ...SECTIONS_CLIENTS[3], rendu: <SitesEtChantiers /> },
      ]}
    />
  );
}

export function EntrepriseBureauPage() {
  return (
    <SectionsPage
      route="entreprise"
      titre="Entreprise"
      sections={[
        { ...SECTIONS_ENTREPRISE[0], rendu: <EquipeSection page="entreprise" /> },
        { ...SECTIONS_ENTREPRISE[1], rendu: <DocumentsSection /> },
        { ...SECTIONS_ENTREPRISE[2], rendu: <CamionsPage section={{ page: "entreprise", id: "camions" }} /> },
      ]}
    />
  );
}
