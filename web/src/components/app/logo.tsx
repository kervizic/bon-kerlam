import { cn } from "@/lib/utils";

/** Logo KERLAM : seul usage autorisé de la police Sarpanch (charte). */
export function Logo({ className }: { className?: string }) {
  return (
    <span
      className={cn("font-logo font-black leading-none tracking-normal select-none", className)}
      aria-label="KERLAM"
      data-logo=""
      role="img"
    >
      <span className="text-ker" aria-hidden="true">
        KER
      </span>
      <span className="text-lam" aria-hidden="true">
        LAM
      </span>
    </span>
  );
}
