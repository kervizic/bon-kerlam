/**
 * ÉQUIPE (Entreprise, Manu 09/12/2026) : Chauffeurs et Utilisateurs réunis en une section, une
 * ligne par personne (rapprochement par e-mail, insensible à la casse). La fiche réunit la fiche
 * chauffeur (s'il y en a une) et les accès (rôle, compte actif) du compte utilisateur (s'il y en
 * a un). Interface seulement : les deux tables restent distinctes, chaque champ s'enregistre
 * dans la sienne, avec les mêmes règles que les anciens écrans.
 * Création (Manu 10/12/2026) : UN seul « Ajouter une personne » ; la fiche crée le compte puis la
 * fiche chauffeur (`personne-logic.ts`).
 */
import { useMemo, useState } from "react";
import { EntityList, PillBadge, type Pill } from "@/components/app/entity-list";
import { AjouterButton } from "@/components/app/ajouter-button";
import { BrandOutlineButton } from "@/components/app/brand-button";
import { FormField, nativeControlClass } from "@/components/app/form-field";
import { SecondaryButton } from "@/components/app/secondary-button";
import { Checkbox } from "@/components/ui/checkbox";
import { loadData } from "@/lib/api/queries";
import { notifyError, notifySuccess } from "@/lib/notify";
import { ajouterPersonne, erreurFiche, FICHE_VIDE, type FichePersonne } from "./personne-logic";
import { PageSection } from "@/components/app/page-section";
import { SectionHeader } from "@/components/app/section-header";
import { Sheet } from "@/components/app/sheet";
import type { Chauffeur, Utilisateur } from "@/lib/api/types";
import { FicheChamps, useEntite, useFicheOuverte } from "./entity-screen";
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

  const [ajout, setAjout] = useState(false);

  const pills = (x: Personne): Pill[] => [...(x.utilisateur ? (specU.pills?.(x.utilisateur) ?? []) : [{ label: "Sans compte", tone: "neutral" as const }]), ...(x.chauffeur ? (specC.pills?.(x.chauffeur) ?? []) : [])];
  const texte = (x: Personne) => [x.chauffeur ? specC.searchText(x.chauffeur) : "", x.utilisateur ? specU.searchText(x.utilisateur) : ""].join(" ");

  return (
    <PageSection
      page={page}
      id="equipe"
      titre="Équipe"
      nombre={personnes.length}
      recherche={{ valeur: recherche, onChange: setRecherche }}
      action={<AjouterButton onClick={() => setAjout(true)}>Ajouter une personne</AjouterButton>}
      ouvrirSur={ouverte}
    >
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
      {ajout && (
        <AjouterPersonne
          chauffeurs={c.query.data ?? []}
          onFermer={() => setAjout(false)}
          onAjoutee={(compte, fiche) => {
            u.ajouter(compte);
            if (fiche) c.ajouter(fiche);
            setAjout(false);
            setOuverte(`u:${compte.id}`);
          }}
        />
      )}
    </PageSection>
  );
}

/** Fiche « Ajouter une personne » : nom, prénom, mobile, e-mail, rôle. Aucun mail envoyé. */
function AjouterPersonne({ chauffeurs, onFermer, onAjoutee }: { chauffeurs: readonly Chauffeur[]; onFermer: () => void; onAjoutee: (compte: Utilisateur, fiche: Chauffeur | null) => void }) {
  const [f, setF] = useState<FichePersonne>(FICHE_VIDE);
  const [occupe, setOccupe] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const change = (p: Partial<FichePersonne>) => {
    setF((x) => ({ ...x, ...p }));
    setMessage(null);
  };
  const enregistrer = async () => {
    setOccupe(true);
    try {
      const d = await loadData();
      // E-mail libre ? Vérifié sur la liste à jour des comptes, juste avant de créer.
      const comptes = await d.listUtilisateurs().catch(() => null);
      if (!comptes) return setMessage("Vérification de l'e-mail impossible. Vérifiez le réseau puis réessayez.");
      const erreur = erreurFiche(f, comptes);
      if (erreur) return setMessage(erreur);
      const ficheExistante = chauffeurs.some((ch) => String(ch.email ?? "").trim().toLowerCase() === f.email.trim().toLowerCase());
      const r = await ajouterPersonne(f, { creerCompte: d.createUtilisateur, creerFiche: d.createChauffeur, supprimerCompte: d.deleteUtilisateur }, ficheExistante);
      if (!r.ok) {
        notifyError(r.message);
        return setMessage(r.message);
      }
      notifySuccess("Personne ajoutée.");
      onAjoutee(r.compte, r.fiche);
    } finally {
      setOccupe(false);
    }
  };
  const champ = (cle: "nom" | "prenom" | "mobile" | "email", label: string, type: string, autre: Record<string, string>) => (
    <FormField label={label}>
      {(p) => <input {...p} {...autre} type={type} className={nativeControlClass} value={f[cle]} onChange={(e) => change({ [cle]: e.target.value } as Partial<FichePersonne>)} />}
    </FormField>
  );
  return (
    <Sheet
      open
      onOpenChange={(o) => !o && onFermer()}
      title="Ajouter une personne"
      footer={
        <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <SecondaryButton onClick={onFermer}>Annuler</SecondaryButton>
          <BrandOutlineButton loading={occupe} onClick={() => void enregistrer()}>
            Ajouter la personne
          </BrandOutlineButton>
        </div>
      }
    >
      <div className="flex flex-col gap-4 pb-2">
        <div className="grid gap-4 sm:grid-cols-2">
          {champ("nom", "Nom", "text", { autoComplete: "family-name" })}
          {champ("prenom", "Prénom", "text", { autoComplete: "given-name" })}
        </div>
        {champ("mobile", "Mobile", "tel", { autoComplete: "tel", inputMode: "tel" })}
        {champ("email", "E-mail", "email", { autoComplete: "email", inputMode: "email" })}
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-[length:var(--fs-body)] font-semibold">Rôle</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {(["chauffeur", "bureau"] as const).map((r) => (
              <label key={r} className="flex min-h-12 items-center gap-3 rounded-xl border px-3">
                <Checkbox checked={f[r]} onCheckedChange={(on) => change({ [r]: on === true } as Partial<FichePersonne>)} />
                {r === "chauffeur" ? "Chauffeur" : "Bureau"}
              </label>
            ))}
          </div>
        </fieldset>
        <p className="text-sm text-muted-foreground">L'e-mail sert à se connecter à l'appli. Chauffeur : crée aussi sa fiche chauffeur.</p>
        {message && (
          <p role="alert" className="text-sm font-medium text-destructive">
            {message}
          </p>
        )}
      </div>
    </Sheet>
  );
}
