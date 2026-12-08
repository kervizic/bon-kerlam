/**
 * Réglages bureau (port de front/ loadReglagesBureau, index.html:408-421) :
 * visibles seulement avec le rôle bureau ; enregistrés à la volée.
 * « Signature électronique » remplace « Documenso » (décision Manu).
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useProfile } from "@/app/session";
import { AutoField } from "@/components/app/auto-field";
import { loadData } from "@/lib/api/queries";
import { TYPO } from "@/lib/typo";

export function ReglagesBureau() {
  const qc = useQueryClient();
  const bureau = !!useProfile()?.roles.includes("bureau");
  const reglages = useQuery({ queryKey: ["reglages"], queryFn: async () => (await loadData()).listReglages(), enabled: bureau });
  if (!bureau) return null;
  const val = (cle: string) => reglages.data?.find((r) => r.cle === cle)?.valeur ?? null;
  const save = async (cle: string, v: string | null) => {
    await (await loadData()).upsertReglage(cle, v);
    await qc.invalidateQueries({ queryKey: ["reglages"] });
  };
  return (
    <section aria-labelledby="reglages-bureau" className="flex flex-col gap-3 rounded-xl border bg-card p-4 md:p-5">
      <h2 id="reglages-bureau" className={TYPO.titreSection}>
        Réglages bureau
      </h2>
      {reglages.isPending ? (
        <p className="text-sm text-muted-foreground">Chargement…</p>
      ) : (
        <div className="flex flex-col gap-4">
          <AutoField label="Envoi en signature automatique (déconseillé - reste manuel par défaut)" type="checkbox" value={val("signature_envoi_auto") === "true"} onSave={(v) => save("signature_envoi_auto", v === true ? "true" : "false")} />
          <AutoField label="Copie des mails de signature électronique (e-mail)" type="email" value={val("documenso_cc_contact")} onSave={(v) => save("documenso_cc_contact", (v as string | null) ?? null)} />
          <AutoField label="Alerte échéance (jours avant)" type="number" min={1} value={val("alerte_jours")} onSave={(v) => save("alerte_jours", v == null ? null : String(v))} />
        </div>
      )}
    </section>
  );
}
