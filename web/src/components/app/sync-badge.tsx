/**
 * Indicateur de synchro (décision Manu : Badge @fluid) : Enregistré / Envoi… /
 * Hors ligne. Annoncé poliment aux lecteurs d'écran quand il change.
 */
import { useEffect } from "react";
import { Etiquette } from "@/components/app/etiquette";
import { listenNetworkStatus, useSyncSnapshot, deriveSyncState, type SyncState } from "@/lib/sync-status";

export const SYNC_LABELS: Record<SyncState, string> = {
  saved: "Enregistré",
  sending: "Envoi…",
  offline: "Hors ligne",
};

const SYNC_TONS = { saved: "ok", sending: "attention", offline: "alerte" } as const;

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
      <span data-sync-state={state}>
        <Etiquette ton={SYNC_TONS[state]}>{SYNC_LABELS[state]}</Etiquette>
      </span>
    </span>
  );
}
