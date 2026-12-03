/* Sans dépendance DOM ni React : importé aussi par vite.config.ts (Node). */

/**
 * Script inline exécuté dans <head> AVANT le CSS (injecté par vite.config.ts) :
 * pose data-theme dès le premier rendu, sans flash, quand l'utilisateur a forcé
 * Clair ou Sombre. Même logique que initTheme(), réduite au strict nécessaire.
 */
export function themeBootScript(storageKey: string): string {
  return `(function(){try{var d=document.documentElement,p=new URLSearchParams(location.search),t=p.get("demo")==="1"?p.get("theme"):null;if(t!=="clair"&&t!=="sombre")t=localStorage.getItem(${JSON.stringify(storageKey)});if(t==="clair"||t==="sombre")d.setAttribute("data-theme",t)}catch(e){}})();`;
}
