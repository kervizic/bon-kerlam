/**
 * Menu « Plus » (mobile, décision Manu : Drawer shadcn) : sélecteur de vue,
 * toutes les sections du mode avec UNE seule entrée active (corrige M4),
 * déconnexion confirmée. Remplace le tiroir latéral du menu @fluid.
 */
import { LogOut } from "lucide-react";
import { NavLink, useLocation } from "react-router";
import { confirm } from "@/components/app/confirm";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { cn } from "@/lib/utils";
import { routesForMode } from "../routes";
import { useSession } from "../session";
import { useViewMode } from "../view-mode";
import { ModeSwitch } from "./mode-switch";

export function MoreDrawer({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { mode } = useViewMode();
  const { logout } = useSession();
  const { pathname } = useLocation();
  const current = pathname.replace(/^\//, "");
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent>
        <DrawerHeader className="text-left">
          <DrawerTitle>Menu</DrawerTitle>
          <DrawerDescription className="sr-only">Toutes les sections</DrawerDescription>
        </DrawerHeader>
        <div className="flex flex-col gap-3 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <ModeSwitch onSwitched={() => onOpenChange(false)} />
          <nav aria-label="Toutes les sections">
            <ul className="scroll-fade flex max-h-[58dvh] flex-col gap-0.5 overflow-y-auto">
              {routesForMode(mode).map((r) => {
                const active = current === r.id;
                const Icon = r.icon;
                return (
                  <li key={r.id}>
                    <NavLink
                      to={`/${r.id}`}
                      onClick={() => onOpenChange(false)}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex items-center gap-3 rounded-lg px-3 py-2 outline-none hover:bg-hover focus-visible:ring-1 focus-visible:ring-[color:var(--focus-ring)]",
                        active ? "bg-selected font-semibold" : "text-muted-foreground",
                      )}
                    >
                      <Icon className="size-5 shrink-0" aria-hidden="true" />
                      {r.label}
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </nav>
          <Button
            variant="destructive"
            className="text-destructive"
            leadingIcon={LogOut}
            onClick={async () => {
              onOpenChange(false);
              const ok = await confirm({
                title: "Se déconnecter ?",
                description: "Vous devrez vous reconnecter (Face ID conservé). Une signature en cours sera fermée.",
                confirmLabel: "Se déconnecter",
                destructive: true,
              });
              if (ok) await logout();
            }}
          >
            Se déconnecter
          </Button>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
