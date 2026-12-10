/**
 * PAGES À SECTIONS du bureau (Manu 09/12/2026 : menus Lettres · Clients · Entreprise · Réglages ;
 * 10/12/2026, proposition « A »).
 * - `SectionsPage` : page centrée (1 100 px au plus), titre réservé aux lecteurs d'écran (« c'est
 *   inutile le menu est deja affiché ») ; plus de sommaire de gauche (« inutile ») ; l'adresse porte
 *   la section (#/clients/articles) : lien direct et retour arrière ouvrent la bonne section.
 * - `PageSection` dans une `SectionsPage` = CARTE bordée (« Il faut mieux delimiter chaque
 *   section ») : tout l'en-tête replie / déplie (chevron, titre, nombre en pastille), bouton
 *   d'ajout dans l'en-tête (à droite sur ordinateur, dessous sur téléphone, visible même replié),
 *   recherche en première ligne de la carte. Repli mémorisé sur l'appareil.
 * - `SousSection` : niveau 2 dans une carte (chevron gris, nombre, éléments en retrait).
 * - Hors `SectionsPage` (section Partages du chauffeur) : en-tête Replier / Déplier inchangé.
 */
import { ChevronDown, ChevronRight, ChevronUp } from "lucide-react";
import { createContext, useContext, useEffect, useId, useState, type ReactNode } from "react";
import { useParams } from "react-router";
import { ListSearch, ListToolbar } from "@/components/app/list-toolbar";
import { SectionHeader } from "@/components/app/section-header";
import { TextAction } from "@/components/app/text-action";
import { readStorage, writeStorage } from "@/lib/safe-storage";
import { STORAGE } from "@/lib/storage-keys";
import { TYPO } from "@/lib/typo";
import { cn } from "@/lib/utils";

/** Section demandée par l'adresse : gardée en place pendant le chargement des listes au-dessus. */
let choisieJusqua = 0;
/** Dans une page à sections du bureau : les sections sont des cartes. */
const CartesCtx = createContext(false);
/** Emplacement du bouton d'ajout dans l'en-tête de la carte (pour une liste intégrée dont le
 *  bouton vit dans son propre composant, ex. Sites dans « Sites et chantiers »). */
const EmplacementActionCtx = createContext<HTMLElement | null>(null);
export const useEmplacementAction = () => useContext(EmplacementActionCtx);

/* ----------------------------------------------------- repli mémorisé ------ */

function lireReplies(): string[] {
  try {
    const v = JSON.parse(readStorage(STORAGE.local.sectionsRepliees) ?? "[]") as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/** Section repliée ou non, mémorisé sur l'appareil (clé = page/section). Section repliée par
 *  défaut : on mémorise au contraire qu'elle a été dépliée (« <clé>:depliee »). */
export function useRepli(cle: string, replieeParDefaut = false): [boolean, (r: boolean) => void] {
  const marque = replieeParDefaut ? `${cle}:depliee` : cle;
  const [replie, setReplie] = useState(() => lireReplies().includes(marque) !== replieeParDefaut);
  const changer = (r: boolean) => {
    setReplie(r);
    const autres = lireReplies().filter((k) => k !== marque);
    writeStorage(STORAGE.local.sectionsRepliees, JSON.stringify(r !== replieeParDefaut ? [...autres, marque] : autres));
  };
  return [replie, changer];
}

/* -------------------------------------------------------------- composants -- */

export function PageSection({
  page,
  id,
  titre,
  nombre,
  recherche,
  action,
  replieeParDefaut = false,
  ouvrirSur,
  children,
}: {
  /** Élément ouvert dans la section (ex. fiche créée par « Ajouter … ») : la section se déplie. */
  ouvrirSur?: unknown;
  /** Page (route) : clé de mémoire du repli. */
  page: string;
  id: string;
  titre: string;
  /** Nombre d'éléments (pastille de l'en-tête d'une carte ; affiché une fois repliée sinon). */
  nombre?: number | null;
  /** Recherche de la section ; absente = pas de champ. */
  recherche?: { valeur: string; onChange: (v: string) => void; placeholder?: string };
  /** Bouton d'ajout (carte : dans l'en-tête, visible même repliée). */
  action?: ReactNode;
  /** Repliée tant que l'utilisateur ne l'a pas dépliée sur cet appareil. */
  replieeParDefaut?: boolean;
  children: ReactNode;
}) {
  const [replie, setReplie] = useRepli(`${page}/${id}`, replieeParDefaut);
  const corps = useId();
  const carte = useContext(CartesCtx);
  const [emplacement, setEmplacement] = useState<HTMLDivElement | null>(null);
  // Après un ajout, la section s'ouvre sur le nouvel élément (Manu 10/12/2026).
  const [dernierOuvert, setDernierOuvert] = useState<unknown>(ouvrirSur);
  if (ouvrirSur !== dernierOuvert) {
    setDernierOuvert(ouvrirSur);
    if (ouvrirSur != null && replie) setReplie(false);
  }
  const champ = recherche && (
    <ListToolbar
      label={`Outils : ${titre}`}
      search={<ListSearch value={recherche.valeur} onChange={recherche.onChange} label={`Rechercher : ${titre}`} placeholder={recherche.placeholder} name={`section_${id.replace(/-/g, "_")}`} />}
    />
  );
  if (carte) {
    const Chevron = replie ? ChevronRight : ChevronDown;
    return (
      <section id={`section-${id}`} data-section={id} aria-labelledby={`${corps}-t`} className="scroll-mt-20 rounded-xl border bg-card">
        <div className={cn("flex flex-col gap-2 p-2 sm:flex-row sm:items-center sm:gap-4", !replie && "border-b")}>
          <h2 id={`${corps}-t`} className="min-w-0 flex-1">
            <button
              type="button"
              aria-expanded={!replie}
              aria-controls={corps}
              onClick={() => setReplie(!replie)}
              className="flex min-h-12 w-full items-center gap-3 rounded-lg px-2 text-left outline-none hover:bg-hover focus-visible:ring-1 focus-visible:ring-[color:var(--focus-ring)]"
            >
              <Chevron className="size-5 shrink-0 text-[color:var(--brand-outline)]" aria-hidden="true" />
              <span className={TYPO.titreSection}>{titre}</span>
              {nombre != null && <Pastille>{nombre}</Pastille>}
            </button>
          </h2>
          <div ref={setEmplacement} className="flex flex-col px-2 pb-2 empty:hidden sm:p-0 sm:pr-1">
            {action}
          </div>
        </div>
        <div id={corps} hidden={replie} className="flex flex-col gap-4 p-4">
          {champ}
          <EmplacementActionCtx.Provider value={emplacement}>{children}</EmplacementActionCtx.Provider>
        </div>
      </section>
    );
  }
  return (
    <section id={`section-${id}`} data-section={id} aria-labelledby={`${corps}-t`} className="flex scroll-mt-20 flex-col gap-3">
      <SectionHeader
        id={`${corps}-t`}
        title={
          <>
            {titre}
            {replie && nombre != null && <span className="text-[length:var(--fs-body)] font-normal text-muted-foreground">({nombre})</span>}
          </>
        }
        action={
          <TextAction icon={replie ? ChevronDown : ChevronUp} className="-mr-3" aria-expanded={!replie} aria-controls={corps} aria-label={`${replie ? "Déplier" : "Replier"} : ${titre}`} onClick={() => setReplie(!replie)}>
            {replie ? "Déplier" : "Replier"}
          </TextAction>
        }
      />
      {!replie && champ}
      <div id={corps} hidden={replie} className="flex flex-col gap-4">
        {children}
      </div>
    </section>
  );
}

/** Nombre d'éléments en pastille (en-têtes de carte et de sous-section). */
function Pastille({ children }: { children: ReactNode }) {
  return <span className="rounded-full bg-muted px-2 py-0.5 text-[length:var(--fs-micro,12px)] font-semibold text-muted-foreground tabular-nums">{children}</span>;
}

/**
 * SOUS-SECTION d'une carte (Documents : Entreprise, un dossier par client ; Sites et chantiers :
 * Projets) : ligne plus petite, chevron gris, nombre, éléments en retrait ; repli mémorisé.
 */
export function SousSection({
  cle, titre, nombre, action, replieeParDefaut = false, niveau = "h3", children,
}: {
  /** Clé de mémoire du repli (page/section/sous-section). */
  cle: string;
  titre: string;
  nombre?: number | null;
  action?: ReactNode;
  replieeParDefaut?: boolean;
  niveau?: "h3" | "h4";
  children: ReactNode;
}) {
  const [replie, setReplie] = useRepli(cle, replieeParDefaut);
  const corps = useId();
  const Titre = niveau;
  const Chevron = replie ? ChevronRight : ChevronDown;
  return (
    <section aria-labelledby={`${corps}-t`} className="flex flex-col border-t first:border-t-0">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
        <Titre id={`${corps}-t`} className="min-w-0 flex-1">
          <button
            type="button"
            aria-expanded={!replie}
            aria-controls={corps}
            onClick={() => setReplie(!replie)}
            className="flex min-h-12 w-full items-center gap-2 rounded-lg px-1 text-left outline-none hover:bg-hover focus-visible:ring-1 focus-visible:ring-[color:var(--focus-ring)]"
          >
            <Chevron className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className={TYPO.titreCarte}>{titre}</span>
            {nombre != null && <Pastille>{nombre}</Pastille>}
          </button>
        </Titre>
        {action && <div className="flex flex-col pb-2 sm:pb-0">{action}</div>}
      </div>
      <div id={corps} hidden={replie} className="flex flex-col gap-3 pb-3 pl-6">
        {children}
      </div>
    </section>
  );
}

export interface SectionDePage {
  id: string;
  titre: string;
  rendu: ReactNode;
}

/**
 * Page à sections : défile jusqu'à la section de l'adresse (#/clients/articles) à l'arrivée et à
 * chaque retour arrière, en la dépliant si besoin.
 */
export function SectionsPage({ titre, sections }: { route: string; titre: string; sections: SectionDePage[] }) {
  const { section } = useParams();

  useEffect(() => {
    if (!section) return;
    const el = document.getElementById(`section-${section}`);
    choisieJusqua = Date.now() + 2000;
    // Section repliée : on la déplie (sans changer le choix mémorisé si l'utilisateur la replie).
    const bouton = el?.querySelector<HTMLButtonElement>(":scope > div > h2 > button[aria-expanded=false]");
    bouton?.click();
    if (el) el.scrollIntoView({ block: "start", behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    // Lien direct : les listes au-dessus se chargent après coup et poussent la section ; on la
    // recale tant que la page grandit (2 s au plus).
    if (!el || typeof ResizeObserver === "undefined") return;
    let derniere = document.documentElement.scrollHeight;
    const ro = new ResizeObserver(() => {
      const h = document.documentElement.scrollHeight;
      if (h !== derniere && Date.now() < choisieJusqua) el.scrollIntoView({ block: "start" });
      derniere = h;
    });
    ro.observe(document.body);
    const fin = setTimeout(() => ro.disconnect(), 2000);
    return () => {
      clearTimeout(fin);
      ro.disconnect();
    };
  }, [section]);

  return (
    <CartesCtx.Provider value>
      <div className="mx-auto flex w-full max-w-[1100px] flex-col gap-4">
        {/* Titre réservé aux lecteurs d'écran (Manu 10/12/2026 : le menu le dit déjà). */}
        <h1 id="page-title" className="sr-only">
          {titre}
        </h1>
        {sections.map((s) => (
          <div key={s.id}>{s.rendu}</div>
        ))}
      </div>
    </CartesCtx.Provider>
  );
}
