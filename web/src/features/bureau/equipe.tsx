/**
 * ÉQUIPE (Entreprise, Manu 09/12/2026) : Chauffeurs et Utilisateurs réunis en une section, une
 * ligne par personne (rapprochement par e-mail, insensible à la casse). La fiche réunit la fiche
 * chauffeur (s'il y en a une) et les accès (rôle, compte actif) du compte utilisateur (s'il y en
 * a un). Interface seulement : les deux tables restent distinctes, chaque champ s'enregistre
 * dans la sienne, avec les mêmes règles que les anciens écrans.
 */
import { useMemo, useState } from "react";
import { EntityList, PillBadge, type Pill } from "@/components/app/entity-list";
import { BrandOutlineButton } from "@/components/app/brand-button";
import { PageSection } from "@/components/app/page-section";
import { SectionHeader } from "@/components/app/section-header";
import { Sheet } from "@/components/app/sheet";
import type { Chauffeur, Utilisateur } from "@/lib/api/types";
import { FicheChamps, useCreation, useEntite, useFicheOuverte } from "./entity-screen";
import { useChauffeursSpec, useUtilisateursSpec } from "./referentiels";

interface Personne {
  cle: string;
  nom: string;
  email: string;
  chauffeur: Chauffeur | null;
  utilisateur: Utilisateur | null;
}

const cleEmail = (e: string | null | undefined) => String(e ?? "").trim().toLowerCase();

/** Une ligne par personne : comptes d'abord rapprochés de leur fiche chauffeur par e-mail. */
export function personnesEquipe(chauffeurs: readonly Chauffeur[], utilisateurs: readonly Utilisateur[]): Personne[] {
  const out: Personne[] = [];
  const parEmail = new Map<string, Personne>();
  for (const u of utilisateurs) {
    const p: Personne = { cle: `u:${u.id}`, nom: u.nom ?? "", email: u.email, chauffeur: null, utilisateur: u };
    out.push(p);
    if (cleEmail(u.email)) parEmail.set(cleEmail(u.email), p);
  }
  for (const c of chauffeurs) {
    const p = cleEmail(c.email) ? parEmail.get(cleEmail(c.email)) : undefined;
    if (p && !p.chauffeur) {
      p.chauffeur = c;
      p.nom = c.nom || p.nom;
    } else out.push({ cle: `c:${c.id}`, nom: c.nom, email: c.email ?? "", chauffeur: c, utilisateur: null });
  }
  return out.sort((a, b) => (a.nom || a.email).localeCompare(b.nom || b.email, "fr"));
}

export function EquipeSection({ page }: { page: string }) {
  const specC = useChauffeursSpec();
  const specU = useUtilisateursSpec();
  const c = useEntite(specC);
  const u = useEntite(specU);
  const [recherche, setRecherche] = useState("");
  const [ouverte, setOuverte] = useFicheOuverte<string>();
  const personnes = useMemo(() => personnesEquipe(c.query.data ?? [], u.query.data ?? []), [c.query.data, u.query.data]);
  const p = personnes.find((x) => x.cle === ouverte) ?? null;

  const creerC = useCreation(specC, (made) => {
    c.ajouter(made);
    setOuverte(`c:${made.id}`);
  });
  const creerU = useCreation(specU, (made) => {
    u.ajouter(made);
    setOuverte(`u:${made.id}`);
  });

  const pills = (x: Personne): Pill[] => [...(x.utilisateur ? (specU.pills?.(x.utilisateur) ?? []) : [{ label: "Sans compte", tone: "neutral" as const }]), ...(x.chauffeur ? (specC.pills?.(x.chauffeur) ?? []) : [])];
  const texte = (x: Personne) => [x.chauffeur ? specC.searchText(x.chauffeur) : "", x.utilisateur ? specU.searchText(x.utilisateur) : ""].join(" ");

  return (
    <PageSection page={page} id="equipe" titre="Équipe" nombre={personnes.length} recherche={{ valeur: recherche, onChange: setRecherche }}>
      <div className="flex flex-wrap gap-2">
        <BrandOutlineButton onClick={creerC.start} loading={creerC.creating}>
          Nouveau chauffeur
        </BrandOutlineButton>
        <BrandOutlineButton onClick={creerU.start} loading={creerU.creating}>
          Nouvel utilisateur
        </BrandOutlineButton>
      </div>
      <EntityList<Personne>
        label="Équipe"
        rows={c.query.data && u.query.data ? personnes : undefined}
        loading={c.query.isPending || u.query.isPending}
        error={c.query.isError || u.query.isError}
        onRetry={() => (void c.query.refetch(), void u.query.refetch())}
        rowKey={(x) => x.cle}
        columns={[
          { id: "nom", header: "Nom", cell: (x) => x.nom || x.email, sort: (x) => x.nom || x.email },
          { id: "email", header: "E-mail", cell: (x) => x.email, sort: (x) => x.email },
          { id: "etat", header: "Accès", cell: (x) => <span className="flex flex-wrap gap-1">{pills(x).map((pl) => <PillBadge key={pl.label} pill={pl} />)}</span> },
        ]}
        searchText={texte}
        recherche={recherche}
        cardTitle={(x) => x.nom || x.email}
        cardSubtitle={(x) => (x.nom ? x.email : "")}
        pills={pills}
        onOpen={(x) => setOuverte(x.cle)}
        openLabel={(x) => x.nom || x.email}
        emptyTitle="Personne dans l'équipe."
      />
      {p && (
        <Sheet open onOpenChange={(o) => !o && setOuverte(null)} title={p.nom || p.email} size="lg">
          {p.chauffeur && (
            <section className="flex flex-col gap-4" aria-label="Fiche chauffeur">
              <SectionHeader as="h3" title="Fiche chauffeur" />
              <FicheChamps spec={specC} row={p.chauffeur} patch={c.patch} />
              {specC.extra?.(p.chauffeur, { patch: (x) => c.patch(p.chauffeur!.id, x) })}
            </section>
          )}
          {p.utilisateur ? (
            <section className="flex flex-col gap-4 border-t pt-4" aria-label="Accès">
              <SectionHeader as="h3" title="Accès" />
              <FicheChamps spec={specU} row={p.utilisateur} patch={u.patch} />
              {specU.extra?.(p.utilisateur, { patch: (x) => u.patch(p.utilisateur!.id, x) })}
            </section>
          ) : (
            <p className="border-t pt-4 text-sm text-muted-foreground">Sans compte de connexion : créez un utilisateur avec le même e-mail pour lui ouvrir l'appli.</p>
          )}
        </Sheet>
      )}
      {creerC.ui}
      {creerU.ui}
    </PageSection>
  );
}
