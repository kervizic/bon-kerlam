/**
 * Fiche d'aide « Installer l'application » (port de front/ install.js
 * renderHelp / guideHtml) : étapes numérotées EXACTES du cas détecté, note,
 * recommandation, « Copier le lien » (navigateur intégré iOS), dépliant
 * « Autres appareils » (11 cas) dont le détail s'affiche sous la liste.
 */
import {
  AppWindow,
  ArrowDownToLine,
  Check,
  ChevronDown,
  Compass,
  Copy,
  Download,
  Ellipsis,
  EllipsisVertical,
  Globe,
  Menu,
  Monitor,
  Share,
  SquarePlus,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Sheet } from "@/components/app/sheet";
import { Button } from "@/components/ui/button";
import { ALL_CASES, guideByCaseId, type IconKey, type InstallGuide } from "@/lib/logic/install-detect";
import { cn } from "@/lib/utils";

const ICON: Record<IconKey, LucideIcon> = {
  globe: Globe,
  share: Share,
  dots: Ellipsis,
  kebab: EllipsisVertical,
  hamburger: Menu,
  plus_square: SquarePlus,
  check: Check,
  install: Download,
  dock: Monitor,
  addressbar: AppWindow,
  safari: Compass,
  copy: Copy,
  warn: TriangleAlert,
  arrow_down_bar: ArrowDownToLine,
};

export const PUBLIC_URL = "https://bon.kerlam.fr/";

function CopyLink() {
  const [label, setLabel] = useState("Copier le lien");
  return (
    <Button
      variant="secondary"
      size="compact"
      leadingIcon={Copy}
      className="self-start"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(PUBLIC_URL);
          setLabel("Lien copié");
        } catch {
          setLabel(PUBLIC_URL);
        }
      }}
    >
      {label}
    </Button>
  );
}

export function GuideBody({ guide }: { guide: InstallGuide }) {
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm font-semibold">{guide.device}</p>
      {guide.intro && <p className="text-sm">{guide.intro}</p>}
      <ol className="flex flex-col gap-2" aria-label={`Étapes : ${guide.device}`}>
        {guide.steps.map((s, i) => {
          const Icon = ICON[s.icon] ?? Download;
          return (
            <li key={i} className="flex items-start gap-3 rounded-lg bg-muted/60 p-3">
              <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-md border bg-card">
                <Icon className="size-4" />
              </span>
              <span className="flex flex-col gap-0.5 text-sm">
                <strong className="font-semibold">
                  {i + 1}. {s.title}
                </strong>
                <span className="text-muted-foreground">{s.detail}</span>
              </span>
            </li>
          );
        })}
      </ol>
      {guide.note && <p className="text-sm text-muted-foreground">{guide.note}</p>}
      {guide.recommend && <p className="text-sm text-muted-foreground">{guide.recommend}</p>}
      {guide.inApp && <CopyLink />}
    </div>
  );
}

export function OtherDevices() {
  const [open, setOpen] = useState(false);
  const [caseId, setCaseId] = useState<string | null>(null);
  const detail = useRef<HTMLDivElement | null>(null);
  // Le détail s'affiche sous la liste : on l'amène à l'écran.
  useEffect(() => {
    if (caseId) detail.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [caseId]);
  return (
    <div className="flex flex-col gap-2 border-t pt-3">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-1 self-start rounded-md text-sm font-medium outline-none focus-visible:ring-1 focus-visible:ring-ring"
      >
        <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} aria-hidden="true" />
        Autres appareils
      </button>
      {open && (
        <>
          <ul className="flex flex-col" aria-label="Autres appareils">
            {ALL_CASES.map((c) => (
              <li key={c.caseId}>
                <button
                  type="button"
                  aria-pressed={caseId === c.caseId}
                  onClick={() => setCaseId(c.caseId)}
                  className={cn(
                    "w-full rounded-md px-2 py-2 text-left text-sm outline-none hover:bg-muted focus-visible:ring-1 focus-visible:ring-ring",
                    caseId === c.caseId && "bg-muted font-medium",
                  )}
                >
                  {c.device}
                </button>
              </li>
            ))}
          </ul>
          {caseId && (
            <div ref={detail} aria-live="polite" className="scroll-mb-4 rounded-xl border p-3">
              <GuideBody guide={guideByCaseId(caseId)} />
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function InstallHelpSheet({ guide, open, onClose }: { guide: InstallGuide; open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()} title={guide.inApp ? "Ouvrir dans Safari" : "Installer l'application"}>
      <div className="flex flex-col gap-4 pb-2">
        <GuideBody guide={guide} />
        <OtherDevices />
      </div>
    </Sheet>
  );
}
