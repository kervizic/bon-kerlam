import { SecondaryButton } from "@/components/app/secondary-button";
/**
 * États standard d'une page : chargement, vide, erreur. Utilisés par toutes les
 * pages pour un rendu homogène (point M7 de l'audit).
 */
import type { LucideIcon } from "lucide-react";
import { CircleAlert, Inbox } from "lucide-react";
import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { TYPO } from "@/lib/typo";

export function LoadingState({ label = "Chargement…", rows = 4 }: { label?: string; rows?: number }) {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className="flex flex-col gap-3">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3 rounded-xl border bg-card p-4" aria-hidden="true">
          <Skeleton className="size-9 shrink-0 rounded-md" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-4 w-2/5" />
            <Skeleton className="h-3 w-3/5" />
          </div>
        </div>
      ))}
    </div>
  );
}

interface MessageStateProps {
  icon?: LucideIcon;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}

function MessageState({ icon: Icon = Inbox, title, description, action, className, tone }: MessageStateProps & { tone: "neutral" | "error" }) {
  return (
    <div
      className={cn(
        "flex flex-col items-center gap-3 rounded-xl border border-dashed bg-card px-6 py-12 text-center",
        className,
      )}
    >
      <span
        className={cn(
          "flex size-12 items-center justify-center rounded-full",
          tone === "error" ? "bg-status-expired-bg text-status-expired" : "bg-muted text-muted-foreground",
        )}
        aria-hidden="true"
      >
        <Icon className="size-6" strokeWidth={1.75} />
      </span>
      <h2 className={TYPO.titreSection}>{title}</h2>
      {description && <div className="max-w-md text-sm text-muted-foreground">{description}</div>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

/** État vide = simple texte (Manu 09/12/2026) : ni cadre, ni pictogramme, ni bouton. */
export function EmptyState({ title, description, className }: MessageStateProps) {
  return (
    <div className={cn("flex flex-col gap-1 py-6 text-center", className)}>
      <h2 className="text-[length:var(--fs-body)] font-medium text-muted-foreground">{title}</h2>
      {description && <div className="text-sm text-muted-foreground">{description}</div>}
    </div>
  );
}

export function ErrorState({
  title = "Impossible d'afficher cette page",
  description = "La connexion au serveur a échoué. Vérifiez le réseau puis réessayez.",
  onRetry,
}: {
  title?: string;
  description?: ReactNode;
  onRetry?: () => void;
}) {
  return (
    <div role="alert">
      <MessageState
        icon={CircleAlert}
        tone="error"
        title={title}
        description={description}
        action={
          onRetry && (
            <SecondaryButton onClick={onRetry}>
              Réessayer
            </SecondaryButton>
          )
        }
      />
    </div>
  );
}

export function PageHeader({
  title,
  titleId,
  description,
  actions,
  hideTitle = false,
}: {
  title: string;
  titleId?: string;
  description?: ReactNode;
  actions?: ReactNode;
  /** Titre masqué à l'œil (lecteurs d'écran seulement) : pages du chauffeur dont
   *  l'onglet actif de la barre du bas dit déjà le nom (Manu 08/12/2026). */
  hideTitle?: boolean;
}) {
  if (hideTitle)
    return (
      <>
        <h1 id={titleId} className="sr-only">
          {title}
        </h1>
        {actions && <div className="flex items-center gap-2 max-[899px]:[&:has(.btn-create)]:w-full">{actions}</div>}
      </>
    );
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 id={titleId} className={TYPO.titrePage}>
          {title}
        </h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {/* Bouton de création : pleine largeur du contenu sous 900 px. */}
      {actions && <div className="flex items-center gap-2 max-[899px]:[&:has(.btn-create)]:w-full">{actions}</div>}
    </div>
  );
}
