import { cn } from "@/lib/utils";
import { TYPO } from "@/lib/typo";
/**
 * Feuille (décision Manu) : Drawer shadcn (vaul) sur mobile, Dialog @fluid sur
 * ordinateur, même contenu. Remplace les `.sheet-overlay` de front/.
 */
import { IconAction } from "@/components/app/icon-action";
import { X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useReducedMotion } from "motion/react";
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
  /** Plein écran d'emblée, contenu défilant normalement (ex. « Signature du client »). */
  plein?: boolean;
}

/**
 * Bouton « Fermer » visible (48 × 48) : le tiroir mobile n'en avait pas, et
 * celui du Dialog @fluid est en anglais (« Close ») et plus petit. Placé en tête
 * du contenu : c'est lui qui reçoit le focus à l'ouverture, ce qui évite
 * d'ouvrir le clavier iOS d'office (le titre reste visible).
 */
function CloseButton({ onClose }: { onClose: () => void }) {
  return (
    // Croix agrandie (Manu 09/12/2026) : cible 48 px, icône 24 px, décollée du bord.
    <IconAction icon={X} label="Fermer" className="-my-2 shrink-0" onClick={onClose} />
  );
}

export function Sheet({ open, onOpenChange, title, description, children, footer, size = "sm", fill = false, plein: pleinEcran = false }: SheetProps) {
  const desktop = useMediaQuery(DESKTOP_QUERY);
  const area = useVisibleArea(open && !desktop);
  if (desktop) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent size={size} showCloseButton={false} className="flex max-h-[calc(100dvh-4rem)] flex-col">
          <DialogHeader>
            <div className="flex items-start justify-between gap-2">
              {/* Titre de panneau = titre de section (18 px), même dans la fenêtre d'ordinateur dont le registre réduit l'échelle. */}
              <DialogTitle className={cn(TYPO.titreSection, "!text-[18px] !leading-6")}>{title}</DialogTitle>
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
    <MobileSheet {...{ open, onOpenChange, title, description, children, footer, fill, area, pleinEcran }} />
  );
}

/**
 * Hauteur de la barre de menu du bas quand elle est affichée, 0 sinon (Manu 09/12/2026 :
 * « passe au-dessus du menu pour ne pas choquer », « pour tout c'est bien »). Mesurée sur la
 * barre elle-même (encoche comprise) : absente (connexion, partage, ordinateur) ou masquée
 * (clavier ouvert) = 0, le panneau garde alors sa place d'avant.
 */
function useBarreBas(actif: boolean): number {
  const [h, setH] = useState(0);
  useEffect(() => {
    if (!actif) return;
    const nav = document.querySelector<HTMLElement>('nav[aria-label="Navigation rapide"]');
    const lire = () => setH(nav && nav.getClientRects().length ? Math.round(nav.getBoundingClientRect().height) : 0);
    lire();
    if (!nav) return;
    const ro = new ResizeObserver(lire);
    ro.observe(nav);
    return () => ro.disconnect();
  }, [actif]);
  return actif ? h : 0;
}

/**
 * Panneau du bas (mobile). Retouches Manu 09/12/2026 :
 * - le panneau prend la hauteur de son contenu ; s'il dépasse la zone visible, c'est
 *   TOUT le panneau qui défile (titre compris) : rien ne glisse sous le titre ;
 * - poignée fonctionnelle, zone de prise de 48 px sur toute la largeur : tirer vers le
 *   BAS = fermer (comme la croix, jamais l'action) ; tirer vers le HAUT = agrandir
 *   jusque sous l'en-tête si le contenu dépasse, sinon léger rebond (avis du skill
 *   impeccable : attente native d'une feuille sans cran supérieur) ; mouvement réduit
 *   respecté (ni suivi du doigt ni rebond).
 * vaul (registre) reste chargé du glisser sur le reste du panneau ; la poignée gère le sien.
 * Tous les panneaux se posent AU-DESSUS de la barre de menu du bas, qui reste visible ;
 * exceptions : plein écran (signature du client) et clavier ouvert (barre masquée).
 */
function MobileSheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  fill,
  area,
  pleinEcran,
}: Omit<SheetProps, "size" | "plein"> & { area: ReturnType<typeof useVisibleArea>; pleinEcran?: boolean }) {
  const [agrandi, setAgrandi] = useState(false);
  const panneau = useRef<HTMLDivElement>(null);
  // Zone qui défile : une enveloppe INTÉRIEURE (vaul pose sous le panneau un
  // pseudo-élément de 200 % de haut pour son rebond : le panneau lui-même ne doit pas défiler).
  const defile = useRef<HTMLDivElement>(null);
  const geste = useRef<{ y: number; id: number } | null>(null);
  const reduit = useReducedMotion();
  // Panneau refermé : il se rouvrira à sa hauteur naturelle (ajustement pendant le rendu).
  const [ouvertVu, setOuvertVu] = useState(open);
  if (ouvertVu !== open) {
    setOuvertVu(open);
    if (!open) setAgrandi(false);
  }

  const visible = area ? `${area.height}px` : "100dvh";
  const barreMesuree = useBarreBas(open && !pleinEcran);
  // Clavier ouvert (zone visible réduite par le bas, Manu 09/12/2026 : « une partie cachée
  // au-dessus du clavier ») : le panneau occupe TOUTE la zone visible (sous l'encoche) et
  // perd la marge de sécurité du bas, que le clavier couvre déjà (plus de bande morte).
  const clavier = !!area && area.bottomInset > 80;
  // Au-dessus de la barre de menu : la zone utile s'arrête à son bord haut ; la barre porte
  // déjà la marge de l'encoche du bas, le panneau ne la répète pas.
  const barre = clavier ? 0 : barreMesuree;
  const zone = barre ? `(${visible} - ${barre}px)` : visible;
  // Barre de menu NETTE et CLIQUABLE (Manu 09/12/2026 : « Le panneau masque le menu ? », puis
  // « Le menu doit rester cliquable ! ») : le voile (flou + assombrissement) s'arrête au bord haut
  // de la barre ; un toucher sur un onglet est un toucher hors du panneau (fermeture habituelle)
  // ET change d'onglet. Réglage gardé le temps de l'animation de fermeture (sinon le voile repasse
  // un instant sur la barre). La barre elle-même reste active : voir app/shell/bottom-bar.tsx.
  const [barreVoile, setBarreVoile] = useState(0);
  // Ajustement pendant le rendu (panneau ouvert : suit la barre ; clavier ouvert = 0).
  if ((open || barre) && barreVoile !== barre) setBarreVoile(barre);
  useEffect(() => {
    if (open || !barreVoile) return;
    const t = setTimeout(() => setBarreVoile(0), 600);
    return () => clearTimeout(t);
  }, [open, barreVoile]);
  // Hauteur normale : au plus 80 % de la zone visible ; agrandi : jusque sous l'en-tête.
  // Clavier ouvert : la zone visible est petite, tout panneau peut la prendre entière.
  const max = clavier ? `calc(${visible} - env(safe-area-inset-top))` : `calc(${zone} * 0.8)`;
  // Agrandi : jusque sous l'en-tête de l'appli (3,5 rem + encoche).
  const plein = clavier ? `calc(${visible} - env(safe-area-inset-top))` : `calc(${zone} - 3.5rem - env(safe-area-inset-top))`;
  // Plein écran (signature du client, Manu 10/12/2026 : « il ne va pas jusqu'en haut ») : TOUT
  // l'écran, zones sûres comprises ; le contenu se décale sous l'encoche (padding), la marge de
  // sécurité du bas reste portée par le pied (« Valider »). Avant : hauteur « agrandi », arrêtée
  // sous l'en-tête de l'appli (3,5 rem + encoche). Clavier ouvert : inchangé.
  const toutEcran = clavier ? plein : visible;
  const hauteur = pleinEcran ? toutEcran : fill || agrandi ? plein : undefined;

  const deplacer = (dy: number) => {
    const el = panneau.current;
    if (!el || reduit) return;
    // Vers le bas : suit le doigt ; vers le haut : résistance (au plus 24 px).
    el.style.transition = "none";
    el.style.translate = `0 ${dy > 0 ? dy : Math.max(dy / 4, -24)}px`;
  };
  const relacher = (dy: number) => {
    const el = panneau.current;
    if (el) {
      el.style.transition = reduit ? "" : "translate 220ms cubic-bezier(0.32, 0.72, 0, 1)";
      el.style.translate = "";
    }
    if (dy > 40) return onOpenChange(false);
    if (dy < -24) {
      // Vers le haut : agrandit TOUJOURS (Manu 09/12/2026 : panneau resté à mi-hauteur).
      if (!agrandi) setAgrandi(true);
      else if (el && !reduit)
        el.animate([{ translate: "0 0" }, { translate: "0 -12px" }, { translate: "0 0" }], { duration: 320, easing: "cubic-bezier(0.32, 0.72, 0, 1)" });
    }
  };

  return (
    <Drawer open={open} onOpenChange={onOpenChange} repositionInputs={false}>
      {barreVoile > 0 && createPortal(<style>{`[data-vaul-overlay]{bottom:${barreVoile}px}`}</style>, document.body)}
      <DrawerContent
        ref={panneau}
        // La poignée du registre (simple trait décoratif) est remplacée par la nôtre.
        // Posé sur la barre de menu : sans le prolongement de vaul sous le panneau (pseudo-élément
        // de 200 % pour son rebond), qui recouvrait la barre.
        className={cn("[&>div:first-child]:!hidden", barre ? "after:hidden" : "", pleinEcran && !clavier ? "mt-0 rounded-none border-t-0" : "")}
        style={{
          ...(area || barre ? { bottom: (area?.bottomInset ?? 0) + barre } : {}),
          maxHeight: hauteur ?? max,
          ...(hauteur ? { height: hauteur } : {}),
          ...(pleinEcran && !clavier ? { paddingTop: "env(safe-area-inset-top)" } : {}),
        }}
      >
        {/* data-vaul-no-drag : le contenu DÉFILE toujours au doigt (iOS : le tiroir captait le geste
            et le panneau restait bloqué) ; fermer = poignée ou croix. Un champ qui prend le focus
            est ramené dans la zone visible une fois le clavier ouvert. */}
        <div
          ref={defile}
          data-vaul-no-drag=""
          className="flex min-h-0 flex-1 touch-pan-y flex-col overflow-y-auto overscroll-contain"
          onFocus={(e) => {
            const cible = e.target as HTMLElement;
            if (!cible.matches("input, textarea, select")) return;
            setTimeout(() => cible.scrollIntoView({ block: "nearest" }), 350);
          }}
        >
        <div
          data-poignee=""
          aria-hidden="true"
          className="sticky top-0 z-10 flex h-12 w-full shrink-0 cursor-grab touch-none items-center justify-center bg-popover"
          onPointerDown={(e) => {
            e.stopPropagation();
            geste.current = { y: e.clientY, id: e.pointerId };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (geste.current?.id === e.pointerId) deplacer(e.clientY - geste.current.y);
          }}
          onPointerUp={(e) => {
            if (geste.current?.id !== e.pointerId) return;
            const dy = e.clientY - geste.current.y;
            geste.current = null;
            relacher(dy);
          }}
          onPointerCancel={() => {
            geste.current = null;
            relacher(0);
          }}
        >
          <span className="h-1 w-[100px] rounded-full bg-muted" />
        </div>
        <DrawerHeader className="pt-0 text-left">
          <div className="flex items-start justify-between gap-2">
            <DrawerTitle className={cn(TYPO.titreSection, "text-left")}>{title}</DrawerTitle>
            <CloseButton onClose={() => onOpenChange(false)} />
          </div>
          <DrawerDescription className={description ? "text-left" : "sr-only"}>{description ?? title}</DrawerDescription>
        </DrawerHeader>
        {children && (
          <div data-panneau-corps="" className={`flex flex-col gap-4 px-4 ${fill ? `min-h-0 flex-1 overflow-hidden ${clavier || barre ? "" : "pb-[env(safe-area-inset-bottom)]"}` : `shrink-0 ${clavier || barre ? "pb-2" : "pb-[max(0.5rem,env(safe-area-inset-bottom))]"}`}`}>
            {children}
          </div>
        )}
        </div>
        {/* Pied HORS de la zone qui défile : boutons toujours entiers et visibles (safe-area). */}
        {footer && <DrawerFooter className={cn("shrink-0 border-t", barre ? "pb-4" : "pb-[max(1rem,env(safe-area-inset-bottom))]")}>{footer}</DrawerFooter>}
      </DrawerContent>
    </Drawer>
  );
}
