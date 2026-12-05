/**
 * Section « Documents » de la fiche Chauffeur (port de front/ beta.38.1,
 * mountChauffeurDocs) : ADMIN SEUL (le bureau ne la voit pas), chargée à
 * l'ouverture de la fiche ; cartes par document (type, n°, expiration,
 * pastille) et échéances Carte CQC / Carte conducteur en lecture seule.
 * L'ajout / la modification / la suppression par l'admin restent à porter
 * (PARITE-BUREAU.md, B10).
 */
import { useQuery } from "@tanstack/react-query";
import { PillBadge, type Pill } from "@/components/app/entity-list";
import { loadData } from "@/lib/api/queries";
import type { Chauffeur } from "@/lib/api/types";
import { docTitle, expiryStatus, formatDateFr, sortDocs } from "@/lib/logic/doc-store";

const pillOf = (iso: string | null | undefined): Pill | null => {
  const s = expiryStatus(iso);
  if (s === "expired") return { label: "Expiré", tone: "expired" };
  if (s === "soon") return { label: "Bientôt", tone: "soon" };
  return null;
};

export function ChauffeurDocuments({ chauffeur }: { chauffeur: Chauffeur }) {
  const docs = useQuery({
    queryKey: ["bureau", "documents-chauffeur", chauffeur.id],
    queryFn: async () => (await loadData()).listDocumentsChauffeur(null, chauffeur.id),
  });
  const list = sortDocs((docs.data ?? []) as unknown as Parameters<typeof sortDocs>[0]) as unknown as NonNullable<typeof docs.data>;
  const exp = (type: string) => list.find((d) => d.type === type)?.expiration ?? null;
  return (
    <section aria-labelledby={`docs-${chauffeur.id}`} className="flex flex-col gap-2">
      <h3 id={`docs-${chauffeur.id}`} className="text-sm font-medium">
        Documents
      </h3>
      {docs.isPending ? (
        <p className="text-sm text-muted-foreground">Chargement…</p>
      ) : docs.isError ? (
        <p className="text-sm text-status-expired">Documents indisponibles.</p>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            Carte CQC : {exp("fco_fimo") ? `Exp. ${formatDateFr(exp("fco_fimo"))}` : "-"} · Carte conducteur : {exp("carte_conducteur") ? `Exp. ${formatDateFr(exp("carte_conducteur"))}` : "-"}
          </p>
          {list.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucun document.</p>
          ) : (
            <ul className="flex flex-col gap-1">
              {list.map((d) => {
                const pill = pillOf(d.expiration);
                return (
                  <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/60 px-3 py-2 text-sm">
                    <span className="font-medium">{docTitle(d as unknown as Parameters<typeof docTitle>[0])}</span>
                    <span className="flex items-center gap-2 text-muted-foreground">
                      {d.numero ? `N° ${d.numero}` : null}
                      {d.expiration ? ` Exp. ${formatDateFr(d.expiration)}` : null}
                      {pill && <PillBadge pill={pill} />}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
