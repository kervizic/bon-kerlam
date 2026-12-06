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

En attente de validation (niveau 4 : modification et rechargement de la production) :
1. nginx
   ```
   cp /etc/nginx/sites-available/bon.kerlam.fr /etc/nginx/sites-available/bon.kerlam.fr.bak-react-20261206
   cp /opt/bon-kerlam/react-releases/nginx-bon.kerlam.fr.candidat-20261206-165530 /etc/nginx/sites-available/bon.kerlam.fr
   nginx -t && systemctl reload nginx || { cp /etc/nginx/sites-available/bon.kerlam.fr.bak-react-20261206 /etc/nginx/sites-available/bon.kerlam.fr; nginx -t; }
   ```
   Retour arrière : `cp /etc/nginx/sites-available/bon.kerlam.fr.bak-react-20261206 /etc/nginx/sites-available/bon.kerlam.fr && nginx -t && systemctl reload nginx`
2. Auth (GoTrue) : `https://bon.kerlam.fr/react/` n'est pas dans
   `ADDITIONAL_REDIRECT_URLS` (deploy/.env, lu par `GOTRUE_URI_ALLOW_LIST`).
   ```
   cd /opt/bon-kerlam/deploy && cp .env .env.bak-react-20261206
   # ajouter ",https://bon.kerlam.fr/react/,https://bon.kerlam.fr/react/**" en fin de valeur ADDITIONAL_REDIRECT_URLS
   docker compose up -d --no-deps auth   # recrée le SEUL service auth (bon-auth)
   ```
   Retour arrière : `cp .env.bak-react-20261206 .env && docker compose up -d --no-deps auth`
3. Retrait complet de /react/ : retour arrière nginx (1), puis
   `rm /opt/bon-kerlam/react && rm -r /opt/bon-kerlam/react-releases/` (suppression
   récursive : à valider le moment venu).
