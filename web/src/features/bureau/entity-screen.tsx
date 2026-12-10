/**
 * Écran bureau générique (port du motif de front/ : liste filtrable, cartes
 * dépliables, champs enregistrés à la volée, « Nouveau … »). Ici : tableau sur
 * ordinateur / cartes sur mobile (EntityList), fiche d'édition en boîte de
 * dialogue (ordinateur) ou tiroir (mobile), largeur raisonnable.
 */
import { useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { PageSection, SousSection, useEmplacementAction } from "@/components/app/page-section";
import { createPortal } from "react-dom";
import { AjouterButton } from "@/components/app/ajouter-button";
import { useRef, useState, type ReactNode } from "react";
import { AutoField, type FieldOption, type FieldValue } from "@/components/app/auto-field";
import { BrandButton } from "@/components/app/brand-button";
import { StateToggles } from "@/components/app/list-toolbar";
import { EntityList, PillBadge, type Column, type Pill, type RowAction } from "@/components/app/entity-list";
import { FormField, nativeControlClass } from "@/components/app/form-field";
import { PageHeader } from "@/components/app/page-state";
import { Sheet } from "@/components/app/sheet";
import { notifyError } from "@/lib/notify";
import { demoPageStateParam } from "@/lib/demo";

export interface FieldDef<T> {
  key: keyof T & string;
  label: string;
  type?: "text" | "email" | "tel" | "number" | "decimal" | "date" | "select" | "checkbox" | "textarea";
  options?: FieldOption[] | ((row: T) => FieldOption[]);
  placeholder?: string;
  help?: string;
  uppercase?: boolean;
  wide?: boolean;
  required?: boolean;
  /** Valeur select -> valeur enregistrée (ex. identifiant numérique). */
  toValue?: (v: FieldValue) => unknown;
  hidden?: (row: T) => boolean;
  /** Nom du manque renvoyé par entityMissingFields (« Nom », « Adresse »…). */
  missingAs?: string;
}

export interface CreateSpec<T> {
  /** Un seul tour de phrase (Manu 10/12/2026) : « Ajouter un camion », « Ajouter une personne »… */
  label: `Ajouter ${string}`;
  /** Champ demandé avant la création (front/ : prompt) ; sinon fiche par défaut. */
  ask?: { label: string; type?: "text" | "email"; uppercase?: boolean };
  make: (value: string | null) => Promise<T>;
  /** Refus avant création (ex. « Créez d'abord un client. »). */
  guard?: () => string | null;
}

export interface EntitySpec<T extends { id: string | number }> {
  title: string;
  description?: ReactNode;
  queryKey: QueryKey;
  /** Clés de cache à rafraîchir après modification (listes des autres écrans). */
  related?: QueryKey[];
  list: () => Promise<T[]>;
  update: (id: T["id"], patch: Partial<T>) => Promise<unknown>;
  create?: CreateSpec<T>;
  columns: Column<T>[];
  searchText: (row: T) => string;
  cardTitle: (row: T) => string;
  cardSubtitle?: (row: T) => ReactNode;
  pills?: (row: T) => Pill[];
  sheetTitle?: (row: T) => string;
  fields: FieldDef<T>[];
  /** Champs manquants (pastille et filtre « À compléter »). */
  missing?: (row: T) => string[];
  extra?: (row: T, ctx: { patch: (p: Partial<T>) => Promise<void> }) => ReactNode;
  actions?: RowAction<T>[];
  toolbar?: ReactNode;
  beforeList?: ReactNode;
  emptyTitle: string;
  /** Ordre imposé avant le tri par colonne (ex. « Près de moi »). */
  order?: (rows: T[]) => T[];
}

export const toId = (v: FieldValue) => (v == null || v === "" ? null : Number(v));

/** Lignes d'une fiche et enregistrement à la volée (partagé par l'écran et la section « Équipe »). */
export function useEntite<T extends { id: string | number }>(spec: EntitySpec<T>) {
  const qc = useQueryClient();
  // Sans partage structurel : la démo modifie les fiches en place, il faut tout de même redessiner.
  const query = useQuery({ queryKey: spec.queryKey, queryFn: spec.list, structuralSharing: false });
  const refresh = () => {
    for (const k of spec.related ?? []) void qc.invalidateQueries({ queryKey: k });
  };
  const patch = async (id: T["id"], p: Partial<T>) => {
    await spec.update(id, p);
    qc.setQueryData<T[]>(spec.queryKey, (rows) => rows?.map((r) => (String(r.id) === String(id) ? { ...r, ...p } : r)));
    refresh();
  };
  const ajouter = (made: T) => {
    qc.setQueryData<T[]>(spec.queryKey, (rows) => [made, ...(rows ?? [])]);
    refresh();
  };
  return { query, patch, ajouter };
}

/** Champs d'une fiche (enregistrés à la volée). */
export function FicheChamps<T extends { id: string | number }>({ spec, row, patch }: { spec: EntitySpec<T>; row: T; patch: (id: T["id"], p: Partial<T>) => Promise<void> }) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {spec.fields
        .filter((f) => !f.hidden?.(row))
        .map((f) => {
          const raw = row[f.key] as unknown;
          const value: FieldValue = raw == null ? null : typeof raw === "boolean" || typeof raw === "number" ? raw : String(raw);
          return (
            <AutoField
              key={f.key}
              label={f.label}
              type={f.type}
              value={f.type === "checkbox" ? raw !== false && raw != null : value}
              options={typeof f.options === "function" ? f.options(row) : f.options}
              placeholder={f.placeholder}
              help={f.help}
              uppercase={f.uppercase}
              wide={f.wide}
              required={f.required}
              missing={!!f.missingAs && !!spec.missing?.(row).includes(f.missingAs)}
              onSave={(v) => patch(row.id, { [f.key]: f.toValue ? f.toValue(v) : v } as Partial<T>)}
            />
          );
        })}
    </div>
  );
}

/** « Nouveau … » : demande éventuelle (nom, e-mail…) puis création ; `ui` = panneau de saisie. */
export function useCreation<T extends { id: string | number }>(spec: EntitySpec<T>, onCreated: (made: T) => void) {
  const [asking, setAsking] = useState(false);
  const [askValue, setAskValue] = useState("");
  const [creating, setCreating] = useState(false);
  const create = async (value: string | null) => {
    if (!spec.create) return;
    setCreating(true);
    try {
      const made = await spec.create.make(value);
      setAsking(false);
      setAskValue("");
      onCreated(made);
    } catch (e) {
      notifyError(`Création impossible : ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setCreating(false);
    }
  };
  const start = () => {
    const refusal = spec.create?.guard?.();
    if (refusal) return notifyError(refusal);
    if (spec.create?.ask) setAsking(true);
    else void create(null);
  };
  const ui = spec.create?.ask ? (
    <Sheet
      open={asking}
      onOpenChange={(o) => !o && setAsking(false)}
      title={spec.create.label}
      footer={
        <BrandButton loading={creating} disabled={!askValue.trim()} onClick={() => void create(askValue.trim())}>
          Ajouter
        </BrandButton>
      }
    >
      <FormField label={spec.create.ask.label} required>
        {(p) => (
          <input
            {...p}
            autoFocus
            type={spec.create!.ask!.type ?? "text"}
            className={nativeControlClass}
            value={askValue}
            onChange={(e) => setAskValue(spec.create!.ask!.uppercase ? e.target.value.toUpperCase() : e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && askValue.trim() && void create(askValue.trim())}
          />
        )}
      </FormField>
    </Sheet>
  ) : null;
  return { start, creating: creating && !asking, ui };
}

/** Fiche ouverte : le focus revient sur l'élément qui l'a ouverte à la fermeture (clavier). */
export function useFicheOuverte<K>() {
  const [openId, setOpenIdState] = useState<K | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const setOpenId = (id: K | null) => {
    // Première ouverture seulement (la ligne et son bouton peuvent ouvrir tous deux).
    if (id != null) {
      const el = document.activeElement as HTMLElement | null;
      if (el && !el.closest("[role=dialog]")) opener.current = el;
    } else {
      const el = opener.current;
      setTimeout(() => el?.isConnected && el.focus(), 60);
    }
    setOpenIdState(id);
  };
  return [openId, setOpenId] as const;
}

/**
 * `section` (pages du bureau, Manu 09/12/2026) : l'écran devient une SECTION de page (en-tête
 * commun avec Replier / Déplier et recherche, « Nouveau … » en tête du contenu) ; sans
 * `section`, écran autonome (titre de page).
 */
export function EntityScreen<T extends { id: string | number }>({ spec, section, integre }: { spec: EntitySpec<T>; section?: { page: string; id: string }; integre?: { recherche: string; principal?: boolean } }) {
  const { query, patch, ajouter } = useEntite(spec);
  const emplacement = useEmplacementAction();
  const [openId, setOpenId] = useFicheOuverte<T["id"]>();
  const [incomplete, setIncomplete] = useState(false);
  const [recherche, setRecherche] = useState("");
  // Démo : `&etat=chargement|vide|erreur` force l'état de la liste (captures, tests).
  const [forced] = useState(demoPageStateParam);
  const row = query.data?.find((r) => String(r.id) === String(openId)) ?? null;
  const creation = useCreation(spec, (made) => {
    ajouter(made);
    setOpenId(made.id);
  });

  const pills = (r: T): Pill[] => [...(spec.missing && spec.missing(r).length ? [{ label: "À compléter", tone: "expired" as const, title: `Manque : ${spec.missing(r).join(", ")}` }] : []), ...(spec.pills?.(r) ?? [])];

  const columns: Column<T>[] = spec.pills || spec.missing ? [...spec.columns, { id: "etat", header: "État", cell: (r) => <span className="flex flex-wrap gap-1">{pills(r).map((p) => <PillBadge key={p.label} pill={p} />)}</span> }] : spec.columns;

  const boutonCreer = spec.create && (
    <AjouterButton onClick={creation.start} loading={creation.creating}>
      {spec.create.label}
    </AjouterButton>
  );

  const liste = (
    <EntityList<T>
      label={spec.title}
      rows={forced === "vide" ? [] : query.data && spec.order ? spec.order(query.data) : query.data}
      loading={forced === "chargement" || (!forced && query.isPending)}
      error={forced === "erreur" || (!forced && query.isError)}
      onRetry={() => void query.refetch()}
      rowKey={(r) => r.id}
      columns={columns}
      searchText={spec.searchText}
      recherche={integre ? integre.recherche : section ? recherche : undefined}
      cardTitle={spec.cardTitle}
      cardSubtitle={spec.cardSubtitle}
      pills={pills}
      onOpen={(r) => setOpenId(r.id)}
      openLabel={spec.cardTitle}
      actions={spec.actions}
      emptyTitle={spec.emptyTitle}
      filter={incomplete && spec.missing ? (r) => spec.missing!(r).length > 0 : undefined}
      toolbar={
        (spec.missing || spec.toolbar) && <>
          {spec.missing && (
            // Même interrupteur que les états de la Liste (orange = filtre actif).
            <StateToggles label="Filtres" items={[{ id: "a-completer", label: "À compléter" }]} actifs={incomplete ? ["a-completer"] : []} onBasculer={() => setIncomplete(!incomplete)} className="-ml-3" />
          )}
          {spec.toolbar}
        </>
      }
    />
  );

  const fiche = row && (
    <Sheet open onOpenChange={(o) => !o && setOpenId(null)} title={spec.sheetTitle?.(row) ?? spec.cardTitle(row)} size="lg">
      <FicheChamps spec={spec} row={row} patch={patch} />
      {spec.extra?.(row, { patch: (p) => patch(row.id, p) })}
    </Sheet>
  );

  // Liste principale d'une section (ex. Sites dans « Sites et chantiers ») : bouton d'ajout dans
  // l'en-tête de la carte, liste directement dans la carte.
  if (integre?.principal)
    return (
      <>
        {emplacement && boutonCreer ? createPortal(boutonCreer, emplacement) : null}
        {spec.beforeList}
        {liste}
        {fiche}
        {creation.ui}
      </>
    );

  // Partie d'une section (ex. Projets dans « Sites et chantiers ») : sous-section, son bouton.
  if (integre)
    return (
      <SousSection cle={`${spec.queryKey.join("/")}/integre`} titre={spec.title} nombre={query.data?.length ?? null} action={boutonCreer}>
        {spec.beforeList}
        {liste}
        {fiche}
        {creation.ui}
      </SousSection>
    );

  if (section)
    return (
      <PageSection page={section.page} id={section.id} titre={spec.title} nombre={query.data?.length ?? null} recherche={{ valeur: recherche, onChange: setRecherche }} action={boutonCreer} ouvrirSur={openId}>
        {spec.description && <p className="text-sm text-muted-foreground">{spec.description}</p>}
        {spec.beforeList}
        {liste}
        {fiche}
        {creation.ui}
      </PageSection>
    );

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-4">
      <PageHeader title={spec.title} titleId="page-title" description={spec.description} actions={boutonCreer} />
      {spec.beforeList}
      {liste}
      {fiche}
      {creation.ui}
    </div>
  );
}
