import { Trash2 } from "lucide-react";
import { IconAction } from "@/components/app/icon-action";
import { cn } from "@/lib/utils";

/**
 * Action « supprimer » d'une ligne répétée (créneau horaire, ligne d'article,
 * prestation). Un seul modèle pour toute la page Aujourd'hui (retour Manu
 * 07/12/2026 : « la croix … est au milieu de tout ») :
 * - toujours dans la DERNIÈRE colonne de la ligne (piste de 3rem), à
 *   l'extrémité droite ; si la ligne passe sur plusieurs rangées en mobile,
 *   sur la PREMIÈRE rangée (celle du nom), jamais entre deux champs ;
 * - zone tactile 48 px ;
 * - corbeille, comme la suppression d'un tour : la croix reste réservée à
 *   « fermer » (fiches) et « retirer / effacer » (projet de la lettre, recherche).
 *   Gris discret ici (lignes nombreuses), rouge seulement pour le tour entier.
 */
export function RowDeleteButton({ label, onClick, className }: { label: string; onClick: () => void; className?: string }) {
  return (
    <IconAction icon={Trash2} label={label} tone="danger" className={cn("justify-self-end", className)} onClick={onClick} />
  );
}
