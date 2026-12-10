/**
 * PAGES À SECTIONS du bureau (Manu 09/12/2026 : menus Lettres · Clients · Entreprise · Réglages).
 * - `SectionsPage` : titre de page, sections à la suite ; inscrit ses sections au SOMMAIRE (bandeau
 *   de gauche sur ordinateur, bureau seulement) ; l'adresse porte la section (#/clients/articles) :
 *   lien direct et retour arrière ; arrivée sur une adresse avec section = défilement jusqu'à elle.
 * - `PageSection` : en-tête de section partagé (titre, Replier / Déplier mémorisé sur l'appareil,
 *   nombre d'éléments une fois repliée) et champ de recherche de la section dans l'en-tête (même
 *   style que la barre de la Liste).
 */
import { ChevronDown, ChevronUp } from "lucide-react";
import { useEffect, useId, useState, useSyncExternalStore, type ReactNode } from "react";
import { useNavigate, useParams } from "react-router";
import { ListSearch, ListToolbar } from "@/components/app/list-toolbar";
import { PageHeader } from "@/components/app/page-state";
import { SectionHeader } from "@/components/app/section-header";
import { TextAction } from "@/components/app/text-action";
import { readStorage, writeStorage } from "@/lib/safe-storage";
import { STORAGE } from "@/lib/storage-keys";
import { cn } from "@/lib/utils";

/* ---------------------------------------------------------------- sommaire -- */

export interface EntreeSommaire {
  id: string;
  titre: string;
}

type EtatSommaire = { route: string; entrees: EntreeSommaire[]; active: string | null };
let etat: EtatSommaire = { route: "", entrees: [], active: null };
/** Section choisie (sommaire, adresse) : gardée surlignée pendant le défilement qu'elle déclenche,
 *  même si la page ne peut pas la monter jusqu'en haut (dernières sections). */
let choisieJusqua = 0;
const abonnes = new Set<() => void>();
const publier = (e: Partial<EtatSommaire>) => {
  etat = { ...etat, ...e };
  abonnes.forEach((f) => f());
};

/** Sommaire de la page affichée (vide hors page à sections). */
export function useSommaire(): EtatSommaire {
  return useSyncExternalStore(
    (f) => (abonnes.add(f), () => abonnes.delete(f)),
    () => etat,
  );
}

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
  replieeParDefaut = false,
  children,
}: {
  /** Page (route) : clé de mémoire du repli. */
  page: string;
  id: string;
  titre: string;
  /** Nombre d'éléments, affiché quand la section est repliée. */
  nombre?: number | null;
  /** Recherche de la section (dans l'en-tête) ; absente = pas de champ. */
  recherche?: { valeur: string; onChange: (v: string) => void; placeholder?: string };
  /** Repliée tant que l'utilisateur ne l'a pas dépliée sur cet appareil. */
  replieeParDefaut?: boolean;
  children: ReactNode;
}) {
  const [replie, setReplie] = useRepli(`${page}/${id}`, replieeParDefaut);
  const corps = useId();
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
      {!replie && recherche && (
        <ListToolbar
          label={`Outils : ${titre}`}
          search={<ListSearch value={recherche.valeur} onChange={recherche.onChange} label={`Rechercher : ${titre}`} placeholder={recherche.placeholder} name={`section_${id.replace(/-/g, "_")}`} />}
        />
      )}
      <div id={corps} hidden={replie} className="flex flex-col gap-4">
        {children}
      </div>
    </section>
  );
}

export interface SectionDePage extends EntreeSommaire {
  rendu: ReactNode;
}

/**
 * Page à sections : inscrit le sommaire, suit la section visible (surlignage) et défile jusqu'à
 * la section de l'adresse (#/clients/articles) à l'arrivée et à chaque retour arrière.
 */
export function SectionsPage({ route, titre, sections }: { route: string; titre: string; sections: SectionDePage[] }) {
  const { section } = useParams();
  const cle = sections.map((s) => `${s.id}:${s.titre}`).join("|");

  useEffect(() => {
    publier({ route, entrees: sections.map(({ id, titre: t }) => ({ id, titre: t })) });
    return () => publier({ route: "", entrees: [], active: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `cle` résume les sections
  }, [route, cle]);

  // Défilement jusqu'à la section de l'adresse (arrivée, lien du sommaire, retour arrière).
  useEffect(() => {
    if (!section) return;
    const el = document.getElementById(`section-${section}`);
    choisieJusqua = Date.now() + 2000;
    if (el) el.scrollIntoView({ block: "start", behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    publier({ active: section });
    // Lien direct : les listes au-dessus se chargent après coup et poussent la section ; on la
    // recale tant que la page grandit (2 s au plus), sans gêner un défilement de l'utilisateur.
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

  // Surlignage : la section dont le haut est passé sous la barre du haut (ou la première).
  useEffect(() => {
    const surDefilement = () => {
      if (Date.now() < choisieJusqua) return;
      const els = [...document.querySelectorAll<HTMLElement>("[data-section]")];
      if (!els.length) return;
      let active = els[0]!.dataset.section!;
      for (const el of els) if (el.getBoundingClientRect().top <= 120) active = el.dataset.section!;
      // En bas de page : la dernière section est la section lue.
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) active = els.at(-1)!.dataset.section!;
      if (active !== etat.active) publier({ active });
    };
    surDefilement();
    window.addEventListener("scroll", surDefilement, { passive: true });
    window.addEventListener("resize", surDefilement);
    return () => {
      window.removeEventListener("scroll", surDefilement);
      window.removeEventListener("resize", surDefilement);
    };
  }, [cle]);

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-8">
      <PageHeader title={titre} titleId="page-title" />
      {sections.map((s) => (
        <div key={s.id}>{s.rendu}</div>
      ))}
    </div>
  );
}

/** Bandeau de gauche (ordinateur, bureau) : sommaire à ancres de la page affichée. */
export function Sommaire({ className }: { className?: string }) {
  const { route, entrees, active } = useSommaire();
  const navigate = useNavigate();
  if (!entrees.length) return null;
  return (
    <nav aria-label="Sommaire de la page" className={cn("flex flex-col gap-0.5", className)}>
      {entrees.map((e) => {
        const actif = e.id === active;
        return (
          <a
            key={e.id}
            href={`#/${route}/${e.id}`}
            aria-current={actif ? "location" : undefined}
            onClick={(ev) => {
              ev.preventDefault();
              choisieJusqua = Date.now() + 2000;
              navigate(`/${route}/${e.id}`);
              // Même section redemandée : l'adresse ne change pas, on défile quand même.
              document.getElementById(`section-${e.id}`)?.scrollIntoView({ block: "start" });
              publier({ active: e.id });
            }}
            className={cn(
              "flex min-h-12 items-center rounded-lg px-3 text-[length:var(--fs-body)] outline-none hover:bg-hover focus-visible:ring-1 focus-visible:ring-[color:var(--focus-ring)]",
              actif ? "font-semibold text-[color:var(--brand-outline)]" : "text-muted-foreground",
            )}
          >
            {e.titre}
          </a>
        );
      })}
    </nav>
  );
}
