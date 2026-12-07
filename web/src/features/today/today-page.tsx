/**
 * « Aujourd'hui » : la lettre de voiture du jour (port de front/ #view-today).
 * En-tête : numéro (ou « Brouillon »), date, camion, client (+ adresse si la
 * société en a plusieurs), contact, destinataire, projets, heures. Libellés AU-
 * DESSUS des champs (mobile), enregistrement automatique sans bouton, champs
 * manquants en rouge, blocage seulement à la signature, lettre signée immuable.
 */
import { useQueryClient } from "@tanstack/react-query";
import { Clock, Pencil, FileDown, Lock, PenLine, Plus, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { BrandButton } from "@/components/app/brand-button";
import { FormField, nativeControlClass } from "@/components/app/form-field";
import { InfoPopover } from "@/components/app/info-popover";
import { ErrorState, LoadingState } from "@/components/app/page-state";
import { Sheet } from "@/components/app/sheet";
import { SyncBadge } from "@/components/app/sync-badge";
import { Button } from "@/components/ui/button";
import { lvCompleteness } from "@/lib/logic/completeness";
import { notifyInfo, notifyError, notifySuccess } from "@/lib/notify";
import {
  loadData,
  queryKeys,
  useCamionsQuery,
  useChauffeurQuery,
  useClientAdressesQuery,
  useClientsQuery,
  useContactsQuery,
  useLvProjetsQuery,
  useProjetsQuery,
  useArticlesQuery,
  useSitesQuery,
  usePrestationsQuery,
  useMaterielsQuery,
} from "@/lib/api/queries";
import type { Creneau, LettreVoiture } from "@/lib/api/types";
import { useProfile } from "@/app/session";
import { schedulePdfCacheRefresh } from "@/features/pdf/lv-pdf";
import { getSyncSnapshot, subscribeSync } from "@/lib/sync-status";
import { exportLvPdf } from "@/features/pdf/lv-pdf";
import { startSignature } from "@/features/signature/sign-launcher";
import { describeSelectionDeletion, signatureManageState } from "@/features/mes-lv/lv-list-logic";
import { EntityCombobox, type EntityOption } from "./entity-combobox";
import {
  adresseLabel,
  clientDisplayName,
  clientSearchText,
  collectCreneaux,
  creneauxForDisplay,
  defaultAdresseId,
  projetLabel,
  sortProjets,
} from "./today-logic";
import { Prestations } from "./prestations";
import { Tours } from "./tours";
import { recentsKey } from "./recents";
import { HELP } from "@/lib/help-texts";
import { peutModifier } from "@/lib/logic/droits";
import { QC_SPECS } from "./quick-create";
import { openQuickCreate } from "./quick-create-host";
import { linePhotos } from "@/features/photos/line-photos-store";
import { useLvEditor, type OpenRequest } from "./use-lv-editor";

const idStr = (v: unknown) => (v == null ? "" : String(v));
const toId = (v: string) => (v === "" ? null : Number(v));

export function TodayPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const profile = useProfile();
  const request = (location.state ?? {}) as OpenRequest;
  const chauffeur = useChauffeurQuery(profile?.email);
  const chauffeurReady = !profile?.email || chauffeur.isFetched;
  const camions = useCamionsQuery();
  const clients = useClientsQuery();
  const contacts = useContactsQuery();
  const projets = useProjetsQuery();
  const articles = useArticlesQuery();
  const sites = useSitesQuery();
  const prestationsRef = usePrestationsQuery();
  const materiels = useMaterielsQuery();

  const driverKey = (chauffeur.data?.id as number | undefined) ?? null;
  const editor = useLvEditor({
    chauffeurId: (chauffeur.data?.id as number | undefined) ?? null,
    ownerEmail: profile?.email ?? null,
    request,
  });
  const { lv, draft, readOnly, save } = editor;
  const clientId = draft.client_id ?? null;
  const adresses = useClientAdressesQuery(clientId);
  const destClientId = draft.dest_identique === false ? (draft.destinataire_client_id ?? null) : null;
  const destAdresses = useClientAdressesQuery(destClientId);
  const lvProjets = useLvProjetsQuery(lv?.id);
  // Clé stable des blocs Tours / Prestations : quand le brouillon devient une
  // lettre (première saisie), on NE remonte PAS les blocs en pleine saisie
  // (cause du test instable des prestations) ; ouvrir une autre lettre, si.
  const currentId = lv?.id == null ? null : String(lv.id);
  const [blocks, setBlocks] = useState<{ id: string | null; key: string }>({ id: currentId, key: currentId ?? "nouvelle" });
  if (blocks.id !== currentId) setBlocks({ id: currentId, key: blocks.id == null && currentId != null ? blocks.key : (currentId ?? `nouvelle-${blocks.key}`) });
  // PDF hors ligne de la lettre ouverte régénéré après chaque enregistrement.
  const chauffeurIdForPdf = (lv?.chauffeur_id as number | null | undefined) ?? null;
  useEffect(() => {
    if (!lv) return;
    schedulePdfCacheRefresh(lv, chauffeurIdForPdf);
    return subscribeSync(() => {
      const s = getSyncSnapshot();
      if (s.pendingSaves === 0) schedulePdfCacheRefresh(lv, chauffeurIdForPdf);
    });
  }, [lv, chauffeurIdForPdf]);

  const [creneaux, setCreneaux] = useState<Creneau[]>([]);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [projetSaisie, setProjetSaisie] = useState(0);
  const [showMissing, setShowMissing] = useState(false);
  const creneauTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Créneaux repris à l'ouverture d'une lettre (puis édités localement).
  const openedKey = editor.loading ? null : String(lv?.id ?? "nouvelle");
  const [creneauxKey, setCreneauxKey] = useState<string | null>(null);
  if (openedKey !== null && openedKey !== creneauxKey) {
    setCreneauxKey(openedKey);
    setCreneaux(creneauxForDisplay(draft.heures));
  }

  // Photos par ligne : contexte (lettre, auteur) et chargement à l'ouverture.
  useEffect(() => {
    linePhotos.setContext(lv, profile?.email ?? null);
  }, [lv, profile?.email]);
  const lvKey = lv?.id ?? null;
  useEffect(() => {
    void linePhotos.loadLv(lvKey == null ? null : ({ id: lvKey } as LettreVoiture));
    // la lettre complète (statut, numéro) est reprise par setContext
  }, [lvKey]);

  // Société à 0 ou 1 adresse : l'adresse est enregistrée d'office.
  useEffect(() => {
    if (!adresses.data || !lv || readOnly) return;
    if (adresses.data.length <= 1) {
      const only = adresses.data[0]?.id ?? null;
      if ((lv.client_adresse_id ?? null) !== only) void save({ client_adresse_id: only }, { createIfMissing: false });
    }
  }, [adresses.data, lv, readOnly, save]);

  const camionOptions: EntityOption[] = useMemo(
    () => (camions.data ?? []).filter((c) => c.actif !== false).map((c) => ({ value: String(c.id), label: c.immatriculation })),
    [camions.data],
  );
  const clientOptions: EntityOption[] = useMemo(
    () =>
      (clients.data ?? [])
        .filter((c) => c.actif !== false)
        .map((c) => ({ value: String(c.id), label: clientDisplayName(c), search: clientSearchText(c) })),
    [clients.data],
  );
  const contactOptions: EntityOption[] = useMemo(
    () =>
      (contacts.data ?? [])
        .filter((c) => clientId == null || String(c.client_id) === String(clientId))
        .map((c) => ({ value: String(c.id), label: c.nom })),
    [contacts.data, clientId],
  );

  const refs = { clients: clients.data ?? [], contacts: contacts.data ?? [] };
  const missing = lvCompleteness(
    { ...draft, client_id: draft.client_id ?? null } as Parameters<typeof lvCompleteness>[0],
    [],
    refs as unknown as Parameters<typeof lvCompleteness>[2],
  );
  const miss = (code: string) => showMissing && missing.some((m) => m.code === code || m.code.startsWith(code + "_"));

  if (!chauffeurReady || editor.loading) return <LoadingState label="Ouverture de la lettre…" />;
  if (editor.error) return <ErrorState title="Impossible d'ouvrir la lettre" onRetry={() => void editor.reload()} />;

  const saveField = (patch: Partial<LettreVoiture>) =>
    save(patch).catch(() => notifyError("Modification non enregistrée. Vérifiez le réseau puis réessayez."));

  const onClient = (v: string) => {
    // Même client re-choisi : rien ne change (ni adresse, ni contact, ni projets).
    if (String(clientId ?? "") === v) return;
    const id = toId(v);
    const patch: Partial<LettreVoiture> = { client_id: id, client_adresse_id: null };
    // Le contact qui n'appartient pas au nouveau client est retiré.
    const ct = (contacts.data ?? []).find((c) => String(c.id) === String(draft.contact_id));
    if (ct && String(ct.client_id) !== v) patch.contact_id = null;
    void saveField(patch);
    void retirerProjetsAncienClient(id);
  };

  /**
   * Le numéro KER est attribué par le serveur à l'insertion du PREMIER tour : la
   * lettre détenue par l'écran (copie reçue à sa création) est relue pour que le
   * sous-titre passe de « Brouillon » au numéro sans recharger la page.
   */
  const relireNumero = async (lvId: LettreVoiture["id"]) => {
    if (lv?.numero) return;
    const frais = await (await loadData()).getLv(lvId).catch(() => null);
    if (frais?.numero) editor.setLv((prev) => (prev && !prev.numero ? ({ ...prev, numero: frais.numero } as LettreVoiture) : prev));
  };

  /**
   * Décision Manu (07/12/2026) : « les projets sont attitrés au client, on les
   * vire ». Au changement de client, les projets de la lettre qui n'appartiennent
   * pas au nouveau client (tous si le client est vidé) sont retirés, par l'appel
   * existant `unlinkLvProjet`, avec un message discret. Jamais sur une lettre non
   * modifiable. Hors ligne : ce retrait n'entre pas dans la file (elle ne
   * connaît que les modifications de lignes) ; on le dit, les pastilles restent
   * retirables à la main.
   */
  const retirerProjetsAncienClient = async (nouveau: number | null) => {
    if (readOnly || !lv) return; // pas encore de lettre : aucun projet lié
    const aRetirer = linked.filter((pr) => nouveau == null || String(pr.client_id) !== String(nouveau));
    if (!aRetirer.length) return;
    const d = await loadData();
    let n = 0;
    let echec = false;
    for (const pr of aRetirer) {
      try {
        await d.unlinkLvProjet(lv.id, pr.id);
        n++;
      } catch {
        echec = true;
      }
    }
    await qc.invalidateQueries({ queryKey: ["lv-projets", lv.id] });
    if (n) notifyInfo(n > 1 ? `${n} projets retirés : ils appartenaient à l'ancien client` : "1 projet retiré : il appartenait à l'ancien client");
    if (echec) notifyError("Projets de l'ancien client non retirés (hors ligne ?) : retirez-les depuis leurs pastilles une fois reconnecté.");
  };

  const scheduleCreneaux = (rows: Creneau[]) => {
    setCreneaux(rows);
    if (creneauTimer.current) clearTimeout(creneauTimer.current);
    creneauTimer.current = setTimeout(() => {
      const heures = collectCreneaux(rows);
      // Pas de lettre et aucun créneau : rien n'est créé (pas de brouillon vide).
      if (!lv && !heures.length) return;
      void saveField({ heures: heures.length ? heures : null });
    }, 600);
  };

  const sign = () => {
    if (!lv) return;
    if (signatureManageState(lv)) return startSignature([lv]);
    if (missing.length) {
      setShowMissing(true);
      document.getElementById("lv-completeness")?.scrollIntoView({ block: "center", behavior: "smooth" });
      return;
    }
    startSignature([lv]);
  };

  const plan = lv ? describeSelectionDeletion([lv]) : null;
  const linkedIds = new Set((lvProjets.data ?? []).map(String));
  const clientProjets = sortProjets((projets.data ?? []).filter((p) => clientId != null && String(p.client_id) === String(clientId)));
  const linked = sortProjets((projets.data ?? []).filter((p) => linkedIds.has(String(p.id))));
  // Droits de la migration 0018 (bureau : tout ; chauffeur : ce qu'il a créé).
  const peutModifierProjet = (pr: { created_by?: string | null }) => peutModifier(pr, profile);
  /** Ajoute / retire un projet de la lettre (même appel que l'ancienne fiche « Projets de la lettre »). */
  const toggleProjet = async (projetId: string, on: boolean) => {
    try {
      const d = await loadData();
      const id = await editor.ensureLv();
      if (on) await d.linkLvProjet(id, projetId);
      else await d.unlinkLvProjet(id, projetId);
      await qc.invalidateQueries({ queryKey: ["lv-projets", id] });
    } catch (err) {
      const status = (err as { status?: number })?.status;
      notifyError(status === 403 || status === 409 ? "Lettre signée : projets non modifiables." : "Modification impossible. Réessayez dans un instant.");
    }
  };
  /** Création par saisie : SEUL chemin existant (fiche rapide « projet », QC_SPECS.projet.create : client + nom), puis ajout à la lettre. */
  const creerProjet = async (text: string) => {
    if (clientId == null || !text.trim()) return;
    try {
      const made = await QC_SPECS.projet.create({ nom: text.trim(), adresse: "", _client_id: clientId as number });
      await qc.invalidateQueries({ queryKey: [QC_SPECS.projet.store] });
      await toggleProjet(String(made.id), true);
    } catch {
      notifyError("Création du projet impossible. Réessayez dans un instant.");
    }
  };

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4 pb-20 md:pb-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 id="page-title" className="text-2xl font-semibold">
            Aujourd'hui
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {lv?.numero ? <span className="font-medium text-foreground">{lv.numero}</span> : "Brouillon"}
          </p>
        </div>
        <div className="flex items-center gap-1">
          <SyncBadge />
          <Button variant="ghost" size="icon" aria-label="Exporter en PDF" disabled={!lv} onClick={() => void exportLvPdf(lv, (chauffeur.data?.id as number | undefined) ?? null)}>
            <FileDown />
          </Button>
          {lv && !readOnly && (
            <Button variant="ghost" size="icon" aria-label={lv.numero ? "Annuler la lettre" : "Supprimer le brouillon"} className="text-destructive" onClick={() => setDeleteOpen(true)}>
              <Trash2 />
            </Button>
          )}
        </div>
      </div>

      {readOnly && (
        <p className="flex items-center gap-2 rounded-xl border bg-status-ok-bg px-4 py-3 text-sm text-status-ok">
          <Lock className="size-4 shrink-0" aria-hidden="true" />
          Lettre signée : elle n'est plus modifiable.
        </p>
      )}

      {showMissing && missing.length > 0 && (
        <div id="lv-completeness" role="alert" className="rounded-xl border border-destructive/40 bg-status-expired-bg px-4 py-3 text-sm text-status-expired">
          <p className="font-medium">À compléter avant la signature :</p>
          <ul className="mt-1 list-disc pl-5">
            {missing.map((m) => (
              <li key={m.code}>
                <a href={m.anchor} onClick={(e) => (e.preventDefault(), document.querySelector<HTMLElement>(m.anchor)?.focus())} className="underline underline-offset-2">
                  {m.label}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}

      <section aria-label="En-tête de la lettre" className="flex flex-col gap-4 rounded-xl border bg-card p-4 md:p-5">
        <FormField id="f-date" label="Date" missing={miss("date")} required info={HELP.date}>
          {(p) => (
            <input
              {...p}
              type="date"
              className={nativeControlClass}
              disabled={readOnly}
              value={draft.date_etablissement ?? ""}
              onChange={(e) => void saveField({ date_etablissement: e.target.value || undefined })}
            />
          )}
        </FormField>

        <FormField id="f_camion_search" label="Camion" info={HELP.camion}>
          {(p) => <EntityCombobox recents={recentsKey("camion", driverKey)} id={p.id} options={camionOptions} value={idStr(draft.camion_id)} disabled={readOnly} onChange={(v) => void saveField({ camion_id: toId(v) })} />}
        </FormField>

        <FormField id="f_client_search" label="Client" missing={miss("client")} required info={HELP.client}>
          {(p) => (
            <EntityCombobox
              recents={recentsKey("client", driverKey)}
              id={p.id}
              invalid={p["aria-invalid"]}
              options={clientOptions}
              value={idStr(clientId)}
              disabled={readOnly}
              onChange={onClient}
              createLabel={(q) => `Créer un client « ${q} »`}
              entityName="le client"
              onCreate={(text) => void openQuickCreate({ entity: "client", text }).then((id) => id != null && onClient(String(id)))}
              onEdit={() => {
                const c = (clients.data ?? []).find((x) => String(x.id) === String(clientId));
                if (c) void openQuickCreate({ entity: "client", edit: { id: c.id, values: { raison_sociale: c.raison_sociale, adresse: c.adresse, siren: c.siren } } });
              }}
            />
          )}
        </FormField>

        {(adresses.data?.length ?? 0) > 1 && (
          <FormField id="f-client-adresse" label="Adresse" info={HELP.adresse_etablissement}>
            {(p) => (
              <select
                {...p}
                  className={nativeControlClass}
                disabled={readOnly}
                value={idStr(draft.client_adresse_id ?? defaultAdresseId(adresses.data ?? []))}
                onChange={(e) => void saveField({ client_adresse_id: toId(e.target.value) })}
              >
                {(adresses.data ?? []).map((a) => (
                  <option key={a.id} value={String(a.id)}>
                    {adresseLabel(a)}
                  </option>
                ))}
              </select>
            )}
          </FormField>
        )}

        <FormField id="f_projet_search" label="Projets" info={HELP.projet}>
          {(p) => (
            // Champ où l'on tape (comme Contact / Client) : toucher un projet l'ajoute,
            // toucher un projet coché le retire ; saisie inconnue : « Créer « texte » ».
            <div className="flex flex-col gap-2">
              <EntityCombobox
                // Remonté après chaque ajout / retrait : la saisie se vide (le projet est en pastille).
                key={projetSaisie}
                id={p.id}
                options={clientProjets.map((x) => ({ value: String(x.id), label: projetLabel(x), search: `${x.nom ?? ""} ${x.adresse ?? ""}` }))}
                value=""
                marked={linkedIds}
                placeholder={clientId == null ? "Choisissez d'abord un client" : "Projet (facultatif)"}
                disabled={readOnly || clientId == null}
                onChange={(v) => {
                  if (!v) return;
                  setProjetSaisie((k) => k + 1);
                  void toggleProjet(v, !linkedIds.has(v));
                }}
                createLabel={(q) => `Créer « ${q} »`}
                onCreate={
                  readOnly
                    ? undefined
                    : (text) => {
                        setProjetSaisie((k) => k + 1);
                        void creerProjet(text);
                      }
                }
                emptyListText="Aucun projet pour ce client - tapez un nom pour en créer un"
              />
              {linked.length > 0 && (
                <ul aria-label="Projets de la lettre" className="flex flex-wrap gap-2">
                  {linked.map((pr) => (
                    <li key={pr.id} className="flex max-w-full min-w-0 items-center rounded-full bg-muted text-sm">
                      {!readOnly && peutModifierProjet(pr) ? (
                        // Le nom est l'action « Modifier » (comme « Modifier le contact ») :
                        // c'est là qu'on complète l'adresse d'un projet créé en tapant.
                        <button
                          type="button"
                          aria-label={`Modifier le projet ${projetLabel(pr)}`}
                          onClick={() =>
                            void openQuickCreate({
                              entity: "projet",
                              clientId: clientId as number | null,
                              edit: { id: pr.id, values: { nom: pr.nom ?? null, adresse: pr.adresse ?? null } },
                            })
                          }
                          className="flex min-h-12 min-w-0 items-center gap-2 rounded-full pr-1 pl-3 text-left outline-none hover:bg-hover focus-visible:ring-1 focus-visible:ring-[color:var(--focus-ring)]"
                        >
                          <span className="min-w-0 break-words">{projetLabel(pr)}</span>
                          <Pencil className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                        </button>
                      ) : (
                        <span className="min-w-0 py-1 pl-3 break-words">{projetLabel(pr)}</span>
                      )}
                      {!readOnly && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="-my-1 shrink-0 rounded-full"
                          aria-label={`Retirer le projet ${projetLabel(pr)} de la lettre`}
                          title="Retirer de la lettre"
                          onClick={() => void toggleProjet(String(pr.id), false)}
                        >
                          <X />
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </FormField>

        <FormField id="f_interlocuteur_search" label="Contact" missing={miss("contact")} required info={HELP.contact}>
          {(p) => (
            <EntityCombobox
              recents={recentsKey("contact", driverKey)}
              id={p.id}
              invalid={p["aria-invalid"]}
              options={contactOptions}
              value={idStr(draft.contact_id)}
              disabled={readOnly}
              onChange={(v) => void saveField({ contact_id: toId(v) })}
              createLabel={(q) => `Créer un contact signataire « ${q} »`}
              emptyListText={clientId == null ? "Choisissez d'abord un client" : "Aucun contact pour ce client - tapez un nom pour le créer"}
              entityName="le contact"
              onCreate={(text) =>
                void openQuickCreate({ entity: "contact", text, clientId: clientId as number | null }).then((id) => id != null && void saveField({ contact_id: Number(id) }))
              }
              onEdit={() => {
                const c = (contacts.data ?? []).find((x) => String(x.id) === String(draft.contact_id));
                if (c) void openQuickCreate({ entity: "contact", edit: { id: c.id, values: { nom: c.nom, email: c.email, tel: c.tel } } });
              }}
            />
          )}
        </FormField>

        <FormField id="f-dest-mode" label="Destinataire" missing={miss("destinataire")} info={HELP.destinataire}>
          {(p) => (
            <div className="flex flex-col gap-2">
              <select
                {...p}
                  className={nativeControlClass}
                disabled={readOnly}
                value={draft.dest_identique === false ? "autre_client" : "identique"}
                onChange={(e) =>
                  void saveField(
                    e.target.value === "identique"
                      ? { dest_identique: true, destinataire: null, destinataire_client_id: null }
                      : { dest_identique: false },
                  )
                }
              >
                <option value="identique">Identique au client</option>
                <option value="autre_client">Autre destinataire…</option>
              </select>
              {draft.dest_identique === false && (
                <EntityCombobox
                  id="f_dest_client_search"
                  options={clientOptions}
                  value={idStr(draft.destinataire_client_id)}
                  disabled={readOnly}
                  onChange={(v) => {
                    const c = (clients.data ?? []).find((x) => String(x.id) === v);
                    void saveField({ destinataire_client_id: c ? c.id : null, destinataire: c ? c.raison_sociale : null, dest_adresse_id: null });
                  }}
                />
              )}
              {draft.dest_identique === false && !draft.destinataire_client_id && draft.destinataire && (
                <p className="text-sm text-muted-foreground">Destinataire (ancienne saisie) : {draft.destinataire}</p>
              )}
              {(destAdresses.data?.length ?? 0) > 1 && (
                <select
                  aria-label="Adresse du destinataire"
                  className={nativeControlClass}
                  disabled={readOnly}
                  value={idStr(draft.dest_adresse_id ?? defaultAdresseId(destAdresses.data ?? []))}
                  onChange={(e) => void saveField({ dest_adresse_id: toId(e.target.value) })}
                >
                  {(destAdresses.data ?? []).map((a) => (
                    <option key={a.id} value={String(a.id)}>
                      {adresseLabel(a)}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}
        </FormField>
      </section>

      <section aria-labelledby="horaires-title" className="flex flex-col gap-3 rounded-xl border bg-card p-4 md:p-5">
        <div className="flex items-center justify-between">
          <h2 id="horaires-title" className="flex items-center gap-2 text-base font-semibold">
            <Clock className="size-4 text-muted-foreground" aria-hidden="true" />
            Horaires
            <InfoPopover label="Horaires">{HELP.heures}</InfoPopover>
          </h2>
          {!readOnly && (
            <Button variant="ghost" size="icon" aria-label="Ajouter un créneau" onClick={() => setCreneaux((r) => [...r, { debut: "", fin: "" }])}>
              <Plus />
            </Button>
          )}
        </div>
        <ul className="flex flex-col gap-2">
          {creneaux.map((c, i) => (
            // Deux heures de même largeur, tiret ENTRE elles, croix dans sa zone de 48 px.
            <li key={i} className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_3rem] items-center gap-x-2">
              <input
                type="time"
                step={60}
                aria-label={`Début du créneau ${i + 1}`}
                className={`${nativeControlClass} min-w-0 tabular-nums`}
                disabled={readOnly}
                value={c.debut}
                onChange={(e) => scheduleCreneaux(creneaux.map((x, j) => (j === i ? { ...x, debut: e.target.value } : x)))}
              />
              <span aria-hidden="true" className="px-1 text-base text-muted-foreground">
                -
              </span>
              <input
                type="time"
                step={60}
                aria-label={`Fin du créneau ${i + 1}`}
                className={`${nativeControlClass} min-w-0 tabular-nums`}
                disabled={readOnly}
                value={c.fin}
                onChange={(e) => scheduleCreneaux(creneaux.map((x, j) => (j === i ? { ...x, fin: e.target.value } : x)))}
              />
              {!readOnly ? (
                <Button variant="ghost" size="icon" className="justify-self-end" aria-label={`Supprimer le créneau ${i + 1}`} onClick={() => scheduleCreneaux(creneaux.filter((_, j) => j !== i))}>
                  <X />
                </Button>
              ) : (
                <span />
              )}
            </li>
          ))}
        </ul>
      </section>

      <Prestations
        key={`p-${blocks.key}`}
        lv={lv}
        camionId={draft.camion_id}
        chauffeurId={(chauffeur.data?.id as number | undefined) ?? null}
        readOnly={readOnly}
        ensureLv={editor.ensureLv}
        prestations={prestationsRef.data ?? []}
        materiels={materiels.data ?? []}
        camions={camions.data ?? []}
      />

      <Tours
        key={blocks.key}
        lv={lv}
        clientId={(clientId as number | null) ?? null}
        readOnly={readOnly}
        ensureLv={editor.ensureLv}
        onTourCreated={(lvId) => void relireNumero(lvId)}
        articles={articles.data ?? []}
        sites={sites.data ?? []}
        projets={[...linked, ...clientProjets.filter((p) => !linkedIds.has(String(p.id)))]}
      />

      {lv && !readOnly && (
        // Barre d'action : au-dessus des onglets sur mobile (aucun chevauchement des
        // champs : la page réserve sa hauteur), collée en bas du contenu sur ordinateur.
        <div
          role="region"
          aria-label="Action principale"
          className="fixed inset-x-0 bottom-[var(--bottom-bar-h)] z-[var(--z-sticky,30)] flex justify-end border-t bg-surface-3 px-4 py-2 md:sticky md:bottom-4 md:border-0 md:bg-transparent md:p-0"
        >
          <BrandButton leadingIcon={PenLine} className="w-full md:w-auto md:shadow-lg" onClick={sign}>
            Signer
          </BrandButton>
        </div>
      )}

      <Sheet
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={lv?.numero ? "Annuler la lettre" : "Supprimer le brouillon"}
        description={lv?.numero ? "Une lettre numérotée n'est jamais effacée : elle est annulée et reste tracée." : "Le brouillon part à la corbeille (restaurable 30 jours)."}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleteOpen(false)}>
              Garder
            </Button>
            <Button
              variant="destructive"
              className="text-destructive"
              onClick={async () => {
                if (!lv || !plan) return;
                try {
                  await (await loadData()).rpcLvSupprimer(lv.id, plan.needsMotif ? "erreur" : null, null);
                  setDeleteOpen(false);
                  await qc.invalidateQueries({ queryKey: queryKeys.lettres });
                  notifySuccess(lv.numero ? "Lettre annulée." : "Brouillon mis à la corbeille.");
                  navigate("/mes-lv");
                } catch {
                  notifyError("Suppression impossible. Vérifiez le réseau puis réessayez.");
                }
              }}
            >
              {lv?.numero ? "Annuler la lettre" : "Supprimer"}
            </Button>
          </>
        }
      />
    </div>
  );
}


