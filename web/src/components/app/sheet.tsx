/**
 * Feuille (décision Manu) : Drawer shadcn (vaul) sur mobile, Dialog @fluid sur
 * ordinateur, même contenu. Remplace les `.sheet-overlay` de front/.
 */
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Drawer, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { DESKTOP_QUERY, useMediaQuery } from "@/lib/use-media-query";
import { useVisibleArea } from "@/lib/use-visual-viewport";

export interface SheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "lg";
  /** Mobile : la feuille occupe toute la zone visible (liste qui défile dans le contenu). */
  fill?: boolean;
}

/**
 * Bouton « Fermer » visible (48 × 48) : le tiroir mobile n'en avait pas, et
 * celui du Dialog @fluid est en anglais (« Close ») et plus petit. Placé en tête
 * du contenu : c'est lui qui reçoit le focus à l'ouverture, ce qui évite
 * d'ouvrir le clavier iOS d'office (le titre reste visible).
 */
function CloseButton({ onClose }: { onClose: () => void }) {
  return (
    <Button variant="ghost" size="icon" aria-label="Fermer" title="Fermer" className="-my-2 -mr-2 shrink-0" onClick={onClose}>
      <X />
    </Button>
  );
}

export function Sheet({ open, onOpenChange, title, description, children, footer, size = "sm", fill = false }: SheetProps) {
  const desktop = useMediaQuery(DESKTOP_QUERY);
  const area = useVisibleArea(open && !desktop);
  if (desktop) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent size={size} showCloseButton={false} className="flex max-h-[calc(100dvh-4rem)] flex-col">
          <DialogHeader>
            <div className="flex items-start justify-between gap-2">
              <DialogTitle>{title}</DialogTitle>
              <CloseButton onClose={() => onOpenChange(false)} />
            </div>
            <DialogDescription className={description ? undefined : "sr-only"}>{description ?? title}</DialogDescription>
          </DialogHeader>
          {children && <div className="-mx-6 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-6 py-0.5">{children}</div>}
          {footer && <DialogFooter>{footer}</DialogFooter>}
        </DialogContent>
      </Dialog>
    );
  }
  return (
    // repositionInputs={false} : vaul ne remonte plus la feuille de la hauteur du
    // clavier (elle passait sous la barre d'état, titre et « Fermer » coupés). On
    // la cale nous-mêmes sur la zone visible : posée sur le clavier, haute au plus
    // de la zone visible moins l'encoche et une marge de 8 px.
    <Drawer open={open} onOpenChange={onOpenChange} repositionInputs={false}>
      <DrawerContent
        style={
          area
            ? {
                bottom: area.bottomInset,
                maxHeight: `calc(${area.height}px - env(safe-area-inset-top) - 8px)`,
                ...(fill ? { height: `calc(${area.height}px - env(safe-area-inset-top) - 8px)` } : {}),
              }
            : fill
              ? { height: "calc(100dvh - env(safe-area-inset-top) - 8px)", maxHeight: "calc(100dvh - env(safe-area-inset-top) - 8px)" }
              : undefined
        }
      >
        <DrawerHeader className="text-left">
          <div className="flex items-start justify-between gap-2">
            <DrawerTitle>{title}</DrawerTitle>
            <CloseButton onClose={() => onOpenChange(false)} />
          </div>
          <DrawerDescription className={description ? "text-left" : "sr-only"}>{description ?? title}</DrawerDescription>
        </DrawerHeader>
        {children && <div className={`flex min-h-0 flex-1 flex-col gap-4 px-4 ${fill ? "overflow-hidden pb-[env(safe-area-inset-bottom)]" : "overflow-y-auto"}`}>{children}</div>}
        {footer && <DrawerFooter className="pb-[max(1rem,env(safe-area-inset-bottom))]">{footer}</DrawerFooter>}
      </DrawerContent>
    </Drawer>
  );
}
