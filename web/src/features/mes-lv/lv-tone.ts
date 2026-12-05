/* Constantes légères partagées avec la liste (sans charger le tableau). */
import type { Tone } from "@/components/app/entity-list";
export type { Tone };
export const TABLE_QUERY = "(min-width: 900px)";
export const TONE_CLASS_LITE: Record<Tone, string> = {
  neutral: "bg-muted text-muted-foreground",
  ok: "bg-status-ok-bg text-status-ok",
  soon: "bg-status-soon-bg text-status-soon",
  expired: "bg-status-expired-bg text-status-expired",
  brand: "bg-brand/15 text-foreground",
};
