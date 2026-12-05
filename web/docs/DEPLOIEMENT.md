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
