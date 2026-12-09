/**
 * QR code généré dans le navigateur (lib/qr.ts : aucun service externe). Toujours
 * modules noirs sur fond blanc, y compris en thème sombre (lisibilité des lecteurs).
 */
import { useMemo } from "react";
import { cheminSvg, genererQr } from "@/lib/qr";
import { cn } from "@/lib/utils";

export function QrCode({ texte, label, className }: { texte: string; label: string; className?: string }) {
  const qr = useMemo(() => genererQr(texte), [texte]);
  const cote = qr.taille + 8;
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${cote} ${cote}`}
      shapeRendering="crispEdges"
      data-qr-texte={texte}
      className={cn("aspect-square rounded-lg bg-white", className)}
    >
      <rect width={cote} height={cote} fill="#ffffff" />
      <path d={cheminSvg(qr)} fill="#000000" />
    </svg>
  );
}
