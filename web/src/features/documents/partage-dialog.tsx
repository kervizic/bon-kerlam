import { TextAction } from "@/components/app/text-action";
import { SecondaryButton } from "@/components/app/secondary-button";
/**
 * Partage des documents par QR code / lien valable 1 h (Manu 09/12/2026). Outil
 * métier admis par-dessus la page (data-outil-metier="partage-qr").
 * 1. cocher les documents (les siens cochés ; Manu 10/12/2026 : aussi, à cocher, les documents
 *    d'entreprise et de clients que l'écran Documents montre) ; 2. QR en grand + « Valable jusqu'à HH:MM »,
 * envoi par e-mail (une adresse), copier / envoyer le lien, arrêter le partage.
 * Le jeton n'existe qu'ici, en mémoire : le serveur n'en garde que le haché.
 */
import { Expiry, ThumbStack } from "./documents-page";
import { Vignette, type usePartagesVisibles } from "./documents-partages";
import { nbFichiersTexte } from "@/lib/logic/doc-partages";
import { useQueryClient } from "@tanstack/react-query";
import { Copy, Mail, Send, Share2, StopCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { BrandButton } from "@/components/app/brand-button";
import { confirm } from "@/components/app/confirm";
import { FormField, nativeControlClass } from "@/components/app/form-field";
import { QrCode } from "@/components/app/qr-code";
import { Sheet } from "@/components/app/sheet";
import { Checkbox } from "@/components/ui/checkbox";
import { loadData } from "@/lib/api/queries";
import type { PartageCree } from "@/lib/api/data";
import { docShortTitle, type DocRow } from "@/lib/logic/doc-store";
import { notifyError, notifySuccess } from "@/lib/notify";

export const hhmm = (iso: string) => new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

type DocPartageable = DocRow & { id?: string };

export function PartageDialog({
  open,
  onClose,
  docs,
  chauffeurId = null,
  partages,
}: {
  open: boolean;
  onClose: () => void;
  docs: DocPartageable[];
  /** Bureau (admin) : documents de la fiche de ce chauffeur. */
  chauffeurId?: number | string | null;
  /** Documents d'entreprise et de clients affichés à l'écran (groupes), à cocher en plus. */
  partages?: ReturnType<typeof usePartagesVisibles>;
}) {
  const qc = useQueryClient();
  const [coches, setCoches] = useState<Set<string>>(() => new Set(docs.map((d) => String(d.id))));
  const [partage, setPartage] = useState<PartageCree | null>(null);
  const [arrete, setArrete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dest, setDest] = useState("");
  const [maintenant, setMaintenant] = useState(() => Date.now());

  useEffect(() => {
    if (!partage) return;
    const t = setInterval(() => setMaintenant(Date.now()), 20_000);
    return () => clearInterval(t);
  }, [partage]);

  const fermer = () => {
    void qc.invalidateQueries({ queryKey: ["partages"] });
    onClose();
  };

  const creer = async () => {
    setBusy(true);
    try {
      setPartage(await (await loadData()).creerPartage([...coches], chauffeurId));
      setMaintenant(Date.now());
    } catch (e) {
      notifyError(e instanceof Error ? e.message : "Le partage n'a pas pu être créé.");
    } finally {
      setBusy(false);
    }
  };

  const envoyer = async () => {
    if (!partage) return;
    setBusy(true);
    try {
      await (await loadData()).envoyerPartageMail(partage.id, partage.jeton, dest.trim());
      notifySuccess(`Lien envoyé à ${dest.trim()}`);
      setDest("");
    } catch (e) {
      notifyError(e instanceof Error ? e.message : "L'e-mail n'a pas pu être envoyé.");
    } finally {
      setBusy(false);
    }
  };

  const arreter = async () => {
    if (!partage) return;
    if (!(await confirm({ title: "Arrêter le partage ?", description: "Le lien et le QR code ne fonctionneront plus.", confirmLabel: "Arrêter", destructive: true }))) return;
    await (await loadData()).arreterPartage(partage.id);
    setArrete(true);
  };

  const copier = async () => {
    if (!partage) return;
    try {
      await navigator.clipboard.writeText(partage.lien);
      notifySuccess("Lien copié");
    } catch {
      notifyError("Copie impossible : utilisez « Envoyer le lien ».");
    }
  };
  const peutPartager = typeof navigator !== "undefined" && typeof navigator.share === "function";

  const expire = partage ? new Date(partage.expire_le).getTime() <= maintenant : false;
  const reste = partage ? Math.max(0, Math.ceil((new Date(partage.expire_le).getTime() - maintenant) / 60_000)) : 0;

  return (
    <Sheet open={open} onOpenChange={(o) => !o && fermer()} title="Partager les documents" description={partage ? undefined : "Lien et QR code valables 1 heure."} size="lg">
      <div data-outil-metier="partage-qr" className="flex flex-col gap-4 pb-2">
        {!partage ? (
          <>
            {docs.length > 0 && !!partages?.groupes.length && <h3 className="text-sm font-medium text-muted-foreground">Mes documents</h3>}
            {docs.length > 0 && (
            <ul className="flex flex-col gap-1" aria-label="Documents à partager">
              {docs.map((d) => {
                const id = String(d.id);
                return (
                  <li key={id}>
                    <label className="flex min-h-12 items-center gap-3 rounded-lg px-1">
                      <Checkbox
                        checked={coches.has(id)}
                        onCheckedChange={(c) => setCoches((s) => { const n = new Set(s); if (c) n.add(id); else n.delete(id); return n; })}
                        aria-label={docShortTitle(d)}
                      />
                      <ThumbStack doc={{ ...d, files: (d as { files?: Record<string, Blob> }).files ?? {} }} />
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium break-words">{docShortTitle(d)}</span>
                        <span className="block">
                          <Expiry doc={d} />
                        </span>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
            )}
            {partages?.groupes.map((g) => (
              <section key={g.titre} aria-label={g.titre} className="flex flex-col gap-1">
                <h3 className="text-sm font-medium text-muted-foreground">{g.titre}</h3>
                <ul className="flex flex-col gap-1" aria-label={`À partager : ${g.titre}`}>
                  {g.docs.map((d) => {
                    const titre = partages.titre(d);
                    return (
                      <li key={d.id}>
                        <label className="flex min-h-12 items-center gap-3 rounded-lg px-1">
                          <Checkbox
                            checked={coches.has(d.id)}
                            onCheckedChange={(c) => setCoches((s) => { const n = new Set(s); if (c) n.add(d.id); else n.delete(d.id); return n; })}
                            aria-label={titre}
                          />
                          <Vignette doc={d} />
                          <span className="min-w-0 flex-1">
                            <span className="block font-medium break-words">{titre}</span>
                            <span className="block text-sm text-muted-foreground">{nbFichiersTexte(d)}</span>
                          </span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
            <BrandButton leadingIcon={Share2} loading={busy} disabled={coches.size === 0} onClick={() => void creer()}>
              Créer le lien (1 heure)
            </BrandButton>
          </>
        ) : arrete || expire ? (
          <div role="status" className="flex flex-col items-center gap-3 py-6 text-center">
            <p className="font-medium">{arrete ? "Partage arrêté." : "Lien expiré."}</p>
            <p className="text-sm text-muted-foreground">Le lien et le QR code ne fonctionnent plus.</p>
            <SecondaryButton onClick={fermer}>Fermer</SecondaryButton>
          </div>
        ) : (
          <>
            <div className="flex flex-col items-center gap-2">
              <QrCode texte={partage.lien} label="QR code du lien de partage" className="w-[min(72vw,18rem)]" />
              <p role="status" className="text-center font-medium">
                Valable jusqu'à {hhmm(partage.expire_le)}
                <span className="block text-sm font-normal text-muted-foreground">encore {reste} min</span>
              </p>
            </div>
            <div className="flex flex-col gap-2">
              <FormField label="Envoyer par e-mail">
                {(p) => (
                  <input
                    {...p}
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    placeholder="adresse@exemple.fr"
                    className={nativeControlClass}
                    value={dest}
                    onChange={(e) => setDest(e.target.value)}
                  />
                )}
              </FormField>
              <SecondaryButton leadingIcon={Mail} loading={busy} disabled={!dest.trim()} className="self-start" onClick={() => void envoyer()}>
                Envoyer par e-mail
              </SecondaryButton>
            </div>
            <div className="flex flex-wrap gap-2">
              <SecondaryButton leadingIcon={Copy} onClick={() => void copier()}>Copier le lien</SecondaryButton>
              {peutPartager && (
                <SecondaryButton leadingIcon={Send} onClick={() => void navigator.share({ title: "Documents KERLAM", url: partage.lien }).catch(() => undefined)}>
                  Envoyer le lien
                </SecondaryButton>
              )}
            </div>
            <TextAction tone="danger"  icon={StopCircle} className="self-start" onClick={() => void arreter()}>
              Arrêter le partage
            </TextAction>
          </>
        )}
      </div>
    </Sheet>
  );
}
