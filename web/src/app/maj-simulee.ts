/**
 * Démo / tests seulement (`&maj=MS`) : source de mise à jour simulée. La mise à jour est
 * annoncée après MS ms ; chaque application est comptée dans window.__majAppliquee.
 */
import { useEffect, useState } from "react";
import type { AppUpdateSource } from "@/components/app/app-update-prompt";
import { demoMajParam } from "@/lib/demo";

export function useMajSimulee(): AppUpdateSource {
  const [needRefresh, setNeedRefresh] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setNeedRefresh(true), demoMajParam() ?? 0);
    return () => clearTimeout(t);
  }, []);
  return {
    needRefresh,
    applyUpdate: () => {
      const w = window as Window & { __majAppliquee?: number };
      w.__majAppliquee = (w.__majAppliquee ?? 0) + 1;
    },
  };
}
