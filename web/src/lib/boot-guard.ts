/* Sans dépendance DOM ni React : importé aussi par vite.config.ts (Node). */

/**
 * Garde-fou anti page blanche (port de front/index.html, beta.25 / beta.38.2).
 * Si l'appli n'a pas démarré sous 8 s (window.__bonBooted posé par main.tsx), ou
 * tout de suite (1,2 s) si un de nos fichiers échoue avant le démarrage : on
 * désinscrit le service worker DE /react/ seulement, on vide NOS caches
 * seulement (préfixe), puis on recharge UNE fois (anti-boucle sessionStorage).
 * Servi comme fichier externe (boot-guard.js) : compatible avec une CSP sans
 * script en ligne. Démarrage réussi : le drapeau anti-boucle est effacé.
 */
export interface BootGuardOptions {
  recoverKey: string;
  scope: string;
  cachePrefix: string;
  delayMs?: number;
}

export function bootGuardScript({ recoverKey, scope, cachePrefix, delayMs = 8000 }: BootGuardOptions): string {
  const K = JSON.stringify(recoverKey);
  const S = JSON.stringify(scope);
  const P = JSON.stringify(cachePrefix);
  return `(function(){"use strict";window.__bonBooted=window.__bonBooted||false;var started=false;
function recover(){if(window.__bonBooted||started)return;var already=false;try{already=sessionStorage.getItem(${K})==="1"}catch(e){}if(already)return;started=true;try{sessionStorage.setItem(${K},"1")}catch(e){}
var done=function(){window.location.reload()};var jobs=[];
if(navigator.serviceWorker&&navigator.serviceWorker.getRegistrations){jobs.push(navigator.serviceWorker.getRegistrations().then(function(rs){return Promise.all(rs.filter(function(r){return new URL(r.scope).pathname.indexOf(${S})===0}).map(function(r){return r.unregister()}))}).catch(function(){}))}
if(window.caches&&caches.keys){jobs.push(caches.keys().then(function(ks){return Promise.all(ks.filter(function(k){return k.indexOf(${P})===0||k.indexOf("workbox-precache")===0&&k.indexOf(${S})>=0}).map(function(k){return caches.delete(k)}))}).catch(function(){}))}
Promise.all(jobs).then(done,done)}
window.addEventListener("error",function(e){if(window.__bonBooted)return;var t=e&&e.target;var src=(e&&e.filename)||(t&&(t.src||t.href))||"";if(src.indexOf(${S}+"assets/")>=0)setTimeout(recover,1200)},true);
setTimeout(function(){if(window.__bonBooted){try{sessionStorage.removeItem(${K})}catch(e){}return}recover()},${delayMs});})();`;
}
