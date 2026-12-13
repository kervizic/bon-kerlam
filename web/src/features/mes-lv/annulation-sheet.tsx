import { BrandButton } from "@/components/app/brand-button";
/**
 * Annulation avec motif (0041, décision Manu 07/12/2026 : plus de brouillon ni
 * de corbeille). Toute lettre non signée s'ANNULE : numéro conservé, visible dans
 * « Annulées », plus modifiable. Partagée par « Mes lettres » (une ou plusieurs
 * lettres) et la page « Aujourd'hui » (la lettre ouverte).
 */
import { useState } from "react";
import { FormField, nativeControlClass } from "@/components/app/form-field";
import { Sheet } from "@/components/app/sheet";
import { loadData } from "@/lib/api/queries";
import type { LettreVoiture, LvSupprimerLotResult } from "@/lib/api/types";
import { notifyError } from "@/lib/notify";
import { isNetworkError } from "@/lib/offline/outbox";
import { describeSelectionDeletion } from "./lv-list-logic";

export function AnnulationSheet({
  lvs,
  onClose,
  onDone,
}: {
  /** Lettres à annuler (null = fiche fermée). */
  lvs: LettreVoiture[] | null;
  onClose: () => void;
  onDone: (res: LvSupprimerLotResult) => void | Promise<void>;
}) {
  // Manu 09/12/2026 : plus de Doublon / Erreur / Autre, un seul motif facultatif en texte.
  const [precision, setPrecision] = useState("");
  const [busy, setBusy] = useState(false);
  const plan = lvs ? describeSelectionDeletion(lvs) : null;
  const n = plan?.annulee.length ?? 0;

  const fermer = () => {
    setPrecision("");
    onClose();
  };

  const confirmer = async () => {
    if (!lvs || !plan?.actionable) return fermer();
    setBusy(true);
    try {
      const res = await (await loadData()).rpcLvSupprimerLot(plan.annulee.map((lv) => lv.id), null, precision.trim() || null);
      setPrecision("");
      await onDone(res);
    } catch (e) {
      // Refus du serveur (ex. 0057 : le bureau n'annule pas le bon en cours d'un chauffeur) : son message.
      const m = !isNetworkError(e) && e && typeof e === "object" && "message" in e ? String((e as { message: unknown }).message) : "";
      notifyError(m || "Annulation impossible. Vérifiez le réseau puis réessayez.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={lvs !== null}
      onOpenChange={(o) => !o && fermer()}
      title={n > 1 ? `Annuler ${n} lettres ?` : `Annuler ${plan?.annulee[0]?.numero ?? "la lettre"} ?`}
      description={plan?.text}
      // Manu 09/12/2026 : « supprime Garder, la croix est plus intuitive » : un seul bouton.
      footer={
        <BrandButton tone="danger" className="w-full" disabled={!plan?.actionable} loading={busy} onClick={() => void confirmer()}>
          {n > 1 ? "Annuler les lettres" : "Annuler la lettre"}
        </BrandButton>
      }
    >
      {plan?.needsMotif && (
        <FormField id="annulation_precision" label="Motif (facultatif)">
          {(p) => (
            <input
              {...p}
              type="text"
              autoComplete="off"
              maxLength={200}
              className={nativeControlClass}
              placeholder="Ex. : saisie en double avec KER-03041"
              value={precision}
              onChange={(e) => setPrecision(e.target.value)}
            />
          )}
        </FormField>
      )}
    </Sheet>
  );
}
