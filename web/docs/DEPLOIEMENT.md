# Liste de déploiement de /react/ (à faire au moment du déploiement, pas avant)

- [ ] nginx, bloc /react/ : `Content-Security-Policy` avec `style-src 'self'
      'unsafe-inline'` (styles en ligne de motion) ; `script-src 'self'` inchangé,
      sans `unsafe-inline` ni `unsafe-eval` (DECISIONS.md, 05/12/2026).
- [ ] `/react/version.json` et `/react/index.html` servis en `no-store` ;
      `/react/sw.js` en `no-cache` (vérification de version et garde anti-boucle).
- [ ] Les assets `/react/assets/*` (noms avec empreinte) en cache long et immuable.
- [ ] `img-src` autorise `blob:` et l'URL de l'API, comme pour front/.
- [ ] `/react/boot-guard.js` et `/react/theme-boot.js` : scripts externes (aucun
      script en ligne dans index.html), servis avec index.html (`no-cache`).

## Mise en ligne de test /react/ (06/12/2026)

Fait :
- Branche `ui/refonte-pro` poussée sur origin (sans fusion ni tag).
- Build de production `npx vite build` (3,7 Mo, aucune donnée de démo). La
  configuration d'exécution est `/assets/config.js` de la RACINE (celle de la
  bêta) : même API, rien à copier.
- Fichiers : `/opt/bon-kerlam/react-releases/20261206-165530/` et lien
  `/opt/bon-kerlam/react` -> ce dossier (sans effet tant que nginx n'est pas modifié).
- Vhost candidat (ajout d'un seul bloc `location ^~ /react/`, rien d'autre) :
  `/opt/bon-kerlam/react-releases/nginx-bon.kerlam.fr.candidat-20261206-165530`.

APPLIQUÉ le 06/12/2026 vers 17 h 25 (validation de Manu) :
1. nginx : vhost candidat posé (vhost en place inchangé depuis la préparation :
   47 lignes ajoutées, aucune retirée), `nginx -t` OK, `systemctl reload nginx`.
   Sauvegarde : `/etc/nginx/sites-available/bon.kerlam.fr.bak-react-20261206-172414`.
   Retour arrière :
   `cp /etc/nginx/sites-available/bon.kerlam.fr.bak-react-20261206-172414 /etc/nginx/sites-available/bon.kerlam.fr && nginx -t && systemctl reload nginx`
2. Auth : `https://bon.kerlam.fr/react/` et `https://bon.kerlam.fr/react/**`
   ajoutées en fin de `ADDITIONAL_REDIRECT_URLS` (1 entrée -> 3, autres lignes du
   .env identiques), puis `docker compose up -d --no-deps auth` : seul `bon-auth`
   recréé, sain (`/auth/v1/health` et `/auth/v1/settings` = 200, GoTrue v2.190.0).
   Sauvegarde : `/opt/bon-kerlam/deploy/.env.bak-react-20261206-172448`.
   Retour arrière :
   `cd /opt/bon-kerlam/deploy && cp .env.bak-react-20261206-172448 .env && docker compose up -d --no-deps auth`
3. Retrait complet de /react/ : retour arrière nginx (1) et auth (2), puis
   `rm /opt/bon-kerlam/react && rm -r /opt/bon-kerlam/react-releases/`
   (suppression récursive : à valider le moment venu).

Vérifications après application : bêta https://bon.kerlam.fr/ = 200, en-têtes
identiques à avant, /version.json = beta.38.2 ; /react/ = 200, CSP et no-store,
/react/sw.js no-cache, /react/assets/* cache long immuable, worker pdf.js .mjs en
application/javascript, /react/xyz = 200 (repli SPA) ; /react/version.json = 404
(le build React n'en produit pas). Navigateur : écran de connexion React, 0 erreur
console, 0 violation CSP (ordinateur et mobile, clair et sombre).

Nouvelle version de /react/ : build sur le Mac, copie dans
`/opt/bon-kerlam/react-releases/<horodatage>/`, puis
`ln -sfn /opt/bon-kerlam/react-releases/<horodatage> /opt/bon-kerlam/react`
(sans toucher à nginx). Retour à la version précédente : refaire le lien vers
l'ancien dossier.
