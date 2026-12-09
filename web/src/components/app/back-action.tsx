/**
 * RETOUR (brique unique) : navigation vers l'écran précédent (« ‹ Documents », « Retour »,
 * « Changer d'adresse »). Neutre, jamais orange : ce n'est pas une action sur le contenu
 * (skill impeccable : deux éléments d'intention différente restent distincts).
 */
import { ArrowLeft } from "lucide-react";
import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function BackAction({ className, ...props }: Omit<ComponentProps<typeof Button>, "variant" | "leadingIcon">) {
  return <Button {...props} variant="ghost" leadingIcon={ArrowLeft} className={cn("-ml-3 min-h-12 self-start font-medium [&_svg]:!size-5", className)} />;
}
