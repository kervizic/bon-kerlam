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
import { avecDelai, delaiAppel } from "@/lib/delai-demarrage";
import { surEnvoiDuBon } from "@/lib/offline/bon-evenements";

export type LvDraft = Partial<LettreVoiture> & { heures?: Creneau[] | null };

/** Compléments du bon local (pré-remplissage, horaires), demandés ensemble : 1,5 s au plus. */
const DELAI_COMPLEMENT_MS = 1500;
async function auPlusVite<T>(p: Promise<T>): Promise<T | null> {
  try {
    const r = await avecDelai(p, Math.min(DELAI_COMPLEMENT_MS, delaiAppel()));
    return r.ok ? r.valeur : null;
  } catch {
    return null;
  }
}
const prefillAuPlusVite = (d: { rpcPrefill(id: number): Promise<Partial<Prefill> | null> }, chauffeurId: number) =>
  auPlusVite(d.rpcPrefill(chauffeurId));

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

  /** Numéro du chargement en cours : une réponse tardive d'un chargement remplacé est ignorée. */
  const generation = useRef(0);

  /** Bon du serveur arrivé APRÈS le délai (réseau faible) : il remplace le bon local en attente ;
   *  la saisie faite entre-temps lui est rattachée. Toujours le même bon (règle 0056). */
  const adopter = useCallback((bon: BonOuvert, gen: number) => {
    if (gen !== generation.current || lvRef.current) return;
    const { source: src, ...reste } = bon;
    const lettre = reste as LettreVoiture;
    lvRef.current = lettre;
    setLv(lettre);
    setSource(src);
    setEnAttente(false);
    const envoi = pending.current;
    pending.current = {};
    setDraft({ ...lettre, ...envoi });
    if (Object.keys(envoi).length) void patchRemote("lettres_voiture", lettre.id, envoi as Record<string, unknown>).catch(() => undefined);
  }, []);

  const load = useCallback(async () => {
    const gen = ++generation.current;
    setLoading(true);
    setError(false);
    creating.current = null;
    try {
      const d = await loadData();
      let opened: LettreVoiture | null = null;
      let prefill: Partial<Prefill> = {};
      let neuf = false;
      // Horaires du dernier bon (bon neuf ou bon local) : demandés au plus tôt, en parallèle.
      let dernieres: Promise<Awaited<ReturnType<typeof d.rpcDernieresHeures>> | null> | null = null;
      setEnAttente(false);
      pending.current = {};
      if (request.lvId != null) {
        opened = await d.getLv(request.lvId).catch(() => null);
      } else if (chauffeurId != null) {
        try {
          // Réseau faible (13/12/2026) : 6 s au plus, puis bon local en attente ; la réponse du
          // serveur, si elle arrive, est reprise ensuite (adopter). Rien n'est créé par l'appli.
          const ouverture = d.rpcOuvrirBon(chauffeurId, !!request.nouvelle);
          const r = await avecDelai(ouverture, delaiAppel());
          if (r.ok) {
            const bon = r.valeur;
            setSource(bon.source);
            neuf = bon.source === "nouveau";
            const { source: _source, ...lettre } = bon;
            opened = lettre as LettreVoiture;
          } else {
            setEnAttente(true);
            void ouverture.then((bon) => adopter(bon, gen)).catch(() => undefined);
            dernieres = auPlusVite(d.rpcDernieresHeures(chauffeurId));
            prefill = (await prefillAuPlusVite(d, chauffeurId)) ?? {};
          }
        } catch (e) {
          if (!isNetworkError(e) && navigator.onLine !== false) throw e;
          // Hors ligne : bon local, numéro attribué à la reconnexion.
          setEnAttente(true);
          dernieres = auPlusVite(d.rpcDernieresHeures(chauffeurId));
          prefill = (await prefillAuPlusVite(d, chauffeurId)) ?? {};
        }
      }
      let heures: Creneau[] | null = null;
      if (!opened || (neuf && !(Array.isArray(opened.heures) && opened.heures.length))) {
        const last = chauffeurId != null ? await (dernieres ?? auPlusVite(d.rpcDernieresHeures(chauffeurId))) : null;
        heures = defaultCreneaux(last);
      }
      if (opened && neuf && heures) {
        // Bon neuf sans créneaux : créneaux par défaut, enregistrés (comme à la création avant).
        opened = { ...opened, heures } as LettreVoiture;
        void patchRemote("lettres_voiture", opened.id, { heures }).catch(() => undefined);
      }
      // Bon provisoire (ouvert sans réseau, identifiant négatif) : numéro attribué à la connexion.
      if (opened && Number(opened.id) < 0) setEnAttente(true);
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
  }, [chauffeurId, request.lvId, request.nouvelle, adopter]);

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

  // Bon sur le téléphone (13/12/2026) : le bon provisoire est relié au bon du serveur à l'envoi
  // (validation puis bon.ouvrir_bon) : on relit alors le bon (même saisie, vrai numéro).
  useEffect(
    () =>
      surEnvoiDuBon((e) => {
        const id = lvRef.current?.id;
        if (id != null && Number(id) < 0 && e.liens?.[String(id)] != null) void load();
      }),
    [load],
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
