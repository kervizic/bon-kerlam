import { SecondaryButton } from "@/components/app/secondary-button";
/**
 * Offre Face ID UNE fois après une connexion par code (app.js
 * maybePromptPasskeyEnroll) : seulement si l'appareil gère les clés d'accès,
 * si l'offre n'est pas reportée (7 jours) et si aucune clé n'existe déjà.
 */
import { KeyRound } from "lucide-react";
import { useEffect, useState } from "react";
import { BrandButton } from "@/components/app/brand-button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { notifySuccess } from "@/lib/notify";
import { useSession } from "@/app/session";
import { passkeySnoozed, snoozePasskeyOffer } from "./auth-logic";

export function PasskeyEnrollOffer() {
  const { offerPasskey, consumePasskeyOffer, api } = useSession();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!offerPasskey) return;
    consumePasskeyOffer();
    let alive = true;
    void (async () => {
      const a = await api();
      if (!a.webauthnSupported() || passkeySnoozed()) return;
      try {
        const list = await a.listPasskeys();
        if (list.length > 0) return;
      } catch {
        return; // en cas d'échec, on ne force rien
      }
      if (alive) setOpen(true);
    })();
    return () => {
      alive = false;
    };
  }, [offerPasskey, consumePasskeyOffer, api]);

  const later = () => {
    snoozePasskeyOffer();
    setOpen(false);
  };

  const activate = async () => {
    setBusy(true);
    try {
      await (await api()).registerPasskey();
      notifySuccess("Face ID activé.");
    } catch {
      snoozePasskeyOffer(); // annulation ou échec : on n'insiste pas
    } finally {
      setBusy(false);
      setOpen(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => (o ? setOpen(true) : later())}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>Activer Face ID ?</DialogTitle>
          <DialogDescription>
            La prochaine fois, connectez-vous d'un regard ou avec votre empreinte, sans attendre de code par mail.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <SecondaryButton onClick={later}>
            Plus tard
          </SecondaryButton>
          <BrandButton leadingIcon={KeyRound} loading={busy} onClick={() => void activate()}>
            Activer Face ID
          </BrandButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
