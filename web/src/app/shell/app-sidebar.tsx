import { NavLink, useLocation } from "react-router";
import { Logo } from "@/components/app/logo";
import { Badge } from "@/components/ui/badge";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { isDemoMode } from "@/lib/demo";
import { routesForMode } from "../routes";
import { useProfile } from "../session";
import { useViewMode } from "../view-mode";
import { ModeSwitch } from "./mode-switch";
import { ThemeMenu } from "./theme-menu";

/**
 * Menu latéral (ordinateur) ; sous 768 px, le même contenu s'ouvre en tiroir
 * depuis l'onglet « Plus » de la barre du bas. Une seule entrée active : la
 * route affichée (corrige le double actif du menu « Plus », point M4 de l'audit).
 */
export function AppSidebar() {
  const { mode } = useViewMode();
  const profile = useProfile();
  const { pathname } = useLocation();
  const { isMobile, setOpenMobile } = useSidebar();
  const current = pathname.replace(/^\//, "");

  return (
    <Sidebar aria-label="Navigation principale">
      <SidebarHeader className="gap-3 px-3 pt-4">
        <div className="flex items-center justify-between gap-2 px-1">
          <Logo className="text-2xl" />
          {isDemoMode() && <Badge color="orange">Démo</Badge>}
        </div>
        <ModeSwitch />
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <nav aria-label={mode === "bureau" ? "Sections bureau" : "Sections chauffeur"}>
            <SidebarMenu>
              {routesForMode(mode).map((r) => (
                <SidebarMenuItem key={r.id}>
                  <SidebarMenuButton asChild isActive={current === r.id} icon={r.icon}>
                    <NavLink to={`/${r.id}`} onClick={() => isMobile && setOpenMobile(false)}>
                      {r.label}
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </nav>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="px-3 pb-4">
        {profile && (
          <p className="truncate px-1 text-xs text-muted-foreground" title={profile.email}>
            {profile.nom ?? profile.email}
          </p>
        )}
        <ThemeMenu />
      </SidebarFooter>
    </Sidebar>
  );
}
