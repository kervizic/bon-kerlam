import { SecondaryButton } from "@/components/app/secondary-button";
/**
 * « Aujourd'hui » : la lettre de voiture du jour (port de front/ #view-today).
 * En-tête : numéro (ou « Brouillon »), date, camion, client (+ adresse si la
 * société en a plusieurs), contact, destinataire, projets, heures. Libellés AU-
 * DESSUS des champs (mobile), enregistrement automatique sans bouton, champs
 * manquants en rouge, blocage seulement à la signature, lettre signée immuable.
 */
import { SectionHeader } from "@/components/app/section-header";
import { TextAction } from "@/components/app/text-action";
import { IconAction } from "@/components/app/icon-action";
import { useQueryClient } from "@tanstack/react-query";
import { publierBonCourant, publierMaFiche, useMaFiche } from "@/lib/offline/bon-courant";
import { SaisiesNonEnregistrees } from "./saisies-non-enregistrees";
import { demarrageDegrade, useDelaiDepasse } from "@/lib/delai-demarrage";
import { Ban, CalendarCheck, CheckCheck, ChevronDown, ChevronUp, Clock, FileDown, Lock, PenLine, Pencil, RotateCcw, Trash2, X } from "lucide-react";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { BrandButton } from "@/components/app/brand-button";
import { FormField, nativeControlClass } from "@/components/app/form-field";
import { RowDeleteButton } from "@/components/app/row-delete-button";
import { AddTextButton } from "@/components/app/add-text-button";
import { InfoPopover } from "@/components/app/info-popover";
import { ErrorState, LoadingState } from "@/components/app/page-state";
import { Sheet } from "@/components/app/sheet";
import { AnnulationSheet } from "@/features/mes-lv/annulation-sheet";
import { SyncBadge } from "@/components/app/sync-badge";
import { DisclosurePanel } from "@/components/app/disclosure-panel";
import { useMediaQuery } from "@/lib/use-media-query";
import { lvCompleteness, manquePourValider, phraseManquePourSigner } from "@/lib/logic/completeness";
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
  useMaterielsQuery, useUsagesHabituels } from "@/lib/api/queries";
import type { Creneau, LettreVoiture } from "@/lib/api/types";
import { useProfile } from "@/app/session";
import { schedulePdfCacheRefresh } from "@/features/pdf/lv-pdf";
import { getSyncSnapshot, subscribeSync } from "@/lib/sync-status";
import { exportLvPdf } from "@/features/pdf/lv-pdf";
import { annulerDemandeSignature, onSignatureChange, signaturePossible, startSignature } from "@/features/signature/sign-launcher";
import { signatureManageState } from "@/features/mes-lv/lv-list-logic";
import { todayLocalIso } from "@/lib/format";
import { cn } from "@/lib/utils";
import { EntityCombobox, type EntityOption } from "./entity-combobox";
import { plusUtilises } from "@/lib/logic/usages";
import {
  adresseLabel,
  clientDisplayName,
  clientSearchText,
  champDuManque,
  collectCreneaux,
  creneauxForDisplay,
  dateCourte,
  ficheOuverteALouverture,
  replierAuPremierTour,
  resumeHoraires,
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
import { TYPO } from "@/lib/typo";

const idStr = (v: unknown) => (v == null ? "" : String(v));
const toId = (v: string) => (v === "" ? null : Number(v));

/** Ordinateur : deux colonnes, fiche toujours dépliée à gauche, tours à droite. */
export const DEUX_COLONNES_QUERY = "(min-width: 1024px)";

export function TodayPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const profile = useProfile();
  const request = (location.state ?? {}) as OpenRequest;
  const chauffeur = useChauffeurQuery(profile?.email);
  // Hors réseau (13/12/2026, iPhone en mode avion) : la requête de la fiche reste en pause ou
  // traîne. Au plus 6 s (aucune en démarrage dégradé), puis la fiche connue du téléphone ; si elle
  // est inconnue, un message clair, jamais un chargement sans fin ni un bon créé sans chauffeur.
  const ficheLocale = useMaFiche(profile?.email);
  const delaiFiche = useDelaiDepasse();
  const fichePasDuServeur = !chauffeur.isSuccess && (chauffeur.isError || chauffeur.fetchStatus === "paused" || demarrageDegrade() || delaiFiche);
  const chauffeurId = (chauffeur.data?.id as number | undefined) ?? (fichePasDuServeur && ficheLocale != null ? Number(ficheLocale) : null);
  const chauffeurReady = !profile?.email || chauffeur.isFetched || fichePasDuServeur;
  const ficheInconnue = fichePasDuServeur && ficheLocale == null && !!profile?.roles.includes("chauffeur");
  useEffect(() => {
    if (chauffeur.isSuccess) publierMaFiche(profile?.email, (chauffeur.data?.id as number | undefined) ?? null);
  }, [chauffeur.isSuccess, chauffeur.data?.id, profile?.email]);
  const camions = useCamionsQuery();
  const clients = useClientsQuery();
  const contacts = useContactsQuery();
  const projets = useProjetsQuery();
  const articles = useArticlesQuery();
  const sites = useSitesQuery();
  const prestationsRef = usePrestationsQuery();
  const materiels = useMaterielsQuery();

  const driverKey = chauffeurId;
  const editor = useLvEditor({
    chauffeurId,
    ownerEmail: profile?.email ?? null,
    request,
  });
  const { lv, draft, readOnly, save, termine, enSignature, enAttente } = editor;
  // Nombre de tours enregistrés ; null tant que les tours du bon ne sont pas chargés.
  const [nbTours, setNbTours] = useState<number | null>(null);
  const deuxColonnes = useMediaQuery(DEUX_COLONNES_QUERY);
  const [terminerOpen, setTerminerOpen] = useState(false);
  const [action, setAction] = useState(false);
  const aujourdhui = todayLocalIso();
  const clientId = draft.client_id ?? null;
  // Documents (Manu 10/12/2026) : l'onglet Documents n'affiche que le dossier du client du bon
  // ouvert ici ; publié à l'ouverture et à chaque changement de client (mémorisé, hors réseau).
  useEffect(() => {
    if (editor.loading || editor.error) return;
    publierBonCourant(profile?.email, { lvId: lv?.id ?? null, clientId });
  }, [editor.loading, editor.error, profile?.email, lv?.id, clientId]);
  // « Les plus utilisés » (compteurs 0050), mutualisés par client ; chauffeur de la lettre.
  const habitudes = useUsagesHabituels((draft as { chauffeur_id?: number | null }).chauffeur_id ?? null);
  const prioClients = plusUtilises(habitudes.data, "client", null);
  const prioContacts = plusUtilises(habitudes.data, "contact", clientId);
  const prioProjets = plusUtilises(habitudes.data, "projet", clientId);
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
  // Autre bon ouvert : son nombre de tours est inconnu jusqu'au chargement.
  const [countKey, setCountKey] = useState(blocks.key);
  if (countKey !== blocks.key) {
    setCountKey(blocks.key);
    setNbTours(null);
  }
  // Signature envoyée / enregistrée / annulée pour la lettre ouverte : relue
  // AUSSITÔT (statut, envoi) => lecture seule et état « Envoyée » (incident bêta
  // du 08/12/2026, KER-03016 : retour ajouté après l'envoi au client).
  const lvIdOuverte = lv?.id ?? null;
  const setLvEditeur = editor.setLv;
  useEffect(() => {
    if (lvIdOuverte == null) return;
    return onSignatureChange((ids) => {
      if (!ids.includes(Number(lvIdOuverte))) return;
      void loadData()
        .then((d) => d.getLv(lvIdOuverte))
        .then((frais) => frais && setLvEditeur(frais))
        .catch(() => undefined);
    });
  }, [lvIdOuverte, setLvEditeur]);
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
  // Résumé des prestations (ligne « Prestations » de la fiche repliée).
  const [prestaResume, setPrestaResume] = useState<string | null>(null);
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

  /*
   * Fiche du bon repliable (piste D, Manu 07/12/2026). Décidée à l'ouverture du
   * bon (dépliée le matin, date décalée ou incomplète ; repliée sinon), repliée
   * au premier tour créé (jamais pendant la saisie d'un champ de la fiche),
   * ensuite seulement par l'utilisateur. Ordinateur : toujours dépliée.
   */
  const decalee = !!draft.date_etablissement && draft.date_etablissement !== aujourdhui;
  // Retour au premier plan (appli rouverte depuis l'écran d'accueil le lendemain,
  // retour 08/12) : c'est une NOUVELLE ouverture, la règle de pliage est
  // réappliquée (date décalée ou champ manquant => dépliée).
  const [reprise, setReprise] = useState(0);
  useEffect(() => {
    const onVisible = () => document.visibilityState === "visible" && setReprise((n) => n + 1);
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);
  const ficheKey = `${blocks.key}#${reprise}`;
  // Autre bon dans ce même rendu : nombre de tours inconnu (jamais celui du bon précédent).
  const nbToursConnu = countKey === blocks.key ? nbTours : null;
  const [fiche, setFiche] = useState<{ key: string; ouverte: boolean; n: number } | null>(null);
  if (nbToursConnu !== null && !editor.loading) {
    const nbTours = nbToursConnu;
    if (fiche?.key !== ficheKey) {
      // Lecture seule (terminé, signé, annulé) : ni la date ni un manque ne se corrigent ici.
      setFiche({ key: ficheKey, ouverte: ficheOuverteALouverture({ nbTours, decalee: decalee && !readOnly, incomplete: missing.length > 0 && !readOnly }), n: nbTours });
    } else if (fiche.n !== nbTours) {
      const saisieDansFiche = typeof document !== "undefined" && !!document.getElementById("fiche-contenu")?.contains(document.activeElement);
      const replier = replierAuPremierTour({ avant: fiche.n, apres: nbTours, decalee, saisieDansFiche });
      setFiche({ ...fiche, n: nbTours, ouverte: fiche.ouverte && !replier });
    }
  }
  const ficheOuverte = deuxColonnes || (fiche?.key === ficheKey ? fiche.ouverte : !readOnly && (decalee || missing.length > 0));
  const setFicheOuverte = (ouverte: boolean) => setFiche((f) => ({ key: ficheKey, n: f?.n ?? nbToursConnu ?? 0, ouverte }));

  /** Manque signalé (signature ou fin) : la fiche se déplie, défile jusqu'au champ et lui donne le focus. */
  const montrerManque = (code?: string) => {
    setShowMissing(true);
    setFicheOuverte(true);
    // Bon terminé (lecture seule) : rien à saisir ici ; le bandeau propose
    // « Rouvrir pour corriger », le chemin le plus direct.
    if (termine) {
      requestAnimationFrame(() => document.getElementById("lv-completeness")?.scrollIntoView({ block: "center", behavior: "smooth" }));
      return;
    }
    const id = champDuManque(code ?? missing[0]?.code ?? "client");
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const el = document.getElementById(id);
        el?.scrollIntoView({ block: "center", behavior: "smooth" });
        el?.focus({ preventScroll: true });
      }),
    );
  };

  if (ficheInconnue)
    return <ErrorState title="Pas de réseau" description="Ouvrez l'application une première fois avec du réseau." onRetry={() => window.location.reload()} />;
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
    // Sans réseau (Manu 13/12/2026 : « Pas envoyer en signature ») : le dire avant tout le reste.
    if (!signaturePossible([lv])) return;
    if (signatureManageState(lv)) return startSignature([lv]);
    if (missing.length) return montrerManque();
    startSignature([lv]);
  };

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

  // Manu 08/12/2026 : un bon SANS tour se termine et se signe (journée en régie).
  const peutTerminer = !!lv && !readOnly && (lv.statut === "en_cours" || lv.statut === "preparee");

  /** « Envoyée en signature le 08/12 à 11:35 à Claire Fontaine (claire@…). Plus rien n'est modifiable. » */
  const etatSignature = () => {
    if (!lv) return "";
    if (lv.signature_job_state === "sending") return "Envoi en signature en cours. Plus rien n'est modifiable sur cette lettre ; si l'envoi reste bloqué, annulez la demande.";
    if (lv.statut !== "envoyee") return "Signature en cours d'enregistrement. Plus rien n'est modifiable sur cette lettre ; si elle reste bloquée, annulez la demande.";
    const quand = lv.signature_sent_at ? new Date(lv.signature_sent_at) : null;
    const date = quand ? ` le ${quand.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" })} à ${quand.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}` : "";
    const contact = (contacts.data ?? []).find((c) => String(c.id) === String(lv.contact_id));
    return (
      <>
        Envoyée en signature{date}
        {contact ? ` à ${contact.nom}` : ""}.
        {contact?.email && <span className="block truncate text-muted-foreground">{contact.email}</span>}
        <span className="block">Plus rien n'est modifiable : le client signe la version envoyée.</span>
      </>
    );
  };

  /** Résumé de la fiche repliée : Client, Camion, Contact, Date · horaires (+ manques). */
  const resumeFiche = (): LigneResume[] => {
    const manque = (code: string) => missing.find((m) => m.code === code || m.code.startsWith(code + "_"));
    const client = (clients.data ?? []).find((c) => String(c.id) === String(clientId));
    const camion = (camions.data ?? []).find((c) => String(c.id) === String(draft.camion_id));
    const contact = (contacts.data ?? []).find((c) => String(c.id) === String(draft.contact_id));
    const horaires = resumeHoraires(creneaux);
    const lignes: LigneResume[] = [
      { terme: "Client", valeur: client ? clientDisplayName(client) : null, requis: true, detail: client ? detailManque(manque("destinataire_adresse")) : undefined },
      { terme: "Camion", valeur: camion?.immatriculation ?? null, requis: false },
      { terme: "Contact", valeur: contact?.nom ?? null, requis: true, detail: contact ? detailManque(manque("contact")) : undefined },
      {
        terme: "Date",
        valeur: draft.date_etablissement ? [dateCourte(draft.date_etablissement), horaires].filter(Boolean).join(" · ") : null,
        requis: true,
        orange: decalee && !readOnly,
        // Date puis chaque créneau, jamais coupés en fin de ligne.
        morceaux: draft.date_etablissement ? [dateCourte(draft.date_etablissement), ...(horaires ? horaires.split(", ") : [])] : undefined,
      },
    ];
    if (manque("destinataire") && missing.some((m) => m.code === "destinataire")) lignes.push({ terme: "Destinataire", valeur: null, requis: true });
    // Facultatives : « aucune » en gris, jamais une alerte.
    lignes.push({ terme: "Prestations", valeur: prestaResume, requis: false, vide: "aucune" });
    return lignes;
  };

  /**
   * « Valider » (ex « Terminer », Manu 11/12/2026 : « pas possible de valider sans client
   * date. Ok sans contact complet ou tour. ») : sans client ou sans date, refus et la
   * fiche s'ouvre sur le champ ; sinon la confirmation dit, sans alerte, ce qui manquera
   * pour signer.
   */
  const demanderFin = () => {
    const manque = manquePourValider({ client_id: clientId, date_etablissement: draft.date_etablissement });
    if (manque) {
      notifyError(manque === "client" ? "Choisissez le client avant de valider." : "Indiquez la date avant de valider.");
      montrerManque(manque);
      return;
    }
    setTerminerOpen(true);
  };

  /** Bon suivant sans rien modifier (bon envoyé ou signé) : la règle du bon en cours le fournit. */
  const ouvrirBonSuivant = () => {
    if (request.lvId != null || request.nouvelle) navigate("/today", { replace: true, state: {} });
    else void editor.reload();
  };

  /** « Valider » (0040, ex « Terminer ») : statut « à signer », rien envoyé ; puis bon suivant. */
  const terminer = async () => {
    if (!lv) return;
    setAction(true);
    try {
      await (await loadData()).rpcLvTerminer(lv.id);
      setTerminerOpen(false);
      await qc.invalidateQueries({ queryKey: queryKeys.lettres });
      notifySuccess(`${lv.numero ?? "Bon"} validé : à signer quand vous voulez.`);
      // Bon suivant : le serveur rend le bon en cours (ou en ouvre un neuf).
      if (request.lvId != null || request.nouvelle) navigate("/today", { replace: true, state: {} });
      else void editor.reload();
    } catch {
      notifyError("Impossible de valider le bon. Vérifiez le réseau puis réessayez.");
    } finally {
      setAction(false);
    }
  };

  /** « Rouvrir pour corriger » (0040) : « à signer » -> en cours. */
  const rouvrir = async () => {
    if (!lv) return;
    setAction(true);
    try {
      await (await loadData()).rpcLvRouvrir(lv.id);
      editor.setLv({ ...lv, statut: "en_cours" });
      await qc.invalidateQueries({ queryKey: queryKeys.lettres });
      notifySuccess(`${lv.numero ?? "Bon"} rouvert : vous pouvez le corriger.`);
    } catch {
      notifyError("Impossible de rouvrir : une signature est peut-être en cours.");
    } finally {
      setAction(false);
    }
  };

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4 lg:max-w-6xl">
      <div className="flex flex-wrap items-start justify-between gap-3 max-[379px]:gap-x-1">
        <div className="min-w-0 self-center">
          {/* Manu 08/12/2026 : plus de titre « Bon » visible (l'onglet actif le dit) ;
              le NUMÉRO est la tête de page. Titre complet pour les lecteurs d'écran. */}
          <h1 id="page-title" className={`${TYPO.titrePage} tabular-nums max-[379px]:text-[length:20px]`}>
            <span className="sr-only">Bon </span>
            {/* 0039 : le numéro existe dès l'ouverture ; sans lui, bon local hors ligne. */}
            {lv?.numero ? (
              <span>{lv.numero}</span>
            ) : (
              <span className="text-sm font-normal text-muted-foreground">
                {enAttente ? "Numéro attribué à la connexion" : "Numéro attribué au premier enregistrement"}
              </span>
            )}
          </h1>
        </div>
        <div className="flex items-center gap-1 max-[379px]:gap-0">
          <SyncBadge />
          <IconAction icon={FileDown} label="Exporter en PDF" disabled={!lv} onClick={() => void exportLvPdf(lv, chauffeurId)} />
          {lv && !enSignature && lv.statut !== "signee" && lv.statut !== "annulee" && (!readOnly || termine) && (
            // Manu 08/12/2026 : le menu « … » n'avait qu'« Annuler la lettre » dans tous les
            // états : action directe, poubelle (Manu 09/12/2026, même dessin que dans la liste), annulation avec motif
            // confirmée. Visible tant que la Liste permet d'annuler, bon terminé compris (Manu
            // 09/12/2026) ; jamais sur un bon signé, annulé ou parti en signature.
            <IconAction icon={Trash2} label="Annuler la lettre" onClick={() => setDeleteOpen(true)} tone="danger" />
          )}
        </div>
      </div>

      {lv?.statut === "signee" && (
        <p className="flex items-center gap-2 rounded-xl border bg-status-ok-bg px-4 py-3 text-sm text-status-ok">
          <Lock className="size-4 shrink-0" aria-hidden="true" />
          Lettre signée : elle n'est plus modifiable.
        </p>
      )}
      {lv?.statut === "annulee" && (
        <p className="flex items-center gap-2 rounded-xl border bg-card px-4 py-3 text-sm text-muted-foreground">
          <Ban className="size-4 shrink-0" aria-hidden="true" />
          <span>
            Lettre annulée{lv.annulation_motif ? ` (${lv.annulation_motif})` : ""} : elle n'est plus modifiable.
          </span>
        </p>
      )}
      {termine && lv && (
        // Bon terminé (0040) : saisie close, rien envoyé ; on peut le rouvrir pour corriger.
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3">
          <p className="flex items-center gap-2 text-sm">
            <CheckCheck className="size-4 shrink-0 text-brand-text" aria-hidden="true" />
            Bon validé, à signer. Rien n'a été envoyé au client.
          </p>
        </div>
      )}

      <SaisiesNonEnregistrees lv={lv} monEmail={profile?.email ?? null} />

      {showMissing && missing.length > 0 && (
        <div id="lv-completeness" role="alert" className="rounded-xl border border-destructive/40 bg-status-expired-bg px-4 py-3 text-sm text-status-expired">
          <p className="font-medium">À compléter avant la signature :</p>
          <ul className="mt-1 list-disc pl-5">
            {missing.map((m) => (
              <li key={m.code}>
                <a href={`#${champDuManque(m.code)}`} onClick={(e) => (e.preventDefault(), montrerManque(m.code))} className="underline underline-offset-2">
                  {m.label}
                </a>
              </li>
            ))}
          </ul>
          {termine && (
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <p className="text-foreground">Le bon est validé : rouvrez-le pour compléter ces informations, puis signez.</p>
              <SecondaryButton leadingIcon={RotateCcw} loading={action} onClick={() => void rouvrir()}>
                Rouvrir pour corriger
              </SecondaryButton>
            </div>
          )}
        </div>
      )}

      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:items-start lg:gap-6">
      {/* Manu 09/12/2026 : « Informations », même mise en page que « Tours » : titre de
          section hors de la carte, Replier / Déplier à droite sur la même ligne. */}
      <section aria-label="En-tête de la lettre" className="flex flex-col gap-3">
        <SectionHeader
          id="fiche-title"
          title="Informations"
          action={
            !deuxColonnes && (
              <TextAction
                icon={ficheOuverte ? ChevronUp : readOnly ? ChevronDown : Pencil}
                aria-expanded={ficheOuverte}
                aria-controls="fiche-contenu"
                className="-mr-3"
                onClick={() => setFicheOuverte(!ficheOuverte)}
              >
                {ficheOuverte ? "Replier" : readOnly ? "Détails" : "Modifier"}
              </TextAction>
            )
          }
        />
        <div className="flex flex-col gap-3 rounded-xl border bg-card p-4">
        {!ficheOuverte && <FicheResume lignes={resumeFiche()} rouge={showMissing} onOpen={() => setFicheOuverte(true)} />}
        <DisclosurePanel id="fiche-contenu" open={ficheOuverte}>
        <div className="flex flex-col gap-4 pt-1">
        <FormField id="f-date" label="Date" missing={miss("date")} required info={HELP.date}>
          {(p) => (
            // Date différente du jour (bon rouvert un autre jour, 0039) : valeur en
            // orange de texte + raccourci « Aujourd'hui » collé au champ.
            <div className="flex flex-col gap-1.5">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                <input
                  {...p}
                  type="date"
                  aria-describedby={decalee ? "f-date-decalee" : undefined}
                  className={cn(nativeControlClass, decalee && "font-semibold text-brand-text")}
                  disabled={readOnly}
                  value={draft.date_etablissement ?? ""}
                  onChange={(e) => void saveField({ date_etablissement: e.target.value || undefined })}
                />
                {decalee && !readOnly && (
                  <SecondaryButton leadingIcon={CalendarCheck} onClick={() => void saveField({ date_etablissement: aujourdhui })}>
                    Aujourd'hui
                  </SecondaryButton>
                )}
              </div>
              {decalee && (
                <p id="f-date-decalee" className="text-sm text-brand-text">
                  Ce n'est pas la date du jour.
                </p>
              )}
            </div>
          )}
        </FormField>

        <FormField id="f_camion_search" label="Camion" info={HELP.camion}>
          {(p) => <EntityCombobox recents={recentsKey("camion", driverKey)} id={p.id} options={camionOptions} value={idStr(draft.camion_id)} disabled={readOnly} onChange={(v) => void saveField({ camion_id: toId(v) })} />}
        </FormField>

        <FormField
          id="f_client_search"
          label="Client"
          missing={miss("client")}
          required
          info={HELP.client}
          // Passe impeccable : « Modifier » sur la ligne du libellé, le nom du client
          // garde toute la largeur du champ (il était tronqué par le menu « ⋮ »).
          action={
            clientId != null && !readOnly ? (
              <TextAction
                icon={Pencil}
                aria-label="Modifier le client"
                className="-mr-3"
                onClick={() => {
                  const c = (clients.data ?? []).find((x) => String(x.id) === String(clientId));
                  if (c) void openQuickCreate({ entity: "client", edit: { id: c.id, values: { raison_sociale: c.raison_sociale, adresse: c.adresse, siren: c.siren } } });
                }}
              >
                Modifier
              </TextAction>
            ) : undefined
          }
        >
          {(p) => (
            <EntityCombobox
              recents={recentsKey("client", driverKey)}
              priorite={prioClients}
              id={p.id}
              invalid={p["aria-invalid"]}
              options={clientOptions}
              value={idStr(clientId)}
              disabled={readOnly}
              onChange={onClient}
              createLabel={(q) => `Créer un client « ${q} »`}
              entityName="le client"
              onCreate={(text) => void openQuickCreate({ entity: "client", text }).then((id) => id != null && onClient(String(id)))}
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
                priorite={prioProjets}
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
                        <IconAction icon={X} className="-my-1 shrink-0 rounded-full" label={`Retirer le projet ${projetLabel(pr)} de la lettre`} onClick={() => void toggleProjet(String(pr.id), false)} />
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </FormField>

        <FormField
          id="f_interlocuteur_search"
          label="Contact"
          missing={miss("contact")}
          required
          info={HELP.contact}
          action={
            draft.contact_id != null && !readOnly ? (
              <TextAction
                icon={Pencil}
                aria-label="Modifier le contact"
                className="-mr-3"
                onClick={() => {
                  const c = (contacts.data ?? []).find((x) => String(x.id) === String(draft.contact_id));
                  if (c) void openQuickCreate({ entity: "contact", edit: { id: c.id, values: { nom: c.nom, email: c.email, tel: c.tel } } });
                }}
              >
                Modifier
              </TextAction>
            ) : undefined
          }
        >
          {(p) => (
            <EntityCombobox
              recents={recentsKey("contact", driverKey)}
              priorite={prioContacts}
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

      <section aria-labelledby="horaires-title" className="flex flex-col gap-3 border-t pt-4">
        <div className="flex items-center justify-between">
          <h3 id="horaires-title" className={`flex items-center gap-2 ${TYPO.titreCarte}`}>
            <Clock className="size-4 text-muted-foreground" aria-hidden="true" />
            Horaires
            <InfoPopover label="Horaires">{HELP.heures}</InfoPopover>
          </h3>
          {!readOnly && (
            <AddTextButton aria-label="Ajouter un créneau" className="-mr-3" onClick={() => setCreneaux((r) => [...r, { debut: "", fin: "" }])}>
              Ajouter
            </AddTextButton>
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
                <RowDeleteButton label={`Supprimer le créneau ${i + 1}`} onClick={() => scheduleCreneaux(creneaux.filter((_, j) => j !== i))} />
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
        chauffeurId={chauffeurId}
        readOnly={readOnly}
        ensureLv={editor.ensureLv}
        prestations={prestationsRef.data ?? []}
        materiels={materiels.data ?? []}
        camions={camions.data ?? []}
        embedded
        onResume={setPrestaResume}
        reprendre={editor.source === "nouveau" || editor.source === "vierge"}
      />
        </div>
        </DisclosurePanel>
              </div>
</section>

      <div className="flex min-w-0 flex-col gap-4">
      <Tours
        key={blocks.key}
        lv={lv}
        clientId={(clientId as number | null) ?? null}
        readOnly={readOnly}
        ensureLv={editor.ensureLv}
        onTourCreated={(lvId) => void relireNumero(lvId)}
        onCountChange={setNbTours}
        articles={articles.data ?? []}
        sites={sites.data ?? []}
        projets={[...linked, ...clientProjets.filter((p) => !linkedIds.has(String(p.id)))]}
      />

      {lv && enSignature && (
        // Signature engagée : un état clair DANS la page, à la place de
        // « Terminer » / « Signer » ; seules actions existantes : relancer ou
        // annuler et recommencer (feuille « Signature déjà en cours »).
        <div role="status" className="mt-2 flex flex-col gap-3 rounded-xl border bg-card px-4 py-3">
          <p className="flex items-start gap-2 text-sm">
            <Lock className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="min-w-0">{etatSignature()}</span>
          </p>
        </div>
      )}

      {lv && (enSignature || lv.statut === "signee") && (
        // Bon parti en signature (Manu 08/12/2026) : même place, mêmes couleurs que
        // « Terminer » / « Signer ». « Terminer » ne modifie RIEN : il ouvre le bon
        // suivant. Signé : « Terminer » seul.
        <div role="group" aria-label="Fin du bon" className={cn("mt-2 grid gap-2 md:ml-auto md:w-[22rem]", lv.statut !== "signee" && "grid-cols-2")}>
          <SecondaryButton leadingIcon={CheckCheck} aria-label="Valider : ouvrir le bon suivant" className="w-full" onClick={ouvrirBonSuivant}>
            Valider
          </SecondaryButton>
          {lv.statut === "envoyee" ? (
            <BrandButton className="w-full" onClick={() => startSignature([lv])}>
              Relancer ou annuler
            </BrandButton>
          ) : lv.statut !== "signee" ? (
            <BrandButton className="w-full" onClick={() => void annulerDemandeSignature([lv.id])}>
              Annuler la demande
            </BrandButton>
          ) : null}
        </div>
      )}

      {lv && !enSignature && (!readOnly || termine) && (
        // Fin du bon DANS la page, après les Tours (Manu 08/12/2026 : rien de
        // flottant ; ni titre ni filet). Une seule ligne, mobile compris :
        // action secondaire à gauche (« Terminer le bon » ou « Rouvrir pour
        // corriger »), « Signer » à droite. Le libellé secondaire n'est jamais
        // tronqué : c'est « Signer » qui se rétrécit. Nom de groupe invisible.
        // Deux moitiés EXACTEMENT égales (Manu 08/12/2026 : « pourquoi de tailles
        // différentes ? »), libellés courts ; noms accessibles complets.
        <div role="group" aria-label="Fin du bon" className="mt-2 grid grid-cols-2 gap-2 md:ml-auto md:w-[22rem]">
          {peutTerminer && (
            <SecondaryButton leadingIcon={CheckCheck} aria-label="Valider le bon" className="w-full" onClick={demanderFin}>
              Valider
            </SecondaryButton>
          )}
          {termine && (
            <SecondaryButton leadingIcon={RotateCcw} aria-label="Rouvrir pour corriger" loading={action} className="w-full" onClick={() => void rouvrir()}>
              Rouvrir
            </SecondaryButton>
          )}
          <BrandButton leadingIcon={PenLine} className={cn("w-full", !peutTerminer && !termine && "col-span-2")} onClick={sign}>
            Signer
          </BrandButton>
        </div>
      )}

      </div>
      </div>

      <AnnulationSheet
        lvs={deleteOpen && lv ? [lv] : null}
        onClose={() => setDeleteOpen(false)}
        onDone={async () => {
          setDeleteOpen(false);
          await qc.invalidateQueries({ queryKey: queryKeys.lettres });
          notifySuccess("Lettre annulée.");
          navigate("/mes-lv");
        }}
      />

      <Sheet
        open={terminerOpen}
        onOpenChange={setTerminerOpen}
        title={`Valider ${lv?.numero ?? "le bon"} ?`}
        description="La saisie est close et rien n'est envoyé au client. Vous le signerez plus tard, seul ou avec d'autres lettres, ou le rouvrirez pour corriger."
        // Information non bloquante, sans alerte (Manu 08/12/2026).
        children={phraseManquePourSigner(missing) ? <p className="text-sm text-muted-foreground">{phraseManquePourSigner(missing)}</p> : undefined}
        // Manu 09/12/2026 : la croix pour renoncer, un seul bouton d'action.
        footer={
          <BrandButton leadingIcon={CheckCheck} loading={action} onClick={() => void terminer()}>
            Valider
          </BrandButton>
        }
      />
    </div>
  );
}

interface LigneResume {
  terme: string;
  valeur: string | null;
  requis: boolean;
  /** Précision d'un manque sur une valeur présente (« e-mail manquant »). */
  detail?: string;
  /** Date qui n'est pas celle du jour. */
  orange?: boolean;
  /** Libellé d'une valeur facultative absente (« aucun » par défaut). */
  vide?: string;
  /** Affichage en blocs insécables : « date · créneau, créneau ». */
  morceaux?: string[];
}

/** « Contact signataire : e-mail manquant » -> « e-mail manquant ». */
function detailManque(m: { label: string } | undefined): string | undefined {
  return m ? m.label.split(" : ").pop() : undefined;
}

/**
 * Fiche repliée : 4 lignes lisibles d'un coup d'œil (contrôle routier, client
 * d'hier). Un manque apparaît « à renseigner », en rouge après une tentative de
 * signature ou de fin. Toucher le résumé déplie la fiche ; le contrôle
 * accessible reste le bouton « Modifier » (aria-expanded).
 */
function FicheResume({ lignes, rouge, onOpen }: { lignes: LigneResume[]; rouge: boolean; onOpen: () => void }) {
  return (
    <dl onClick={onOpen} className="grid cursor-pointer grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-4 gap-y-1.5">
      {lignes.map((l) => (
        <Fragment key={l.terme}>
          <dt className={TYPO.secondaire}>{l.terme}</dt>
          <dd className={cn("min-w-0 font-medium break-words text-pretty", l.orange && "text-brand-text", l.terme === "Client" && "font-semibold")}>
            {l.morceaux ? (
              l.morceaux.map((m, i) => (
                <Fragment key={i}>
                  {i === 1 ? " · " : i > 1 ? ", " : ""}
                  <span className="whitespace-nowrap">{m}</span>
                </Fragment>
              ))
            ) : l.valeur ?? (
              <span className={cn("font-normal italic", l.requis && rouge ? "text-destructive" : "text-muted-foreground")}>{l.requis ? "à renseigner" : (l.vide ?? "aucun")}</span>
            )}
            {l.detail && <span className={cn("font-normal italic", rouge ? "text-destructive" : "text-muted-foreground")}> · {l.detail}</span>}
          </dd>
        </Fragment>
      ))}
    </dl>
  );
}
