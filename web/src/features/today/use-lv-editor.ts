/**
 * État de la lettre ouverte dans « Aujourd'hui » (port de front/ loadToday,
 * ensureLv, autosave) :
 * - ouverture : lettre demandée (depuis Mes lettres), sinon lettre préparée par
 *   le bureau (prefill.lv_id), sinon lettre du jour du chauffeur, sinon nouvelle
 *   lettre NON enregistrée (créée à la première saisie utile) ;
 * - nouvelle lettre : camion / client / contact du prefill, créneaux de la
 *   dernière lettre (sinon 07:00–16:00) ;
 * - chaque champ est enregistré à la volée (file hors ligne si pas de réseau) ;
 * - lettre signée : immuable (aucune écriture).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { Creneau, LettreVoiture, Prefill } from "@/lib/api/types";
import { loadData } from "@/lib/api/queries";
import { patchRemote } from "@/lib/offline/sync";
import { todayLocalIso } from "@/lib/format";
import { defaultCreneaux } from "./today-logic";

export type LvDraft = Partial<LettreVoiture> & { heures?: Creneau[] | null };

export interface OpenRequest {
  lvId?: LettreVoiture["id"];
  nouvelle?: boolean;
}

export function useLvEditor({ chauffeurId, ownerEmail, request }: { chauffeurId: number | null; ownerEmail: string | null; request: OpenRequest }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [lv, setLv] = useState<LettreVoiture | null>(null);
  const [draft, setDraft] = useState<LvDraft>({});
  const creating = useRef<Promise<LettreVoiture["id"]> | null>(null);
  const lvRef = useRef<LettreVoiture | null>(null);
  useEffect(() => {
    lvRef.current = lv;
  }, [lv]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    creating.current = null;
    try {
      const d = await loadData();
      let opened: LettreVoiture | null = null;
      let prefill: Partial<Prefill> = {};
      if (request.lvId != null) {
        opened = await d.getLv(request.lvId).catch(() => null);
      } else if (chauffeurId != null) {
        prefill = (await d.rpcPrefill(chauffeurId).catch(() => null)) ?? {};
        if (!request.nouvelle) {
          if (prefill.lv_id != null) opened = await d.getLv(prefill.lv_id).catch(() => null);
          if (!opened) opened = await d.getLvDuJour(chauffeurId).catch(() => null);
        }
      }
      let heures: Creneau[] | null = null;
      if (!opened) {
        const last = chauffeurId != null ? await d.rpcDernieresHeures(chauffeurId).catch(() => null) : null;
        heures = defaultCreneaux(last);
      }
      setLv(opened);
      setDraft(
        opened
          ? { ...opened }
          : {
              date_etablissement: todayLocalIso(),
              camion_id: prefill.camion_id ?? null,
              client_id: prefill.client_id ?? null,
              contact_id: prefill.contact_id ?? null,
              projet_id: prefill.projet_id ?? null,
              dest_identique: true,
              heures,
            },
      );
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [chauffeurId, request.lvId, request.nouvelle]);

  useEffect(() => {
    // Chargement de données à l'ouverture : l'état « chargement » est voulu ici.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const readOnly = lv?.statut === "signee";

  /** Crée la lettre à la première saisie utile (une seule création concurrente). */
  const ensureLv = useCallback(
    async (current: LvDraft): Promise<LettreVoiture["id"]> => {
      if (lvRef.current?.id != null) return lvRef.current.id;
      if (!creating.current) {
        creating.current = (async () => {
          const d = await loadData();
          const created = await d.createLv({
            date_etablissement: current.date_etablissement || todayLocalIso(),
            chauffeur_id: chauffeurId,
            owner_email: ownerEmail,
            camion_id: current.camion_id ?? null,
            client_id: current.client_id ?? null,
            projet_id: current.projet_id ?? null,
            contact_id: current.contact_id ?? null,
            statut: "en_cours",
            ...(current.heures && current.heures.length ? { heures: current.heures } : {}),
          } as Partial<LettreVoiture>);
          lvRef.current = created;
          setLv(created);
          return created.id;
        })();
      }
      return creating.current;
    },
    [chauffeurId, ownerEmail],
  );

  /** Enregistre des champs de la lettre (crée la lettre si besoin). */
  const save = useCallback(
    async (patch: LvDraft, opts: { createIfMissing?: boolean } = {}) => {
      if (readOnly) return;
      let next: LvDraft = {};
      setDraft((prev) => (next = { ...prev, ...patch }));
      if (!lvRef.current && opts.createIfMissing === false) return;
      const id = await ensureLv({ ...next, ...patch });
      await patchRemote("lettres_voiture", id, patch as Record<string, unknown>);
      setLv((prev) => (prev ? ({ ...prev, ...patch } as LettreVoiture) : prev));
    },
    [ensureLv, readOnly],
  );

  return { loading, error, reload: load, lv, draft, readOnly, save, ensureLv: () => ensureLv(draft), setLv };
}
