import { useSyncExternalStore } from "react";

/** Vrai si la requête média correspond (mise à jour en direct). */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (cb) => {
      if (typeof window.matchMedia !== "function") return () => {};
      const m = window.matchMedia(query);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => (typeof window.matchMedia === "function" ? window.matchMedia(query).matches : false),
    () => false,
  );
}

/** Ordinateur (≥ 768 px, même seuil que la barre latérale). */
export const DESKTOP_QUERY = "(min-width: 768px)";
/** Pointeur tactile principal (glisser les lignes). */
export const COARSE_QUERY = "(pointer: coarse)";
