import { vi } from "vitest";

/** Simule window.matchMedia (absent de jsdom) avec des requêtes qui « matchent ». */
export function mockMatchMedia(matching: (query: string) => boolean) {
  const listeners = new Set<(e: MediaQueryListEvent) => void>();
  const impl = vi.fn((query: string) => ({
    matches: matching(query),
    media: query,
    onchange: null,
    addEventListener: (_: string, l: (e: MediaQueryListEvent) => void) => listeners.add(l),
    removeEventListener: (_: string, l: (e: MediaQueryListEvent) => void) => listeners.delete(l),
    addListener: (l: (e: MediaQueryListEvent) => void) => listeners.add(l),
    removeListener: (l: (e: MediaQueryListEvent) => void) => listeners.delete(l),
    dispatchEvent: () => true,
  }));
  Object.defineProperty(window, "matchMedia", { configurable: true, writable: true, value: impl });
  return {
    /** Notifie un changement (ex. le système passe en sombre). */
    emit(query: string, matches: boolean) {
      for (const l of listeners) l({ matches, media: query } as MediaQueryListEvent);
    },
  };
}
