/**
 * Un seul écran actif par téléphone (bon sur le téléphone, 13/12/2026) : deux onglets ou
 * fenêtres de l'appli sur le même navigateur saisiraient chacun de leur côté. Verrou du
 * navigateur (Web Locks) : le premier écran le tient ; un autre écran le voit pris, peut le
 * reprendre (« Utiliser ici »), et le reprend seul quand le premier se ferme.
 * Sans Web Locks (vieux navigateurs) : rien n'est bloqué. Hors démo seulement.
 * NB iPhone : l'appli installée et Safari ont des stockages séparés (deux journaux distincts).
 */
import { useEffect, useState } from "react";
import { isDemoMode } from "@/lib/demo";

const NOM = "bon-kerlam-ecran-actif";
export type EtatEcran = "actif" | "ailleurs";

type Verrous = { request(nom: string, o: { ifAvailable?: boolean; steal?: boolean }, f: (l: unknown) => Promise<unknown>): Promise<unknown> };
const verrous = (): Verrous | null =>
  typeof navigator !== "undefined" && "locks" in navigator ? (navigator as unknown as { locks: Verrous }).locks : null;

export function useEcranUnique(): { etat: EtatEcran; prendre(): void } {
  const [etat, setEtat] = useState<EtatEcran>("actif");
  const [essai, setEssai] = useState<{ voler: boolean; n: number }>({ voler: false, n: 0 });
  useEffect(() => {
    const l = verrous();
    if (!l || isDemoMode()) return;
    let vivant = true;
    let liberer: () => void = () => {};
    const tenir = () => {
      if (vivant) setEtat("actif");
      return new Promise<void>((r) => (liberer = r));
    };
    const attendre = () =>
      // Écran déjà ouvert ailleurs : on le reprend dès qu'il se ferme.
      l.request(NOM, {}, () => tenir()).catch(() => vivant && setEtat("ailleurs"));
    l.request(NOM, essai.voler ? { steal: true } : { ifAvailable: true }, (lock) => {
      if (lock) return tenir();
      if (vivant) setEtat("ailleurs");
      void attendre();
      return Promise.resolve();
    }).catch(() => {
      // Verrou repris par un autre écran (« Utiliser ici » là-bas).
      if (vivant) setEtat("ailleurs");
      void attendre();
    });
    return () => {
      vivant = false;
      liberer();
    };
  }, [essai]);
  return { etat, prendre: () => setEssai((e) => ({ voler: true, n: e.n + 1 })) };
}
