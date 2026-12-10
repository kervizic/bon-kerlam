/**
 * Journal des partages (7 derniers jours) : création, ouvertures, envois par mail,
 * arrêt ; « Arrêter » sur un partage encore actif. Chauffeur : les siens ; bureau
 * (admin) : ceux d'un chauffeur. Rien si aucun partage.
 * Onglet Documents (Manu 10/12/2026 : « Passe la section partage a la fin et repliee stp. ») :
 * `repliable` = section de page repliée par défaut (repli mémorisé sur l'appareil, nombre de
 * partages affiché une fois repliée) ; contenu inchangé.
 */
import { PageSection } from "@/components/app/page-section";
import { SectionHeader } from "@/components/app/section-header";
import { TextAction } from "@/components/app/text-action";
import { StopCircle } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { confirm } from "@/components/app/confirm";
import { loadData } from "@/lib/api/queries";
import type { PartageResume } from "@/lib/api/data";
import { hhmm } from "./partage-dialog";

const plur = (n: number, un: string, plusieurs: string) => `${n} ${n > 1 ? plusieurs : un}`;

function etat(p: PartageResume): string {
  if (p.actif) return `Valable jusqu'à ${hhmm(p.expire_le)}`;
  if (p.arrete_le) return `Arrêté à ${hhmm(p.arrete_le)}`;
  return `Expiré à ${hhmm(p.expire_le)}`;
}

export function PartagesJournal({ chauffeurId = null, repliable = false }: { chauffeurId?: number | string | null; repliable?: boolean }) {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["partages", chauffeurId ?? "moi"],
    queryFn: async () => (await loadData()).listePartages(chauffeurId),
    refetchInterval: 60_000,
  });
  const partages = q.data ?? [];
  if (!partages.length) return null;

  const arreter = async (p: PartageResume) => {
    if (!(await confirm({ title: "Arrêter le partage ?", description: "Le lien et le QR code ne fonctionneront plus.", confirmLabel: "Arrêter", destructive: true }))) return;
    await (await loadData()).arreterPartage(p.id);
    await qc.invalidateQueries({ queryKey: ["partages"] });
  };

  const liste = (
    <ul className="flex flex-col gap-2" aria-label="Journal des partages">
      {partages.map((p) => {
        const mails = p.journal.filter((j) => j.evenement === "mail");
        return (
          <li key={p.id} className="flex items-start justify-between gap-3 rounded-xl border bg-card px-4 py-3">
            <span className="min-w-0 text-sm">
              <span className="block font-medium text-base">
                {new Date(p.cree_le).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" })} à {hhmm(p.cree_le)} · {plur(p.nb_documents, "document", "documents")}
              </span>
              <span className={p.actif ? "block text-foreground" : "block text-muted-foreground"}>{etat(p)}</span>
              <span className="block text-muted-foreground">{p.ouvertures ? plur(p.ouvertures, "ouverture", "ouvertures") : "Pas encore ouvert"}</span>
              {mails.map((m, i) => (
                <span key={i} className="block break-all text-muted-foreground">
                  E-mail à {m.destinataire} ({hhmm(m.le)}{m.par ? `, ${m.par}` : ""})
                </span>
              ))}
            </span>
            {p.actif && (
              <TextAction icon={StopCircle} tone="danger" className="-mr-3 shrink-0" onClick={() => void arreter(p)}>
                Arrêter
              </TextAction>
            )}
          </li>
        );
      })}
    </ul>
  );
  if (repliable)
    return (
      <PageSection page="documents" id="partages" titre="Partages" nombre={partages.length} replieeParDefaut>
        {liste}
      </PageSection>
    );
  return (
    <section aria-labelledby="partages-titre" className="flex flex-col gap-2">
      <SectionHeader id="partages-titre" title="Partages" />
      {liste}
    </section>
  );
}
