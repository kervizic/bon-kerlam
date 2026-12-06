/**
 * Champs de RECHERCHE à l'abri du pré-remplissage iOS (« Préremplir le
 * contact », adresse du domicile). Safari ignore `autocomplete="off"` (doc
 * Apple) et devine le type d'un champ par heuristique : texte de l'indication,
 * du libellé, `name` / `id` (un tiret dans `name` suffit à afficher l'icône de
 * contact), et regroupe les champs hors <form> avec ceux de la page (dont de
 * vrais champs d'adresse). D'où :
 *  - chaque recherche dans son propre `<form role="search">` (soumission neutralisée) ;
 *  - `type="search"`, `name` / `id` en `xxx_search` (sans tiret), aucune
 *    saisie automatique, correction ni majuscule ;
 *  - aucun mot d'adresse dans indication, libellé, `name`, `id` (cf. ADDRESS_WORDS).
 */
import type { FormEvent, ReactNode } from "react";

export { ADDRESS_WORDS } from "./search-words";

export function searchInputProps(key: string) {
  const name = `${key}_search`;
  return {
    type: "search",
    name,
    autoComplete: "off",
    autoCorrect: "off",
    autoCapitalize: "off",
    spellCheck: false,
    inputMode: "search",
    enterKeyHint: "search",
    "data-1p-ignore": "",
    "data-lpignore": "true",
    "data-form-type": "other",
  } as const;
}

export function SearchForm({ children, className }: { children: ReactNode; className?: string }) {
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    // Touche « Rechercher » du clavier : on ferme simplement le clavier.
    (e.currentTarget.querySelector("input") as HTMLInputElement | null)?.blur();
  };
  return (
    <form role="search" action="" noValidate autoComplete="off" className={className} onSubmit={submit}>
      {children}
    </form>
  );
}
