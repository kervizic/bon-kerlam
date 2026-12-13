/**
 * Instance unique de la file d'écritures, branchée sur les fonctions de mise à
 * jour de data.ts (mêmes tables que front/ REMOTE_UPDATERS), et enregistrement
 * suivi par le badge de synchro (Envoi… / Enregistré / Hors ligne).
 */
import { loadData } from "@/lib/api/queries";
import { trackSave } from "@/lib/sync-status";
import { notifyError } from "@/lib/notify";
import { compteCourant } from "./compte-courant";
import { createOutbox, type Updater } from "./outbox";

export const outbox = createOutbox({
  compte: compteCourant,
  // Écriture refusée par le serveur (13/12/2026) : retirée de la file, dite en clair, tracée pour le bureau.
  onRefus: (op, err) => {
    const m = err && typeof err === "object" && "message" in err ? String((err as { message: unknown }).message) : "";
    notifyError(`Une modification n'a pas pu être enregistrée${m ? ` : ${m.slice(0, 160)}` : "."}`);
    void loadData()
      .then((d) => d.signalerSaisieRefusee(null, { table: op.table, rid: op.rid, patch: op.patch }, m || "Refusée"))
      .catch(() => undefined);
  },
  updaters: async () => {
    const d = await loadData();
    return {
      lettres_voiture: d.updateLv,
      tours: d.updateTour,
      tour_lignes: d.updateLigne,
      lv_prestations: d.updatePrestationLigne,
      prestations: d.updatePrestation,
      projets: d.updateProjet,
      clients: d.updateClient,
      contacts: d.updateContact,
      sites: d.updateSite,
      camions: d.updateCamion,
      chauffeurs: d.updateChauffeur,
      articles: d.updateArticle,
      utilisateurs: d.updateUtilisateur,
    } as unknown as Record<string, Updater>;
  },
});

/** Enregistre un champ (en ligne, sinon mis en file) en alimentant le badge. */
export function patchRemote(table: string, id: string | number, patch: Record<string, unknown>) {
  return trackSave(outbox.patchRemote(table, id, patch));
}
