/** « + Ajouter … » : l'action en texte (TextAction) avec le « + » (Manu 08/12/2026). */
import { Plus } from "lucide-react";
import { TextAction, type TextActionProps } from "./text-action";

export function AddTextButton(props: Omit<TextActionProps, "icon" | "tone">) {
  return <TextAction {...props} icon={Plus} />;
}
