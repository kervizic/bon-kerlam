/**
 * Invite de mise à jour de l'application. Source injectable : en production,
 * `usePwaUpdateSource` (src/app/pwa-update.ts, useRegisterSW) ; en démo / dev /
 * tests, aucune source (pas de service worker) ou une source simulée.
 *
 * Comportement de front/assets/app-version.js : la nouvelle version s'installe
 * toute seule au moment calme (jamais pendant une saisie, une signature ou un
 * envoi) ; un toast persistant prévient et permet de l'installer tout de suite
 * quand rien n'est en cours d'envoi. Après rechargement : « Application mise à jour. »
 */
import { createContext, useContext, useEffect, useRef } from "react";
import { toast } from "sonner";
import { canAutoApplyUpdate, consumeJustUpdated, createUpdateScheduler, isCalmMoment, markJustUpdated, markUpdateAttempt, settleUpdateAttempt } from "@/lib/app-update";
import { notifySuccess } from "@/lib/notify";
import { getSyncSnapshot } from "@/lib/sync-status";

export interface AppUpdateSource {
  needRefresh: boolean;
  applyUpdate: () => void | Promise<void>;
}

export type UseAppUpdateSource = () => AppUpdateSource;

const NO_UPDATE: AppUpdateSource = { needRefresh: false, applyUpdate: () => {} };
const useNoUpdate: UseAppUpdateSource = () => NO_UPDATE;

export const AppUpdateSourceContext = createContext<UseAppUpdateSource>(useNoUpdate);

export const UPDATE_TOAST_ID = "app-update";
export const UPDATE_MESSAGE = "Nouvelle version disponible";
export const UPDATE_DESCRIPTION = "Elle s'installera dès que votre saisie en cours sera terminée.";

export function AppUpdatePrompt({ isCalm = isCalmMoment }: { isCalm?: () => boolean }) {
  const useSource = useContext(AppUpdateSourceContext);
  const { needRefresh, applyUpdate } = useSource();
  const applyRef = useRef(applyUpdate);

  useEffect(() => {
    applyRef.current = applyUpdate;
  }, [applyUpdate]);

  useEffect(() => {
    settleUpdateAttempt();
    if (consumeJustUpdated()) notifySuccess("Application mise à jour.");
  }, []);

  useEffect(() => {
    if (!needRefresh) return;
    const apply = () => {
      markUpdateAttempt();
      return applyRef.current();
    };
    const scheduler = createUpdateScheduler(apply, { isCalm });

    toast(UPDATE_MESSAGE, {
      id: UPDATE_TOAST_ID,
      description: UPDATE_DESCRIPTION,
      duration: Number.POSITIVE_INFINITY,
      action: {
        label: "Mettre à jour",
        onClick: () => {
          const s = getSyncSnapshot();
          // Le clic a pris le focus : seule une écriture en attente empêche
          // d'installer tout de suite (elle serait perdue au rechargement).
          if (s.queueLength === 0 && s.pendingSaves === 0) {
            scheduler.dispose();
            markJustUpdated();
            void apply();
          }
        },
      },
    });
    // Anti-boucle : déjà tenté de quitter ce build -> plus de rechargement automatique.
    if (canAutoApplyUpdate()) scheduler.request();
    return () => {
      scheduler.dispose();

      toast.dismiss(UPDATE_TOAST_ID);
    };
  }, [needRefresh, isCalm]);

  return null;
}
