import { SecondaryButton } from "@/components/app/secondary-button";
/**
 * Signature (port de front/ beta.25-33) :
 * - panneau « Signer » à UNE action (maquette validée par Manu le 10/12/2026 : « On clique
 *   ça envoie ! ») : un bloc par signataire (lettres regroupées par contact), deux boutons
 *   côte à côte « Sur place » / « Par mail », aucune confirmation ; contact sans e-mail
 *   grisé ; lettres sans contact signalées (elles ne partent pas) ;
 * - sur place : récapitulatif des lettres puis cadre de signature au doigt
 *   (signature_pad), export PNG noir recadré au format 2:1, « Valider » envoie
 *   au worker ; aucune mise à jour de l'appli pendant la signature ;
 * - signature déjà en cours (enregistrement ou attente du client par mail) :
 *   feuille dédiée (renvoyer le lien, annuler et recommencer).
 */
import { useQueryClient } from "@tanstack/react-query";
import { Eraser, PenLine, RotateCcw, Send, Signature } from "lucide-react";
import SignaturePad from "signature_pad";
import { useEffect, useRef, useState } from "react";
import { BrandButton } from "@/components/app/brand-button";
import { confirm } from "@/components/app/confirm";
import { Sheet } from "@/components/app/sheet";
import { loadData, queryKeys } from "@/lib/api/queries";
import type { Contact, LettreVoiture } from "@/lib/api/types";
import { markBusy } from "@/lib/app-update";
import { groupBySignataire, type SignataireGroup } from "@/lib/logic/signature-group";
import { exportLayout, strokesBBox } from "@/lib/logic/signature-pad";
import { notifyError, notifySuccess } from "@/lib/notify";
import { plur, signatureManageState } from "@/features/mes-lv/lv-list-logic";
import { annulerDemandeSignature, setSignHandler, signalSignatureChange } from "./sign-launcher";
import { RecapCards } from "./recap-cards";
import { cn } from "@/lib/utils";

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

export function SignatureFlow() {
  const qc = useQueryClient();
  const [lvs, setLvs] = useState<LettreVoiture[] | null>(null);
  const [groups, setGroups] = useState<SignataireGroup[]>([]);
  const [sansContact, setSansContact] = useState<LettreVoiture[]>([]);
  const [pad, setPad] = useState<{ lvIds: number[]; signerName: string; lvs: LettreVoiture[]; contactId: number } | null>(null);
  const [progress, setProgress] = useState<LettreVoiture | null>(null);
  const [busy, setBusy] = useState<false | "preparing" | "finalizing">(false);
  // Un seul envoi à la fois : un double toucher ne part pas deux fois (incident bêta 08/12/2026).
  const envoiEnCours = useRef(false);
  const [envoi, setEnvoi] = useState<number | null>(null); // contact en cours d'envoi

  const openChoice = async (selection: LettreVoiture[]) => {
    const contacts = (await (await loadData()).listContacts().catch(() => [] as Contact[])) as Contact[];
    const byId = new Map(contacts.map((c) => [c.id, c]));
    const g = groupBySignataire(selection as never[], byId as never);
    setGroups(g.groups);
    setSansContact(g.sansContact as LettreVoiture[]);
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

  const lettresDe = (g: SignataireGroup) => (lvs ?? []).filter((lv) => g.lvIds.includes(Number(lv.id)));

  /** Un signataire de moins dans le panneau (signé sur place ou envoyé) ; plus personne : fermé. */
  const retirer = (contactId: number) => {
    const reste = groups.filter((g) => g.contactId !== contactId);
    setGroups(reste);
    if (!reste.some((g) => g.hasEmail)) setLvs(null);
  };

  /** « Sur place » : l'écran plein écran de signature, tout de suite (aucune question). */
  const surPlace = (g: SignataireGroup) => {
    if (envoiEnCours.current || !g.hasEmail) return;
    setPad({ lvIds: g.lvIds.map(Number), signerName: g.nom, lvs: lettresDe(g), contactId: g.contactId });
  };

  /** « Par mail » : envoi immédiat à CE signataire (aucune confirmation). Un seul envoi à la fois. */
  const parMail = async (g: SignataireGroup) => {
    if (envoiEnCours.current || !g.hasEmail || lvs === null) return;
    envoiEnCours.current = true;
    setEnvoi(g.contactId);
    try {
      await (await loadData()).workerSignatureParMail(g.lvIds.map(Number));
      await refresh();
      signalSignatureChange(g.lvIds.map(Number));
      notifySuccess(`1 lot envoyé : ${g.email} (${plur(g.count, "lettre", "lettres")}).`);
      retirer(g.contactId);
    } catch (err) {
      const msg = String((err as Error)?.message ?? "");
      notifyError(/\b409\b/.test(msg) ? "Lettre déjà signée." : `Envoi impossible à ${g.email}. Réessayez dans un instant.`);
    } finally {
      envoiEnCours.current = false;
      setEnvoi(null);
    }
  };

  const plusieurs = groups.length > 1;
  return (
    <>
      <Sheet open={lvs !== null && pad === null} onOpenChange={(o) => !o && setLvs(null)} title="Signer">
        <div className="flex flex-col gap-5 pb-2">
          {groups.map((g) => {
            const occupe = envoi === g.contactId;
            const inactif = !g.hasEmail || envoi !== null;
            const suffixe = plusieurs ? ` : ${g.nom}` : "";
            return (
              <section key={g.contactId} aria-label={g.nom} data-signataire="" className={cn("flex flex-col gap-2", !g.hasEmail && "text-muted-foreground")}>
                {plusieurs || !g.hasEmail ? (
                  <p className="flex flex-col">
                    <span className="font-medium">{g.nom}</span>
                    <span className="text-sm text-muted-foreground">
                      {g.hasEmail ? `${g.email} · ${plur(g.count, "lettre", "lettres")}` : "E-mail manquant"}
                    </span>
                  </p>
                ) : (
                  <p className="flex flex-wrap items-center gap-x-1 text-[length:var(--fs-body)]">
                    <span className="font-medium">{g.nom}</span>
                    <span className="text-muted-foreground">· {g.email}</span>
                  </p>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <BrandButton className="w-full min-w-0" leadingIcon={Signature} disabled={inactif} aria-label={`Signer sur place${suffixe}`} onClick={() => surPlace(g)}>
                    Sur place
                  </BrandButton>
                  <BrandButton className="w-full min-w-0" leadingIcon={Send} loading={occupe} disabled={inactif} aria-label={`Envoyer par mail pour signature${suffixe}`} onClick={() => void parMail(g)}>
                    Par mail
                  </BrandButton>
                </div>
              </section>
            );
          })}
          {sansContact.length > 0 && (
            <p className="rounded-xl bg-status-soon-bg px-3 py-2 text-sm text-status-soon">
              {plur(sansContact.length, "lettre sans contact signataire", "lettres sans contact signataire")} : ne partira pas.
            </p>
          )}
        </div>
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
              // Retour au panneau avec les signataires restants (fermé s'il n'en reste aucun).
              retirer(pad.contactId);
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
