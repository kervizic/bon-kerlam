/**
 * `confirm()` en promesse, à la place du `window.confirm()` de front/ (décision
 * Manu : AlertDialog). Construit sur la primitive Radix AlertDialog (paquet
 * `radix-ui`) + Button @fluid, sans modifier de fichier du registre : l'AlertDialog
 * shadcn attend les variantes du bouton shadcn, absentes du bouton @fluid. Une seule demande à la fois : une nouvelle demande
 * pendant qu'une autre est ouverte répond « non » à la précédente.
 *
 *   if (await confirm({ title: "Supprimer cette ligne ?", confirmLabel: "Supprimer", destructive: true })) …
 *
 * `<ConfirmHost />` est monté une fois dans les fournisseurs racine.
 */
import { useSyncExternalStore, type ReactNode } from "react";
import { AlertDialog as AD } from "radix-ui";
import { Button } from "@/components/ui/button";

export interface ConfirmOptions {
  title: string;
  description?: ReactNode;
  /** Libellé du bouton de confirmation (verbe d'action, défaut « Confirmer »). */
  confirmLabel?: string;
  cancelLabel?: string;
  /** Action irréversible ou destructrice : bouton rouge. */
  destructive?: boolean;
}

interface PendingConfirm extends ConfirmOptions {
  resolve: (ok: boolean) => void;
}

let current: PendingConfirm | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function settle(ok: boolean) {
  const pending = current;
  if (!pending) return;
  current = null;
  emit();
  pending.resolve(ok);
}

export function confirm(options: ConfirmOptions): Promise<boolean> {
  settle(false);
  return new Promise<boolean>((resolve) => {
    current = { ...options, resolve };
    emit();
  });
}

/** Ferme une demande ouverte sans confirmer (tests, changement d'écran). */
export function dismissConfirm(): void {
  settle(false);
}

export function ConfirmHost() {
  const pending = useSyncExternalStore(subscribe, () => current, () => null);
  return (
    <AD.Root open={pending !== null} onOpenChange={(open: boolean) => !open && settle(false)}>
      {pending && (
        <AD.Portal>
          <AD.Overlay className="fixed inset-0 z-[var(--z-overlay,40)] bg-black/40" />
          <AD.Content className="fixed top-1/2 left-1/2 z-[var(--z-modal,50)] flex w-[min(28rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 rounded-xl border bg-popover p-5 text-popover-foreground shadow-lg outline-none">
            <div className="flex flex-col gap-1.5">
              <AD.Title className="text-lg font-semibold">{pending.title}</AD.Title>
              <AD.Description className={pending.description ? "text-sm text-muted-foreground" : "sr-only"}>
                {pending.description ?? pending.title}
              </AD.Description>
            </div>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <AD.Cancel asChild>
                <Button variant="secondary" onClick={() => settle(false)}>
                  {pending.cancelLabel ?? "Annuler"}
                </Button>
              </AD.Cancel>
              <AD.Action asChild>
                <Button
                  variant={pending.destructive ? "destructive" : "primary"}
                  // Rouge du registre à 4,35:1 en sombre : texte au token de la charte (≥ 6,6:1).
                  className={pending.destructive ? "text-destructive" : undefined}
                  onClick={() => settle(true)}
                >
                  {pending.confirmLabel ?? "Confirmer"}
                </Button>
              </AD.Action>
            </div>
          </AD.Content>
        </AD.Portal>
      )}
    </AD.Root>
  );
}
