/**
 * Saisies mises de côté (bon sur le téléphone, 13/12/2026) : une saisie refusée par le serveur
 * ne bloque plus la suite ; elle est dite EN CLAIR.
 * - chauffeur (son bon) : TOUTES les saisies refusées de ce téléphone (avec le numéro du bon
 *   concerné, qui a pu être validé ou signé entre-temps), avec « J'ai noté » ;
 * - bureau (bon d'un chauffeur) : celles que le téléphone du chauffeur a signalées (0057).
 * Rien si rien n'est refusé.
 */
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { SecondaryButton } from "@/components/app/secondary-button";
import { loadData } from "@/lib/api/queries";
import type { LettreVoiture } from "@/lib/api/types";
import { isDemoMode } from "@/lib/demo";
import { lettreDe, libelleOp, type Entree, type OpBon } from "@/lib/offline/bon-journal";
import { surEnvoiDuBon } from "@/lib/offline/bon-evenements";

interface MiseDeCote {
  seq: number;
  texte: string;
}

/** Toutes les saisies refusées de CE téléphone (pas seulement le bon ouvert : le bon concerné a pu
 *  être validé ou signé entre-temps), avec le numéro du bon quand il est connu. */
function useMisesDeCoteDuTelephone(actif: boolean): [MiseDeCote[], (seq: number) => void] {
  const [liste, setListe] = useState<MiseDeCote[]>([]);
  const lire = (bonLocal: typeof import("@/lib/offline/bon-local-instance").bonLocal) => {
    const v = bonLocal.vue();
    return bonLocal.misesDeCote().map((e: Entree) => {
      const lv = lettreDe(e.op, v);
      const numero = lv != null ? v.lvs[bonLocal.resoudre(lv)]?.numero : null;
      return { seq: e.seq!, texte: `${numero ? `${numero} : ` : ""}${libelleOp(e.op)} : ${e.erreur ?? "refusée"}` };
    });
  };
  useEffect(() => {
    if (!actif || isDemoMode()) return;
    let vivant = true;
    const relire = () =>
      void import("@/lib/offline/bon-local-instance")
        .then(({ bonLocal }) => vivant && setListe(lire(bonLocal)))
        .catch(() => undefined);
    relire();
    const quitter = surEnvoiDuBon(relire);
    return () => {
      vivant = false;
      quitter();
    };
  }, [actif]);
  const oublier = (seq: number) =>
    void import("@/lib/offline/bon-local-instance").then(async ({ bonLocal }) => {
      await bonLocal.oublier(seq);
      setListe(lire(bonLocal));
    });
  return [liste, oublier];
}

const quand = (iso: string) => new Date(iso).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

export function SaisiesNonEnregistrees({ lv, monEmail }: { lv: LettreVoiture | null; monEmail: string | null }) {
  const lvId = lv ? Number(lv.id) : null;
  const aMoi = !!lv && String(lv.owner_email ?? "").toLowerCase() === String(monEmail ?? "").toLowerCase();
  const [locales, oublier] = useMisesDeCoteDuTelephone(aMoi || lv?.owner_email == null);
  const duChauffeur = useQuery({
    queryKey: ["saisies-refusees", lvId],
    queryFn: async () => (await loadData()).listSaisiesRefusees(lvId!),
    enabled: lvId != null && lvId > 0 && !aMoi,
  });
  const serveur = aMoi ? [] : (duChauffeur.data ?? []);
  if (!locales.length && !serveur.length) return null;
  return (
    <div role="alert" className="rounded-xl border border-destructive/40 bg-status-expired-bg px-4 py-3 text-sm text-status-expired">
      {locales.length > 0 && (
        <>
          <p className="font-medium">{locales.length > 1 ? "Saisies non enregistrées" : "Saisie non enregistrée"}</p>
          <ul className="mt-1 flex flex-col gap-2">
            {locales.map((e) => (
              <li key={e.seq} className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-foreground">{e.texte}</span>
                <SecondaryButton onClick={() => oublier(e.seq)}>J'ai noté</SecondaryButton>
              </li>
            ))}
          </ul>
        </>
      )}
      {serveur.length > 0 && (
        <>
          <p className="font-medium">{serveur.length > 1 ? "Saisies du chauffeur non enregistrées" : "Saisie du chauffeur non enregistrée"}</p>
          <ul className="mt-1 flex flex-col gap-1">
            {serveur.map((s) => (
              <li key={s.id} className="text-foreground">
                {quand(s.created_at)} : {libelleOp(s.op as OpBon)} : {s.erreur}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
