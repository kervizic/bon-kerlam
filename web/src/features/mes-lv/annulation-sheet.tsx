/**
 * Annulation avec motif (0041, décision Manu 07/12/2026 : plus de brouillon ni
 * de corbeille). Toute lettre non signée s'ANNULE : numéro conservé, visible dans
 * « Annulées », plus modifiable. Partagée par « Mes lettres » (une ou plusieurs
 * lettres) et la page « Aujourd'hui » (la lettre ouverte).
 */
import { useState } from "react";
import { FormField, nativeControlClass } from "@/components/app/form-field";
import { Sheet } from "@/components/app/sheet";
import { Button } from "@/components/ui/button";
import { loadData } from "@/lib/api/queries";
import type { LettreVoiture, LvSupprimerLotResult } from "@/lib/api/types";
import { notifyError } from "@/lib/notify";
import { describeSelectionDeletion } from "./lv-list-logic";

export const MOTIFS_ANNULATION = [
  { value: "doublon", label: "Doublon" },
  { value: "erreur", label: "Erreur" },
  { value: "autre", label: "Autre" },
] as const;

export function motifLabel(code: string | null | undefined): string {
  return MOTIFS_ANNULATION.find((m) => m.value === code)?.label ?? code ?? "";
}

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
  const [motif, setMotif] = useState<string>("doublon");
  const [precision, setPrecision] = useState("");
  const [busy, setBusy] = useState(false);
  const plan = lvs ? describeSelectionDeletion(lvs) : null;
  const n = plan?.annulee.length ?? 0;

  const fermer = () => {
    setMotif("doublon");
    setPrecision("");
    onClose();
  };

  const confirmer = async () => {
    if (!lvs || !plan?.actionable) return fermer();
    setBusy(true);
    try {
      const res = await (await loadData()).rpcLvSupprimerLot(plan.annulee.map((lv) => lv.id), motif, precision.trim() || null);
      setMotif("doublon");
      setPrecision("");
      await onDone(res);
    } catch {
      notifyError("Annulation impossible. Vérifiez le réseau puis réessayez.");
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
      footer={
        <>
          <Button variant="secondary" onClick={fermer}>
            Garder
          </Button>
          <Button variant="destructive" className="text-destructive" disabled={!plan?.actionable} loading={busy} onClick={() => void confirmer()}>
            {n > 1 ? "Annuler les lettres" : "Annuler la lettre"}
          </Button>
        </>
      }
    >
      {plan?.needsMotif && (
        <div className="flex flex-col gap-4">
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-sm font-semibold">Motif</legend>
            <div role="radiogroup" aria-label="Motif de l'annulation" className="grid grid-cols-3 gap-2">
              {MOTIFS_ANNULATION.map((m) => (
                <Button
                  key={m.value}
                  role="radio"
                  aria-checked={motif === m.value}
                  variant="secondary"
                  // Choix courant : anneau orange (même jeton que les boutons principaux).
                  className={motif === m.value ? "font-semibold ring-2 ring-[color:var(--brand-outline)] ring-inset" : undefined}
                  onClick={() => setMotif(m.value)}
                >
                  {m.label}
                </Button>
              ))}
            </div>
          </fieldset>
          <FormField id="annulation_precision" label="Précision (facultatif)">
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
        </div>
      )}
    </Sheet>
  );
}
