/* Sans dépendance DOM ni React : importé aussi par vite.config.ts (Node). */

/**
 * Garde-fou au démarrage (port de front/index.html, beta.25 / beta.38.2 ; revu le 13/12/2026,
 * Manu : « Avec un faible reseau data j'ai une page blanche »).
 * - Réseau lent ou absent : on NE SUPPRIME JAMAIS le service worker ni le cache. Si l'appli
 *   n'a pas démarré sous `delayMs` (window.__bonBooted posé par main.tsx), l'écran de démarrage
 *   écrit dans index.html montre « réseau lent » et un bouton « Réessayer » (simple rechargement).
 * - Vraie erreur d'un de NOS fichiers d'appli (fichier introuvable, ou erreur d'exécution) avant
 *   le démarrage : on désinscrit le service worker de la portée, on vide NOS caches (préfixe),
 *   puis on recharge UNE fois (anti-boucle sessionStorage). La configuration (/assets/config.js,
 *   servie par le serveur, injoignable hors réseau) n'est jamais une raison de vider.
 * Servi comme fichier externe (boot-guard.js) : compatible avec la CSP sans script en ligne.
 * Démarrage réussi : le drapeau anti-boucle est effacé.
 */
export interface BootGuardOptions {
  recoverKey: string;
  scope: string;
  cachePrefix: string;
  delayMs?: number;
}

/** Identifiants de l'écran de démarrage écrit dans index.html. */
export const DEMARRAGE = { lent: "demarrage-lent", reessayer: "demarrage-reessayer" } as const;

export function bootGuardScript({ recoverKey, scope, cachePrefix, delayMs = 6000 }: BootGuardOptions): string {
  const K = JSON.stringify(recoverKey);
  const S = JSON.stringify(scope);
  const P = JSON.stringify(cachePrefix);
  const LENT = JSON.stringify(DEMARRAGE.lent);
  const BTN = JSON.stringify(DEMARRAGE.reessayer);
  return `(function(){"use strict";window.__bonBooted=window.__bonBooted||false;var started=false;
function recover(){if(window.__bonBooted||started)return;var already=false;try{already=sessionStorage.getItem(${K})==="1"}catch(e){}if(already)return;started=true;try{sessionStorage.setItem(${K},"1")}catch(e){}
var done=function(){window.location.reload()};var jobs=[];
if(navigator.serviceWorker&&navigator.serviceWorker.getRegistrations){jobs.push(navigator.serviceWorker.getRegistrations().then(function(rs){return Promise.all(rs.filter(function(r){return new URL(r.scope).pathname.indexOf(${S})===0}).map(function(r){return r.unregister()}))}).catch(function(){}))}
if(window.caches&&caches.keys){jobs.push(caches.keys().then(function(ks){return Promise.all(ks.filter(function(k){return k.indexOf(${P})===0||k.indexOf("workbox-precache")===0&&k.indexOf(${S})>=0}).map(function(k){return caches.delete(k)}))}).catch(function(){}))}
Promise.all(jobs).then(done,done)}
function nous(src){return typeof src==="string"&&src.indexOf(${S}+"assets/")>=0&&src.indexOf(${S}+"assets/config.js")<0}
window.addEventListener("error",function(e){if(window.__bonBooted)return;var t=e&&e.target;var src=(e&&e.filename)||(t&&(t.src||t.href))||"";if(nous(src))setTimeout(recover,1200)},true);
if(!window.__bonRetry){window.__bonRetry=true;document.addEventListener("click",function(e){var t=e&&e.target;if(t&&t.id===${BTN})window.location.reload()})}
setTimeout(function(){if(window.__bonBooted){try{sessionStorage.removeItem(${K})}catch(e){}return}var m=document.getElementById(${LENT});if(m)m.hidden=false},${delayMs});})();`;
}
