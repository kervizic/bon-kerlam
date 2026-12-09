/**
 * Prestations de la lettre (port de front/ loadPrestationsFor /
 * renderPrestationRow / handleAddPrestation) : bloc placé AVANT les tours.
 * - nouvelle ligne : unité « jour », matériel déduit du camion, ordre = n + 1 ;
 * - choisir une prestation applique son unité par défaut du catalogue ;
 * - nouvelle lettre : la 1re prestation de la dernière lettre du chauffeur est
 *   proposée « en attente » (modifiable / supprimable sans appel serveur) et
 *   enregistrée (ordre 1) dès la première modification, la lettre étant alors
 *   créée ; en cas d'échec, la saisie est conservée ;
 * - chaque champ d'une prestation enregistrée est sauvegardé à la volée.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { nativeControlClass } from "@/components/app/form-field";
import { RowDeleteButton } from "@/components/app/row-delete-button";
import { AddTextButton } from "@/components/app/add-text-button";
import { loadData } from "@/lib/api/queries";
import type { Camion, LettreVoiture, LvPrestation, Materiel, Prestation } from "@/lib/api/types";
import { notifyDeleted, notifyError } from "@/lib/notify";
import { patchRemote } from "@/lib/offline/sync";
import { frQty, parseFrFloat } from "./tours";
import { InfoPopover } from "@/components/app/info-popover";
import { HELP } from "@/lib/help-texts";
import { TYPO } from "@/lib/typo";

export const UNITES_PRESTATION = [
  { value: "jour", label: "jour" },
  { value: "heure", label: "heure" },
  { value: "unite", label: "unité" },
] as const;

type Pending = Pick<LvPrestation, "prestation_id" | "quantite" | "unite" | "materiel_id">;

/**
 * Quantité automatique d'une prestation (Manu 07/12/2026, même règle que les
 * lignes d'articles) : une prestation choisie sans quantité reçoit 1, enregistré
 * avec elle ; une valeur saisie n'est jamais écrasée ; le 1 automatique s'efface
 * si la prestation est retirée. Renvoie null quand rien ne change. La dernière
 * prestation (prérempli) garde sa quantité, prioritaire.
 */
export function quantiteAuChoix(
  prestationId: number | null,
  quantite: number | null,
  auto: boolean,
): { quantite: number | null; auto: boolean } | null {
  if (prestationId != null && quantite == null) return { quantite: 1, auto: true };
  if (prestationId == null && auto) return { quantite: null, auto: false };
  return null;
}

/** Matériel par défaut : celui du camion de la lettre (sinon du prefill). */
export function defaultMateriel(camionId: Camion["id"] | null | undefined, camions: Pick<Camion, "id" | "materiel_id">[]): Materiel["id"] | null {
  if (camionId == null) return null;
  return camions.find((c) => String(c.id) === String(camionId))?.materiel_id ?? null;
}

interface Props {
  lv: LettreVoiture | null;
  camionId: Camion["id"] | null | undefined;
  chauffeurId: number | null;
  readOnly: boolean;
  ensureLv: () => Promise<LettreVoiture["id"]>;
  prestations: Prestation[];
  materiels: Materiel[];
  camions: Camion[];
  /** Dans la fiche du bon (sans carte propre, séparée par un filet). */
  embedded?: boolean;
  /** Résumé pour la fiche repliée (null : aucune prestation). */
  onResume?: (resume: string | null) => void;
  /** Bon neuf ou vierge : reprendre la première prestation de la dernière lettre du chauffeur. */
  reprendre?: boolean;
}

/** Résumé d'une liste de prestations : « Jour de régie · 1 jour », « 2 prestations », ou null. */
export function resumePrestations(rows: Pick<LvPrestation, "prestation_id" | "quantite" | "unite">[], catalogue: Pick<Prestation, "id" | "libelle">[]): string | null {
  const choisies = rows.filter((r) => r.prestation_id != null);
  if (choisies.length === 0) return null;
  if (choisies.length > 1) return `${choisies.length} prestations`;
  const r = choisies[0];
  const libelle = catalogue.find((p) => String(p.id) === String(r.prestation_id))?.libelle ?? "Prestation";
  const unite = UNITES_PRESTATION.find((u) => u.value === r.unite)?.label ?? r.unite ?? "";
  return r.quantite != null ? `${libelle} · ${frQty(r.quantite)} ${unite}`.trim() : libelle;
}

/**
 * Prestation affichée sans quantité (créée avant la règle du 1, Manu 08/12/2026) :
 * elle reçoit 1, ENREGISTRÉ dès l'ouverture d'un bon modifiable (l'écran, le PDF
 * et la signature disent la même chose) ; jamais sur un bon en lecture seule,
 * jamais par-dessus une valeur saisie. Renvoie les lignes à compléter.
 */
export function prestationsSansQuantite<T extends Pick<LvPrestation, "prestation_id" | "quantite">>(rows: T[]): T[] {
  return rows.filter((r) => r.prestation_id != null && r.quantite == null);
}

export function Prestations({ lv, camionId, chauffeurId, readOnly, ensureLv, prestations, materiels, camions, embedded, onResume, reprendre = false }: Props) {
  const [rows, setRows] = useState<LvPrestation[]>([]);
  const [pending, setPending] = useState<Pending | null>(null);
  const lvId = lv?.id ?? null;
  // Garde contre les réponses périmées : la 1re prestation crée la lettre, ce qui
  // relance un chargement ; s'il répond APRÈS l'ajout, il ne doit rien écraser.
  const seq = useRef(0);

  const load = useCallback(async () => {
    const mine = ++seq.current;
    const d = await loadData();
    if (lvId != null) {
      let list = await d.getPrestationsLv(lvId).catch(() => null);
      // Bon neuf ou vierge sans prestation (depuis la numérotation du 07/12, la lettre existe dès
      // l'ouverture : la reprise « lettre pas encore créée » ne se déclenchait plus) : la PREMIÈRE
      // prestation de la dernière lettre du chauffeur est reprise et enregistrée (comme front/
      // promotePendingPrestation), avec sa quantité, son unité et son matériel.
      if (list && list.length === 0 && reprendre && !readOnly && chauffeurId != null && mine === seq.current) {
        const prefill = await d.rpcDernierePrestation(chauffeurId).catch(() => null);
        if (prefill && (prefill.prestation_id != null || prefill.unite) && mine === seq.current) {
          await d
            .createPrestationLigne({
              lv_id: lvId,
              prestation_id: prefill.prestation_id ?? null,
              quantite: prefill.quantite ?? (prefill.prestation_id != null ? 1 : null),
              unite: prefill.unite ?? null,
              materiel_id: prefill.materiel_id ?? defaultMateriel(camionId, camions),
              ordre: 1,
            })
            .catch(() => undefined);
          list = await d.getPrestationsLv(lvId).catch(() => list);
        }
      }
      if (list && mine === seq.current) {
        const aCompleter = readOnly ? [] : prestationsSansQuantite(list);
        for (const r of aCompleter) void patchRemote("lv_prestations", r.id, { quantite: 1 }).catch(() => undefined);
        setRows(aCompleter.length ? list.map((r) => (aCompleter.includes(r) ? { ...r, quantite: 1 } : r)) : list);
      }
      return;
    }
    setRows([]);
    if (chauffeurId == null) return;
    const prefill = await d.rpcDernierePrestation(chauffeurId).catch(() => null);
    // Réponse périmée (une prestation a été ajoutée entre-temps) : on ne propose plus rien.
    if (mine !== seq.current) return;
    if (prefill && (prefill.prestation_id != null || prefill.unite)) {
      setPending({
        prestation_id: prefill.prestation_id ?? null,
        // Dernière quantité prioritaire ; sinon 1 si la prestation est déjà choisie.
        quantite: prefill.quantite ?? (prefill.prestation_id != null ? 1 : null),
        unite: prefill.unite ?? null,
        materiel_id: prefill.materiel_id ?? defaultMateriel(camionId, camions),
      });
    }
    // camionId / camions : seulement à l'ouverture
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lvId, chauffeurId, readOnly, reprendre]);

  // Résumé remonté à la fiche du bon (ligne « Prestations » quand elle est repliée).
  const resume = resumePrestations(rows, prestations);
  useEffect(() => {
    onResume?.(resume);
  }, [resume, onResume]);

  useEffect(() => {
    // Chargement à l'ouverture de la lettre.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const promote = async (p: Pending) => {
    setPending(p);
    try {
      const id = await ensureLv();
      await (await loadData()).createPrestationLigne({ lv_id: id, ...p, ordre: 1 });
      setPending(null);
      setRows(await (await loadData()).getPrestationsLv(id));
    } catch {
      notifyError("Prestation non enregistrée pour le moment : votre saisie est conservée.");
    }
  };

  const add = async () => {
    try {
      const id = await ensureLv();
      const d = await loadData();
      seq.current++; // tout chargement en vol est désormais périmé
      await d.createPrestationLigne({
        lv_id: id,
        unite: "jour",
        materiel_id: defaultMateriel(camionId, camions),
        ordre: rows.length + 1,
      });
      const mine = ++seq.current;
      const list = await d.getPrestationsLv(id);
      if (mine === seq.current) setRows(list);
    } catch {
      notifyError("Impossible d'ajouter la prestation pour le moment (hors ligne ?). La création nécessite le réseau.");
    }
  };

  const save = (ligne: LvPrestation, patch: Partial<LvPrestation>) => {
    setRows((r) => r.map((x) => (x.id === ligne.id ? { ...x, ...patch } : x)));
    void patchRemote("lv_prestations", ligne.id, patch as Record<string, unknown>).catch(() =>
      notifyError("Modification non enregistrée. Vérifiez le réseau puis réessayez."),
    );
  };

  const remove = async (ligne: LvPrestation) => {
    const d = await loadData();
    await d.deletePrestationLigne(ligne.id);
    setRows((r) => r.filter((x) => x.id !== ligne.id));
    notifyDeleted("Prestation supprimée", async () => {
      const { id: _id, ...rest } = ligne;
      await d.createPrestationLigne(rest);
      await load();
    });
  };

  const uniteFor = (prestationId: string, current: string | null) => prestations.find((p) => String(p.id) === prestationId)?.unite_defaut ?? current;

  return (
    <section aria-labelledby="prestations-title" className={embedded ? "flex flex-col gap-3 border-t pt-4" : "flex flex-col gap-3 rounded-xl border bg-card p-4"}>
      <div className="flex items-center justify-between">
        <h2 id="prestations-title" className={`flex items-center gap-2 ${TYPO.titreCarte}`}>
          Prestations
          <InfoPopover label="Prestations">{HELP.prestations}</InfoPopover>
        </h2>
        {!readOnly && (
          <AddTextButton aria-label="Ajouter une prestation" className="-mr-3" onClick={() => void add()}>
            Ajouter
          </AddTextButton>
        )}
      </div>
      {rows.length === 0 && !pending && <p className="text-sm text-muted-foreground">Aucune prestation (facultatif).</p>}
      <ul className="flex flex-col gap-3 [&>li:not(:first-child)]:border-t [&>li:not(:first-child)]:pt-3" aria-label="Prestations de la lettre">
        {pending && (
          <PrestationRow
            key="pending"
            index={0}
            value={pending}
            readOnly={readOnly}
            prestations={prestations}
            materiels={materiels}
            onChange={(patch) => {
              const next = { ...pending, ...patch };
              if (patch.prestation_id !== undefined) next.unite = uniteFor(String(patch.prestation_id ?? ""), next.unite);
              void promote(next);
            }}
            onDelete={() => setPending(null)}
          />
        )}
        {rows.map((r, i) => (
          <PrestationRow
            key={r.id}
            index={i + (pending ? 1 : 0)}
            value={r}
            readOnly={readOnly}
            prestations={prestations}
            materiels={materiels}
            onChange={(patch) => {
              if (patch.prestation_id !== undefined) {
                const unite = uniteFor(String(patch.prestation_id ?? ""), r.unite);
                if (unite !== r.unite) patch = { ...patch, unite };
              }
              save(r, patch);
            }}
            onDelete={() => void remove(r)}
          />
        ))}
      </ul>
    </section>
  );
}

function PrestationRow({
  index,
  value,
  readOnly,
  prestations,
  materiels,
  onChange,
  onDelete,
}: {
  index: number;
  value: Pending;
  readOnly: boolean;
  prestations: Prestation[];
  materiels: Materiel[];
  onChange: (patch: Partial<LvPrestation>) => void;
  onDelete: () => void;
}) {
  const [qte, setQte] = useState(frQty(value.quantite));
  // « 1 » posé automatiquement au choix de la prestation (jamais une saisie).
  const [autoQty, setAutoQty] = useState(false);
  const n = index + 1;
  const toId = (v: string) => (v === "" ? null : Number(v));
  const libelle = prestations.find((p) => p.id === value.prestation_id)?.libelle;
  return (
    // Suppression toujours à droite : rangée 1, dernière colonne (en mobile, sur la
    // rangée du nom de la prestation, plus entre l'unité et le matériel).
    <li className="grid grid-cols-[minmax(0,1fr)_5.5rem_7rem_3rem] items-center gap-2 max-[480px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_3rem]">
      <select aria-label={`Prestation ${n}`} className={`${nativeControlClass} max-[480px]:col-span-2`} disabled={readOnly} value={value.prestation_id != null ? String(value.prestation_id) : ""} onChange={(e) => {
          const prestation_id = toId(e.target.value);
          const q = quantiteAuChoix(prestation_id, parseFrFloat(qte), autoQty);
          if (!q) return onChange({ prestation_id });
          setAutoQty(q.auto);
          setQte(frQty(q.quantite));
          onChange({ prestation_id, quantite: q.quantite });
        }}>
        <option value="">Prestation…</option>
        {prestations.filter((p) => p.actif !== false).map((p) => (
          <option key={p.id} value={String(p.id)}>
            {p.libelle}
          </option>
        ))}
      </select>
      <input aria-label={`Quantité de la prestation ${n}`} inputMode="decimal" placeholder="Quantité" className={`${nativeControlClass} max-[480px]:col-start-1`} disabled={readOnly} value={qte} onChange={(e) => { setAutoQty(false); setQte(e.target.value); }} onBlur={() => onChange({ quantite: parseFrFloat(qte) })} />
      <select aria-label={`Unité de la prestation ${n}`} className={nativeControlClass} disabled={readOnly} value={value.unite ?? "jour"} onChange={(e) => onChange({ unite: e.target.value })}>
        {UNITES_PRESTATION.map((u) => (
          <option key={u.value} value={u.value}>
            {u.label}
          </option>
        ))}
      </select>
      <select aria-label={`Matériel de la prestation ${n}`} className={`${nativeControlClass} col-span-3 max-[480px]:col-span-2`} disabled={readOnly} value={value.materiel_id != null ? String(value.materiel_id) : ""} onChange={(e) => onChange({ materiel_id: toId(e.target.value) })}>
        <option value="">Matériel…</option>
        {materiels.filter((m) => m.actif !== false).map((m) => (
          <option key={m.id} value={String(m.id)}>
            {m.libelle}
          </option>
        ))}
      </select>
      {!readOnly && (
        <RowDeleteButton
          label={`Supprimer la prestation ${n}${libelle ? ` (${libelle})` : ""}`}
          className="col-start-4 row-start-1 max-[480px]:col-start-3"
          onClick={onDelete}
        />
      )}
    </li>
  );
}
