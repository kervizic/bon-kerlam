/**
 * Fiches rapides (port de front/ QC_SPECS / openQuickCreate) : client, projet,
 * contact signataire, site, article. Pas de bouton « Enregistrer » : la fiche
 * est créée à la première valeur principale puis mise à jour 450 ms après
 * chaque frappe ; champs obligatoires manquants en rouge avec message court,
 * jamais bloquants ; projet / contact exigent un client sur la lettre. À la
 * fermeture, l'élément créé est choisi dans le champ d'origine.
 */
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { FormField } from "@/components/app/form-field";
import { Sheet } from "@/components/app/sheet";
import { Input } from "@/components/ui/input";
import { loadData } from "@/lib/api/queries";

export type QuickEntity = "client" | "projet" | "contact" | "site" | "article";

interface FieldSpec {
  key: string;
  label: string;
  required?: boolean;
  reqMsg?: string;
  email?: boolean;
  fromText?: boolean;
  inputMode?: "numeric" | "email" | "tel";
  autoComplete?: string;
  type?: string;
}

interface Spec {
  title: string;
  needsClient?: boolean;
  atLeastOne?: string[];
  fields: FieldSpec[];
  store: string;
  create: (v: Record<string, string | number | null>) => Promise<{ id: string | number }>;
  update: (id: string | number, v: Record<string, string | number | null>) => Promise<unknown>;
}

/** front/ isValidEmail : motif x@y.z sans espace. */
export function isValidEmail(s: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());
}

const n = (v: string | number | null | undefined) => (v === "" || v == null ? null : v);

export const QC_SPECS: Record<QuickEntity, Spec> = {
  client: {
    title: "client",
    store: "clients",
    fields: [
      { key: "raison_sociale", label: "Nom / raison sociale", required: true, fromText: true, reqMsg: "Nom manquant", autoComplete: "organization" },
      { key: "adresse", label: "Adresse, CP et ville (imprimée sur la lettre)", required: true, reqMsg: "Adresse manquante", autoComplete: "street-address" },
      { key: "siren", label: "SIREN (facultatif)", inputMode: "numeric", autoComplete: "off" },
    ],
    create: async (v) => (await loadData()).createClient({ raison_sociale: String(v.raison_sociale), adresse: n(v.adresse) as string | null, siren: n(v.siren) as string | null, actif: true }),
    update: async (id, v) => (await loadData()).updateClient(id, { raison_sociale: String(v.raison_sociale), adresse: n(v.adresse) as string | null, siren: n(v.siren) as string | null }),
  },
  projet: {
    title: "projet",
    store: "projets",
    needsClient: true,
    atLeastOne: ["nom", "adresse"],
    fields: [
      { key: "nom", label: "Nom du projet (facultatif si adresse)", fromText: true },
      { key: "adresse", label: "Adresse, CP et ville (facultatif si nom)", autoComplete: "street-address" },
    ],
    create: async (v) => (await loadData()).createProjet({ client_id: v._client_id as number, nom: n(v.nom) as string | null, adresse: n(v.adresse) as string | null }),
    update: async (id, v) => (await loadData()).updateProjet(id, { nom: n(v.nom) as string | null, adresse: n(v.adresse) as string | null }),
  },
  contact: {
    title: "contact signataire",
    store: "contacts",
    needsClient: true,
    fields: [
      { key: "nom", label: "Nom", required: true, fromText: true, reqMsg: "Nom manquant", autoComplete: "name" },
      { key: "email", label: "E-mail (obligatoire)", type: "email", required: true, email: true, reqMsg: "E-mail manquant", inputMode: "email", autoComplete: "email" },
      { key: "tel", label: "Téléphone (facultatif)", type: "tel", inputMode: "tel", autoComplete: "tel" },
    ],
    create: async (v) => (await loadData()).createContact({ client_id: v._client_id as number, nom: String(v.nom), email: String(v.email), tel: n(v.tel) as string | null, signataire: false }),
    update: async (id, v) => (await loadData()).updateContact(id, { nom: String(v.nom), email: String(v.email), tel: n(v.tel) as string | null }),
  },
  site: {
    title: "site",
    store: "sites",
    fields: [
      { key: "nom", label: "Nom du site", required: true, fromText: true, reqMsg: "Nom manquant" },
      { key: "adresse", label: "Adresse, CP et ville", required: true, reqMsg: "Adresse manquante", autoComplete: "street-address" },
    ],
    // Avec un client sur la lettre : site de chantier rattaché ; sinon commun.
    create: async (v) =>
      (await loadData()).createSite({
        nom: String(v.nom),
        adresse: n(v.adresse) as string | null,
        statut: "actif",
        portee: v._client_id != null ? "chantier" : "commun",
        client_id: (v._client_id as number | null) ?? null,
      } as never),
    update: async (id, v) => (await loadData()).updateSite(id, { nom: String(v.nom), adresse: n(v.adresse) as string | null }),
  },
  article: {
    title: "article",
    store: "articles",
    fields: [{ key: "nom", label: "Nom de l'article", required: true, fromText: true, reqMsg: "Nom manquant" }],
    create: async (v) => (await loadData()).createArticle({ nom: String(v.nom), actif: true }),
    update: async (id, v) => (await loadData()).updateArticle(id, { nom: String(v.nom) }),
  },
};

/** Message d'erreur d'un champ (null si valide). */
export function fieldError(f: FieldSpec, value: string): string | null {
  if (f.required && !value.trim()) return f.reqMsg ?? "Champ obligatoire";
  if (f.email && value.trim() && !isValidEmail(value)) return "E-mail invalide";
  return null;
}

export interface QuickCreateRequest {
  entity: QuickEntity;
  /** Texte tapé dans le champ d'origine (prérempli dans le champ principal). */
  text?: string;
  /** Modification d'une fiche existante. */
  edit?: { id: string | number; values: Record<string, string | null> };
  clientId?: number | null;
}

export function QuickCreateSheet({ request, onClose }: { request: QuickCreateRequest; onClose: (id: string | number | null) => void }) {
  const spec = QC_SPECS[request.entity];
  const qc = useQueryClient();
  const editing = !!request.edit;
  const clientMissing = !!spec.needsClient && !editing && request.clientId == null;
  const [values, setValues] = useState<Record<string, string>>(() => {
    const v: Record<string, string> = {};
    for (const f of spec.fields) v[f.key] = request.edit?.values[f.key] ?? (f.fromText ? (request.text ?? "") : "");
    return v;
  });
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [status, setStatus] = useState("");
  const id = useRef<string | number | null>(request.edit?.id ?? null);
  const chain = useRef<Promise<unknown>>(Promise.resolve());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const save = (v: Record<string, string>) => {
    chain.current = chain.current.then(async () => {
      const hasPrimary = spec.atLeastOne ? spec.atLeastOne.some((k) => v[k]?.trim()) : !!v[spec.fields[0]!.key]?.trim();
      if (id.current == null && !hasPrimary) return setStatus("");
      if (spec.needsClient && request.clientId == null && !editing) return setStatus("");
      const payload: Record<string, string | number | null> = { ...Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x.trim()])), _client_id: request.clientId ?? null };
      setStatus("Enregistrement…");
      try {
        if (id.current == null) id.current = (await spec.create(payload)).id;
        else await spec.update(id.current, payload);
        await qc.invalidateQueries({ queryKey: [spec.store] });
        setStatus("Enregistré");
      } catch (e) {
        // Refus des droits (fiche créée par quelqu'un d'autre) : le dire clairement.
        const err = e as { status?: number; code?: string } | null;
        const refus = editing && (err?.status === 401 || err?.status === 403 || err?.code === "42501" || err?.code === "PGRST116");
        setStatus(refus ? "Modification refusée : seul le créateur de la fiche ou le bureau peut la modifier." : "Non enregistré");
      }
    });
  };

  // Texte repris du champ d'origine : la fiche est créée tout de suite.
  useEffect(() => {
    if (!editing && request.text?.trim()) save(values);
    // à l'ouverture seulement
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onChange = (key: string, value: string) => {
    const next = { ...values, [key]: value };
    setValues(next);
    setTouched((t) => ({ ...t, [key]: true }));
    setStatus("Enregistrement…");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => save(next), 450);
  };

  const close = async () => {
    if (timer.current) {
      clearTimeout(timer.current);
      save(values);
    }
    await chain.current;
    onClose(id.current);
  };

  return (
    <Sheet open onOpenChange={(o) => !o && void close()} title={`${editing ? (spec.title === "article" ? "Modifier l'" : "Modifier le ") : spec.title === "article" ? "Nouvel " : "Nouveau "}${spec.title}`} description={status || undefined}>
      {clientMissing && (
        <p role="alert" className="rounded-xl bg-status-soon-bg px-3 py-2 text-sm text-status-soon">
          Choisissez d'abord un client sur la lettre.
        </p>
      )}
      <div className="flex flex-col gap-4 pb-2">
        {spec.fields.map((f) => {
          const err = touched[f.key] || editing ? fieldError(f, values[f.key] ?? "") : null;
          return (
            <FormField key={f.key} label={f.label} missing={!!err} missingText={err ?? undefined} required={f.required}>
              {(p) => (
                <Input
                  {...p}
                  type={f.type ?? "text"}
                  inputMode={f.inputMode}
                  autoComplete={f.autoComplete}
                  disabled={clientMissing}
                  value={values[f.key] ?? ""}
                  onChange={(e) => onChange(f.key, e.target.value)}
                  onBlur={() => setTouched((t) => ({ ...t, [f.key]: true }))}
                />
              )}
            </FormField>
          );
        })}
      </div>
    </Sheet>
  );
}
