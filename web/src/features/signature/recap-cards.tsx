import { SecondaryButton } from "@/components/app/secondary-button";
/**
 * Récapitulatif détaillé des lettres avant signature (port de front/
 * buildRecapCard / renderSignatureRecap) : une carte TOUT DÉPLIÉE par lettre,
 * « <numéro> - <date> », lignes Client / Destinataire / Projet(s) / Heures,
 * prestations, puis chaque transport « chargement → déchargement » (Aller /
 * Retour distingués) avec ses marchandises ; « Aucun détail. » ; bouton
 * « Voir le PDF ». Chargement : « Chargement du récapitulatif… » ; échec
 * global : « Récapitulatif indisponible. ». Jamais de photos.
 */
import { ArrowRight, FileDown } from "lucide-react";
import { useEffect, useState } from "react";
import { loadData } from "@/lib/api/queries";
import { exportLvPdf } from "@/features/pdf/lv-pdf";
import type { LettreVoiture } from "@/lib/api/types";
import { TYPO } from "@/lib/typo";

type RecapLv = Pick<LettreVoiture, "id" | "numero" | "statut" | "chauffeur_id">;

interface RecapLigne {
  nom?: string;
  quantite_aff?: string;
  unite_aff?: string;
}
interface RecapTransport {
  chargement_nom?: string;
  chargement_adresse?: string;
  dechargement_nom?: string;
  dechargement_adresse?: string;
  sens_aff?: string;
  lignes?: RecapLigne[];
}
export interface LvRecap {
  lv?: { numero?: string; date?: string; expediteur?: string; destinataire?: string; projets_aff?: string; heures_aff?: string };
  prestations?: Array<{ libelle?: string; quantite_aff?: string; unite_aff?: string; materiel?: string }>;
  tours?: RecapTransport[];
}

const join = (...v: Array<string | undefined>) => v.filter(Boolean).join(" · ");

function Line({ k, v }: { k: string; v?: string | null }) {
  if (!v) return null;
  return (
    <div className="grid grid-cols-[6.5rem_1fr] gap-2 text-sm">
      <span className="text-muted-foreground">{k}</span>
      <span className="break-words">{v}</span>
    </div>
  );
}

export function RecapCard({ letter, recap }: { letter: RecapLv; recap: LvRecap | null }) {
  const lv = recap?.lv ?? {};
  const num = lv.numero || letter.numero || `#${letter.id}`;
  const projetsLabel = lv.projets_aff?.includes(",") ? "Projets" : "Projet";
  return (
    <article aria-label={`Récapitulatif ${num}`} className="flex flex-col gap-2 rounded-xl border bg-card p-3">
      <h3 className={TYPO.titreCarte}>
        {num}
        {lv.date ? ` - ${lv.date}` : ""}
      </h3>
      <Line k="Client" v={lv.expediteur} />
      <Line k="Destinataire" v={lv.destinataire} />
      <Line k={projetsLabel} v={lv.projets_aff} />
      <Line k="Horaires" v={lv.heures_aff} />
      {(recap?.prestations ?? []).map((p, i) => {
        const q = [p.quantite_aff, p.unite_aff].filter(Boolean).join(" ");
        return <Line key={`p${i}`} k="Prestation" v={`${p.libelle ?? ""}${p.materiel ? ` - ${p.materiel}` : ""}${q ? ` · ${q}` : ""}`} />;
      })}
      {(recap?.tours ?? []).map((t, i) => (
        <div key={`t${i}`} className="flex flex-col gap-1 rounded-xl border bg-card px-4 py-3 text-sm">
          {/* « Aller » retiré de l'écran (Manu 09/12/2026) ; « Retour » gardé. Le PDF (worker) n'est pas touché. */}
          {t.sens_aff && t.sens_aff !== "Aller" && <span className="text-sm font-medium text-muted-foreground">{t.sens_aff}</span>}
          <span className="flex flex-wrap items-center gap-1">
            {join(t.chargement_nom, t.chargement_adresse) || "-"}
            <ArrowRight className="size-3.5 shrink-0" aria-label="vers" />
            {join(t.dechargement_nom, t.dechargement_adresse) || "-"}
          </span>
          {(t.lignes ?? []).map((l, j) => {
            const q = [l.quantite_aff, l.unite_aff].filter(Boolean).join(" ");
            return (
              <span key={j} className="text-muted-foreground">
                {l.nom}
                {q ? ` · ${q}` : ""}
              </span>
            );
          })}
        </div>
      ))}
      {!recap?.lv && !recap?.tours?.length && !recap?.prestations?.length && <p className="text-sm text-muted-foreground">Aucun détail.</p>}
      <SecondaryButton leadingIcon={FileDown} className="self-start" onClick={() => void exportLvPdf(letter, letter.chauffeur_id ?? null)}>
        Voir le PDF
      </SecondaryButton>
    </article>
  );
}

export function RecapCards({ lvs }: { lvs: RecapLv[] }) {
  const [state, setState] = useState<{ status: "loading" | "ready" | "error"; recaps: Array<LvRecap | null> }>({ status: "loading", recaps: [] });
  useEffect(() => {
    let alive = true;
    void loadData()
      .then((d) => Promise.all(lvs.map((lv) => d.workerLvRecap(lv.id).then((r) => r as LvRecap).catch(() => null))))
      .then((recaps) => alive && setState({ status: "ready", recaps }))
      .catch(() => alive && setState({ status: "error", recaps: [] }));
    return () => {
      alive = false;
    };
  }, [lvs]);
  if (state.status === "loading") return <p className="text-sm text-muted-foreground">Chargement du récapitulatif…</p>;
  if (state.status === "error") return <p className="text-sm text-muted-foreground">Récapitulatif indisponible.</p>;
  return (
    <div className="flex flex-col gap-2" aria-label="Lettres à signer" role="group">
      {lvs.map((lv, i) => (
        <RecapCard key={String(lv.id)} letter={lv} recap={state.recaps[i] ?? null} />
      ))}
    </div>
  );
}
