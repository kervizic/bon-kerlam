/**
 * Ouverture des fiches rapides depuis n'importe quel champ :
 * `const id = await openQuickCreate({ entity: "client", text })` renvoie
 * l'identifiant créé (ou null). Un seul hôte, monté une fois dans le routeur.
 */
import { lazy, Suspense, useSyncExternalStore } from "react";
import type { QuickCreateRequest } from "./quick-create";

const QuickCreateSheet = lazy(async () => ({
  default: (await import("./quick-create")).QuickCreateSheet,
}));

let current:
  | (QuickCreateRequest & { resolve: (id: string | number | null) => void })
  | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function openQuickCreate(
  req: QuickCreateRequest,
): Promise<string | number | null> {
  current?.resolve(null);
  return new Promise((resolve) => {
    current = { ...req, resolve };
    emit();
  });
}

export function QuickCreateHost() {
  const req = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
    () => null,
  );
  if (!req) return null;
  return (
    <Suspense fallback={null}>
      <QuickCreateSheet
        key={`${req.entity}-${req.edit?.id ?? "new"}`}
        request={req}
        onClose={(id) => {
          const r = current;
          current = null;
          emit();
          r?.resolve(id);
        }}
      />
    </Suspense>
  );
}
