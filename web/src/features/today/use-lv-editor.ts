/**
 * État de la lettre ouverte dans « Aujourd'hui » (port de front/ loadToday,
 * ensureLv, autosave) :
 * - ouverture (chantier numérotation, 0039) : lettre demandée (depuis Mes
 *   lettres), sinon « ouvrir mon bon » côté serveur (api.ouvrir_bon : lettre
 *   préparée du jour, bon en cours du jour avec tours, bon vierge sans tour,
 *   sinon nouveau bon) : la lettre a TOUJOURS son numéro dès l'ouverture ;
 * - hors ligne : saisie gardée localement (« Numéro attribué à la connexion »),
 *   puis rattachée au bon ouvert par le serveur à la reconnexion (un seul bon) ;
 * - bon terminé (« à signer », 0040) ou annulé : lecture seule ;
 * - nouvelle lettre : camion / client / contact du prefill, créneaux de la
 *   dernière lettre (sinon 07:00–16:00) ;
 * - chaque champ est enregistré à la volée (file hors ligne si pas de réseau) ;
 * - lettre signée : immuable (aucune écriture).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { BonOuvert, Creneau, LettreVoiture, Prefill } from "@/lib/api/types";
import { isNetworkError } from "@/lib/offline/outbox";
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
  /** Hors ligne : pas de bon serveur encore, numéro attribué à la reconnexion. */
  const [enAttente, setEnAttente] = useState(false);
  const [source, setSource] = useState<BonOuvert["source"] | null>(null);
  const pending = useRef<LvDraft>({});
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
      let neuf = false;
      setEnAttente(false);
      pending.current = {};
      if (request.lvId != null) {
        opened = await d.getLv(request.lvId).catch(() => null);
      } else if (chauffeurId != null) {
        try {
          const bon = await d.rpcOuvrirBon(chauffeurId, !!request.nouvelle);
          setSource(bon.source);
          neuf = bon.source === "nouveau";
          const { source: _source, ...lettre } = bon;
          opened = lettre as LettreVoiture;
        } catch (e) {
          if (!isNetworkError(e) && navigator.onLine !== false) throw e;
          // Hors ligne : bon local, numéro attribué à la reconnexion.
          setEnAttente(true);
          prefill = (await d.rpcPrefill(chauffeurId).catch(() => null)) ?? {};
        }
      }
      let heures: Creneau[] | null = null;
      if (!opened || (neuf && !(Array.isArray(opened.heures) && opened.heures.length))) {
        const last = chauffeurId != null ? await d.rpcDernieresHeures(chauffeurId).catch(() => null) : null;
        heures = defaultCreneaux(last);
      }
      if (opened && neuf && heures) {
        // Bon neuf sans créneaux : créneaux par défaut, enregistrés (comme à la création avant).
        opened = { ...opened, heures } as LettreVoiture;
        void patchRemote("lettres_voiture", opened.id, { heures }).catch(() => undefined);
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

  // Bon terminé (0040) : « à signer » sans signature engagée ; rouvrable.
  const termine = lv?.statut === "a_signer" && lv.documenso_document_id == null && !lv.signature_job_state;
  // Signature engagée (envoyée au client, document créé, enregistrement sur
  // place en cours) : plus rien de modifiable, comme une lettre signée
  // (incident bêta du 08/12/2026 : retour ajouté APRÈS l'envoi au client).
  const enSignature = !!lv && lv.statut !== "signee" && (lv.statut === "envoyee" || lv.documenso_document_id != null || (lv.signature_job_state === "recording" || lv.signature_job_state === "sending"));
  const readOnly = lv?.statut === "signee" || lv?.statut === "annulee" || termine || enSignature;

  /** Crée la lettre à la première saisie utile (une seule création concurrente). */
  const ensureLv = useCallback(
    async (current: LvDraft): Promise<LettreVoiture["id"]> => {
      if (lvRef.current?.id != null) return lvRef.current.id;
      if (!creating.current) {
        creating.current = (async () => {
          const d = await loadData();
          if (chauffeurId != null) {
            // Rattachement (après hors ligne) : le serveur rend le bon en cours ou
            // en ouvre un, numéroté ; jamais deux bons.
            const bon = await d.rpcOuvrirBon(chauffeurId, !!request.nouvelle);
            const { source: _source, ...lettre } = bon;
            lvRef.current = lettre as LettreVoiture;
            setLv(lettre as LettreVoiture);
            setEnAttente(false);
            return bon.id;
          }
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
        // Échec (hors ligne) : on pourra réessayer.
        creating.current.catch(() => {
          creating.current = null;
        });
      }
      return creating.current;
    },
    [chauffeurId, ownerEmail, request.nouvelle],
  );

  /** Enregistre des champs de la lettre (crée la lettre si besoin). */
  const save = useCallback(
    async (patch: LvDraft, opts: { createIfMissing?: boolean } = {}) => {
      if (readOnly) return;
      let next: LvDraft = {};
      setDraft((prev) => (next = { ...prev, ...patch }));
      if (!lvRef.current && opts.createIfMissing === false) return;
      let envoi: LvDraft = patch;
      if (!lvRef.current) {
        // Pas encore de bon (hors ligne) : on cumule, envoyé au rattachement.
        pending.current = { ...pending.current, ...patch };
        let id: LettreVoiture["id"];
        try {
          id = await ensureLv({ ...next, ...patch });
        } catch (e) {
          if (isNetworkError(e) || navigator.onLine === false) {
            setEnAttente(true);
            return;
          }
          throw e;
        }
        envoi = pending.current;
        pending.current = {};
        await patchRemote("lettres_voiture", id, envoi as Record<string, unknown>);
        setLv((prev) => (prev ? ({ ...prev, ...envoi } as LettreVoiture) : prev));
        return;
      }
      const id = await ensureLv({ ...next, ...patch });
      await patchRemote("lettres_voiture", id, envoi as Record<string, unknown>);
      setLv((prev) => (prev ? ({ ...prev, ...patch } as LettreVoiture) : prev));
    },
    [ensureLv, readOnly],
  );

  // Reconnexion : la saisie faite hors ligne est rattachée au bon du serveur.
  const draftRef = useRef(draft);
  useEffect(() => {
    draftRef.current = draft;
  }, [draft]);
  useEffect(() => {
    if (!enAttente) return;
    const rattacher = async () => {
      if (lvRef.current) return setEnAttente(false);
      try {
        const id = await ensureLv(draftRef.current);
        const envoi = pending.current;
        pending.current = {};
        if (Object.keys(envoi).length) await patchRemote("lettres_voiture", id, envoi as Record<string, unknown>);
      } catch {
        // toujours hors ligne : prochain événement « online »
      }
    };
    window.addEventListener("online", rattacher);
    return () => window.removeEventListener("online", rattacher);
  }, [enAttente, ensureLv]);

  return { loading, error, reload: load, lv, draft, readOnly, termine, enSignature, enAttente, source, save, ensureLv: () => ensureLv(draft), setLv };
}
