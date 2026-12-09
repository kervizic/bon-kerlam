import { SecondaryButton } from "@/components/app/secondary-button";
/**
 * Signature (port de front/ beta.25-33) :
 * - choix du mode : « Sur place » (UN signataire, sur ce téléphone) ou « Par
 *   mail » (un envoi par signataire) ; lettres regroupées par contact
 *   signataire ; contact sans e-mail non sélectionnable ; lettres sans contact
 *   signalées (elles ne partent pas) ;
 * - sur place : récapitulatif des lettres puis cadre de signature au doigt
 *   (signature_pad), export PNG noir recadré au format 2:1, « Valider » envoie
 *   au worker ; aucune mise à jour de l'appli pendant la signature ;
 * - signature déjà en cours (enregistrement ou attente du client par mail) :
 *   feuille dédiée (renvoyer le lien, annuler et recommencer).
 */
import { useQueryClient } from "@tanstack/react-query";
import { Eraser, Mail, PenLine, RotateCcw, Smartphone } from "lucide-react";
import SignaturePad from "signature_pad";
import { useEffect, useRef, useState } from "react";
import { BrandButton } from "@/components/app/brand-button";
import { confirm } from "@/components/app/confirm";
import { Sheet } from "@/components/app/sheet";
import { Tabs, TabsItem } from "@/components/ui/tabs";
import { loadData, queryKeys } from "@/lib/api/queries";
import type { Contact, LettreVoiture } from "@/lib/api/types";
import { markBusy } from "@/lib/app-update";
import { groupBySignataire, signatureBatches, type SignataireGroup } from "@/lib/logic/signature-group";
import { exportLayout, strokesBBox } from "@/lib/logic/signature-pad";
import { notifyError, notifySuccess } from "@/lib/notify";
import { plur, signatureManageState } from "@/features/mes-lv/lv-list-logic";
import { annulerDemandeSignature, setSignHandler, signalSignatureChange } from "./sign-launcher";
import { RecapCards } from "./recap-cards";
import { RadioGroup, RadioItem } from "@/components/ui/radio-group";
import { Checkbox } from "@/components/ui/checkbox";

type Mode = "sur_place" | "par_mail";

/** Exporte la signature en PNG noir, recadré, au format 2:1 (front _signPadExportPng). */
export function exportSignaturePng(pad: SignaturePad): string | null {
  const groups = pad.toData();
  const strokes = groups.map((g) => g.points.map((p) => ({ x: p.x, y: p.y })));
  const bbox = strokesBBox(strokes);
  if (!bbox) return null;
  const layout = exportLayout(bbox);
  const margin = 24;
  const tx = layout.tx ?? ((x: number) => (x - bbox.minX + margin) * layout.scale + layout.cx);
  const ty = layout.ty ?? ((y: number) => (y - bbox.minY + margin) * layout.scale + layout.cy);
  const canvas = document.createElement("canvas");
  canvas.width = layout.outW;
  canvas.height = layout.outH;
  const out = new SignaturePad(canvas, { penColor: "#000000", minWidth: 1.5 * layout.scale, maxWidth: 3.5 * layout.scale });
  out.fromData(groups.map((g) => ({ ...g, penColor: "#000000", points: g.points.map((p) => ({ ...p, x: tx(p.x), y: ty(p.y) })) })));
  return canvas.toDataURL("image/png");
}

/** Un seul signataire possible avec un e-mail : déjà choisi ; sinon rien. */
function unSeul(groups: SignataireGroup[]): number[] {
  return groups.length === 1 && groups[0]!.hasEmail ? [groups[0]!.contactId] : [];
}

export function SignatureFlow() {
  const qc = useQueryClient();
  const [lvs, setLvs] = useState<LettreVoiture[] | null>(null);
  const [groups, setGroups] = useState<SignataireGroup[]>([]);
  const [sansContact, setSansContact] = useState<LettreVoiture[]>([]);
  const [mode, setMode] = useState<Mode>("sur_place");
  const [checked, setChecked] = useState<number[]>([]);
  const [pad, setPad] = useState<{ lvIds: number[]; signerName: string; lvs: LettreVoiture[] } | null>(null);
  const [progress, setProgress] = useState<LettreVoiture | null>(null);
  const [busy, setBusy] = useState<false | "preparing" | "finalizing">(false);
  // Un seul envoi à la fois : un double toucher ne part pas deux fois (incident bêta 08/12/2026).
  const envoiEnCours = useRef(false);
  const [envoi, setEnvoi] = useState(false);

  const openChoice = async (selection: LettreVoiture[]) => {
    const contacts = (await (await loadData()).listContacts().catch(() => [] as Contact[])) as Contact[];
    const byId = new Map(contacts.map((c) => [c.id, c]));
    const g = groupBySignataire(selection as never[], byId as never);
    setGroups(g.groups);
    setSansContact(g.sansContact as LettreVoiture[]);
    setMode("sur_place");
    // Un seul signataire possible (un bon, ou des bons du même contact) : déjà choisi.
    setChecked(unSeul(g.groups));
    setLvs(selection);
  };

  useEffect(() => {
    setSignHandler((selection) => {
      // Une seule lettre déjà en signature : feuille « signature déjà en cours ».
      if (selection.length === 1 && signatureManageState(selection[0]!)) return setProgress(selection[0]!);
      void openChoice(selection);
    });
    return () => setSignHandler(null);
  }, []);

  const refresh = () => qc.invalidateQueries({ queryKey: queryKeys.lettres });

  const confirmSigner = async () => {
    // Envoi en cours, ou feuille déjà fermée (second toucher sur la feuille qui
    // se referme) : rien.
    if (envoiEnCours.current || lvs === null) return;
    const plan = signatureBatches(groups, mode, checked);
    if (!plan.ok || !plan.batches) return notifyError(plan.reason ?? "Choisissez au moins un signataire.");
    const selection = lvs ?? [];
    setLvs(null);
    if (mode === "sur_place") {
      const batch = plan.batches[0]!;
      const group = groups.find((g) => g.contactId === batch.contactId);
      setPad({ lvIds: batch.lvIds, signerName: group?.nom ?? "", lvs: selection.filter((lv) => batch.lvIds.includes(Number(lv.id))) });
      return;
    }
    envoiEnCours.current = true;
    setEnvoi(true);
    const d = await loadData();
    const done: string[] = [];
    const envoyees: number[] = [];
    try {
      for (const batch of plan.batches) {
        try {
          await d.workerSignatureParMail(batch.lvIds);
          done.push(`${batch.email} (${plur(batch.lvIds.length, "lettre", "lettres")})`);
          envoyees.push(...batch.lvIds.map(Number));
        } catch (err) {
          const msg = String((err as Error)?.message ?? "");
          notifyError(/\b409\b/.test(msg) ? "Lettre déjà signée." : `Envoi impossible à ${batch.email}. Réessayez dans un instant.`);
        }
      }
      await refresh();
      if (envoyees.length) signalSignatureChange(envoyees);
    } finally {
      envoiEnCours.current = false;
      setEnvoi(false);
    }
    if (done.length) notifySuccess(`${plur(done.length, "lot envoyé", "lots envoyés")} : ${done.join(" · ")}.`);
  };

  const singleMode = mode === "sur_place";
  // Choix entre signataires : SEULEMENT pour une signature groupée aux contacts différents
  // (Manu 09/12/2026 : « on ne peut avoir ni plusieurs signataires ni plusieurs contacts sur un bon »).
  const choix = groups.length > 1;
  const signables = groups.filter((g) => g.hasEmail);
  const sansEmail = groups.filter((g) => !g.hasEmail);
  return (
    <>
      <Sheet
        open={lvs !== null}
        onOpenChange={(o) => !o && setLvs(null)}
        title="Signer"
        description={choix ? (singleMode ? "Choisissez un signataire : signature sur ce téléphone." : "Choisissez un ou plusieurs signataires : un envoi par signataire.") : undefined}
        footer={
          <BrandButton leadingIcon={singleMode ? Smartphone : Mail} loading={envoi} disabled={envoi || checked.length === 0} onClick={() => void confirmSigner()}>
            {singleMode ? "Signer sur ce téléphone" : "Envoyer par mail"}
          </BrandButton>
        }
      >
        <Tabs aria-label="Mode de signature" selectedIndex={singleMode ? 0 : 1} onSelect={(i) => (setMode(i === 0 ? "sur_place" : "par_mail"), setChecked(unSeul(groups)))}>
          <TabsItem index={0} icon={Smartphone} label="Sur place" />
          <TabsItem index={1} icon={Mail} label="Par mail" />
        </Tabs>
        {!choix ? (
          // Un seul signataire : une simple ligne, rien à choisir.
          groups[0] && (
            <p className="flex min-h-12 flex-wrap items-center gap-x-1 px-1 text-[length:var(--fs-body)]" data-signataire="">
              <span className="font-medium">{groups[0].nom}</span>
              <span className="text-muted-foreground">· {groups[0].hasEmail ? groups[0].email : "e-mail manquant : signature impossible"}</span>
            </p>
          )
        ) : singleMode ? (
          <RadioGroup aria-label="Signataire" value={checked[0] != null ? String(checked[0]) : ""} onValueChange={(v) => setChecked([Number(v)])}>
            {signables.map((g, i) => (
              <RadioItem key={g.contactId} index={i} value={String(g.contactId)} label={`${g.nom} · ${g.email} · ${plur(g.count, "lettre", "lettres")}`} />
            ))}
          </RadioGroup>
        ) : (
          <div role="group" aria-label="Signataires" className="flex flex-col gap-1">
            {signables.map((g) => (
              <label key={g.contactId} className="flex min-h-12 items-center gap-3 rounded-lg px-1">
                <Checkbox
                  checked={checked.includes(g.contactId)}
                  onCheckedChange={(c) => setChecked((prev) => (c ? [...prev, g.contactId] : prev.filter((x) => x !== g.contactId)))}
                  aria-label={`${g.nom} · ${g.email}`}
                />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{g.nom}</span>
                  <span className="block text-sm text-muted-foreground">{g.email}</span>
                </span>
                <span className="text-sm text-muted-foreground">{plur(g.count, "lettre", "lettres")}</span>
              </label>
            ))}
          </div>
        )}
        {choix &&
          sansEmail.map((g) => (
            <p key={g.contactId} className="px-1 text-sm text-muted-foreground">
              {g.nom} ({plur(g.count, "lettre", "lettres")}) : e-mail manquant, signature impossible.
            </p>
          ))}
        {sansContact.length > 0 && (
          <p className="rounded-xl bg-status-soon-bg px-3 py-2 text-sm text-status-soon">
            {plur(sansContact.length, "lettre sans contact signataire", "lettres sans contact signataire")} : ne partira pas.
          </p>
        )}
      </Sheet>

      {pad && (
        <SignaturePadSheet
          {...pad}
          busy={busy}
          onClose={() => setPad(null)}
          onValidate={async (png) => {
            setBusy("preparing");
            try {
              await (await loadData()).workerSignatureSurPlace(pad.lvIds, png);
              setBusy("finalizing");
              await refresh();
              signalSignatureChange(pad.lvIds);
              setPad(null);
              notifySuccess("Signature enregistrée.");
            } catch {
              notifyError("Signature non enregistrée. Vérifiez le réseau puis réessayez.");
            } finally {
              setBusy(false);
            }
          }}
        />
      )}

      <Sheet
        open={progress !== null}
        onOpenChange={(o) => !o && setProgress(null)}
        title="Signature déjà en cours"
        description={
          progress && signatureManageState(progress) === "mail"
            ? "Cette lettre est en attente de signature du client (par mail)."
            : "La signature de cette lettre est en cours d'enregistrement."
        }
        footer={
          <>
            {progress && signatureManageState(progress) === "mail" && (
              <SecondaryButton
                onClick={async () => {
                  try {
                    await (await loadData()).workerSignatureResend([progress.id]);
                    notifySuccess("Lien renvoyé au client.");
                    setProgress(null);
                  } catch {
                    notifyError("Renvoi impossible. Réessayez dans un instant.");
                  }
                }}
              >
                Renvoyer le lien
              </SecondaryButton>
            )}
            <SecondaryButton
              onClick={async () => {
                const lv = progress;
                if (!lv) return;
                if (await annulerDemandeSignature([lv.id])) {
                  setProgress(null);
                  await refresh();
                }
              }}
            >
              Annuler la demande
            </SecondaryButton>
            <SecondaryButton
              leadingIcon={RotateCcw}
              onClick={async () => {
                const lv = progress;
                if (!lv || !(await confirm({ title: "Annuler la signature en cours et recommencer ?", confirmLabel: "Recommencer" }))) return;
                try {
                  await (await loadData()).workerSignatureCancel([lv.id]);
                  setProgress(null);
                  await refresh();
                  signalSignatureChange([lv.id]);
                  await openChoice([{ ...lv, statut: "en_cours", signature_job_state: null, signature_mode: null } as LettreVoiture]);
                } catch {
                  notifyError("Annulation impossible. Réessayez dans un instant.");
                }
              }}
            >
              Annuler et recommencer
            </SecondaryButton>
          </>
        }
      />
    </>
  );
}

function SignaturePadSheet({
  lvs,
  signerName,
  busy,
  onClose,
  onValidate,
}: {
  lvIds: number[];
  lvs: LettreVoiture[];
  signerName: string;
  busy: false | "preparing" | "finalizing";
  onClose: () => void;
  onValidate: (png: string) => Promise<void>;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const padRef = useRef<SignaturePad | null>(null);
  const [empty, setEmpty] = useState(true);

  // Aucune mise à jour automatique de l'appli tant que la feuille est ouverte.
  useEffect(() => markBusy("signature"), []);

  const attach = (canvas: HTMLCanvasElement | null) => {
    canvasRef.current = canvas;
    if (!canvas || padRef.current) return;
    const ratio = Math.max(window.devicePixelRatio || 1, 1);
    canvas.width = canvas.offsetWidth * ratio;
    canvas.height = canvas.offsetHeight * ratio;
    canvas.getContext("2d")?.scale(ratio, ratio);
    const pad = new SignaturePad(canvas, { penColor: getComputedStyle(canvas).color || "#000000" });
    pad.addEventListener("endStroke", () => setEmpty(pad.isEmpty()));
    padRef.current = pad;
  };

  return (
    <Sheet
      open
      onOpenChange={(o) => !o && onClose()}
      title="Signature du client"
      description={signerName ? `Signataire : ${signerName}` : undefined}
      size="lg"
      // Plein écran d'emblée (Manu 09/12/2026 : « les infos sont condensées pour la vérification »).
      plein
      footer={
        <>
          <SecondaryButton
            leadingIcon={Eraser}
            onClick={() => {
              padRef.current?.clear();
              setEmpty(true);
            }}
          >
            Effacer
          </SecondaryButton>
          <BrandButton
            leadingIcon={PenLine}
            loading={!!busy}
            disabled={empty}
            onClick={() => {
              const pad = padRef.current;
              const png = pad && !pad.isEmpty() ? exportSignaturePng(pad) : null;
              if (!png) return notifyError("Merci de signer dans le cadre avant de valider.");
              void onValidate(png);
            }}
          >
            Valider
          </BrandButton>
        </>
      }
    >
      {/* Récapitulatif lisible EN ENTIER (plus de boîte interne tronquée) : le panneau défile. */}
      <RecapCards lvs={lvs} />
      <p className="text-sm text-muted-foreground">En signant, vous acceptez les lettres de voiture ci-dessus.</p>
      <p aria-live="polite" className="text-sm font-medium empty:hidden">
        {busy === "preparing" ? "Préparation du document…" : busy === "finalizing" ? "Signature enregistrée, finalisation…" : ""}
      </p>
      <div className="relative">
        <canvas
          ref={attach}
          aria-label="Cadre de signature : signez avec le doigt"
          // Le geste de signature ne doit pas faire glisser (fermer) le tiroir mobile.
          data-vaul-no-drag=""
          role="img"
          className="aspect-[3/2] w-full touch-none rounded-xl border-2 border-dashed bg-card text-foreground"
        />
        {empty && <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">Signez ici</span>}
      </div>
    </Sheet>
  );
}
