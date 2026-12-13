/**
 * Instance unique du bon sur le téléphone (hors démo), branchée sur le serveur (supabase-client) et
 * sur IndexedDB. Le compte est fixé par la session (empreinte de l'e-mail, jamais l'e-mail en clair
 * comme clé). Les envois partent au retour du réseau et toutes les 30 s.
 */
import * as live from "@/lib/api/supabase-client";
import { delaiAppel } from "@/lib/delai-demarrage";
import { setJournalLength } from "@/lib/sync-status";
import { signalerEvenementBon } from "./bon-evenements";
import { fixerSaisiesEnAttente } from "@/features/signature/sign-launcher";
import { creerBonLocal, stockageMemoire } from "./bon-local";
import { stockageIdb } from "./bon-local-idb";
import { isNetworkError } from "./outbox";

export const bonLocal = creerBonLocal({
  stockage: typeof indexedDB === "undefined" ? stockageMemoire() : stockageIdb,
  estReseau: isNetworkError,
  delaiLecture: () => delaiAppel(),
  session: async () => !!(await live.getSession().catch(() => null))?.access_token,
  distant: {
    getLv: (id) => live.getLv(id),
    getTours: (id) => live.getTours(id),
    getLignes: (id) => live.getLignes(id),
    updateLv: (id, p) => live.updateLv(id, p),
    creerTour: (uid, c) => live.creerTour(uid, c),
    updateTour: (id, p) => live.updateTour(id, p),
    deleteTour: (id) => live.deleteTour(id),
    creerLigne: (uid, c) => live.creerLigne(uid, c),
    updateLigne: (id, p) => live.updateLigne(id, p),
    deleteLigne: (id) => live.deleteLigne(id),
    valider: (id) => live.rpcLvTerminer(id),
    ouvrirBon: (ch) => live.rpcOuvrirBon(ch, false) as never,
    signalerRefus: (lv, op, erreur) => live.signalerSaisieRefusee(lv, op, erreur),
  },
});

fixerSaisiesEnAttente((lvId) => bonLocal.enAttente(lvId));
bonLocal.abonner((e) => {
  setJournalLength(bonLocal.enAttente());
  signalerEvenementBon(e);
});

let demarre = false;
/** Envoi au retour du réseau et toutes les 30 s (appelé une fois par la session). */
export function demarrerEnvois(): void {
  if (demarre || typeof window === "undefined") return;
  demarre = true;
  window.addEventListener("online", () => void bonLocal.envoyer());
  setInterval(() => void bonLocal.envoyer(), 30_000);
}
