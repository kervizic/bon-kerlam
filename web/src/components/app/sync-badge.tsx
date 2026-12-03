/**
 * Indicateur de synchro (décision Manu : Badge @fluid) : Enregistré / Envoi… /
 * Hors ligne. Annoncé poliment aux lecteurs d'écran quand il change.
 */
import { useEffect } from "react";
import { Badge } from "@/components/ui/badge";
import { listenNetworkStatus, useSyncSnapshot, deriveSyncState, type SyncState } from "@/lib/sync-status";

export const SYNC_LABELS: Record<SyncState, string> = {
  saved: "Enregistré",
  sending: "Envoi…",
  offline: "Hors ligne",
};

const SYNC_COLORS = { saved: "green", sending: "amber", offline: "red" } as const;

export function SyncBadge({ className }: { className?: string }) {
  useEffect(() => listenNetworkStatus(), []);
  const snap = useSyncSnapshot();
  const state = deriveSyncState(snap);
  const title =
    state === "offline" && snap.queueLength > 0
      ? `${snap.queueLength} modification${snap.queueLength > 1 ? "s" : ""} en attente du réseau`
      : undefined;
  return (
    <span role="status" aria-live="polite" className={className} title={title}>
      <Badge variant="dot" color={SYNC_COLORS[state]} data-sync-state={state}>
        {SYNC_LABELS[state]}
      </Badge>
    </span>
  );
}
