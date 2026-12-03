/** Concatène des classes en ignorant les valeurs vides (remplacé par clsx +
 *  tailwind-merge à l'étape shadcn). */
export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}
