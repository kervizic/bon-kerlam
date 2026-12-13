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

## Nouvelle version /react/ - passe de lisibilité (06/12/2026, 18 h 55)

- Commits 267c6a3 à 0e88020 (blocs 1, 4, 2, 3, 5). Tests verts avant envoi :
  typecheck, lint, Vitest 306, build, Playwright 310 (axe 0 violation),
  front/ node --test 159.
- Dossier : `/opt/bon-kerlam/react-releases/20261206-185502/` (55 fichiers,
  empreintes SHA-256 identiques au build local ; fichiers AppleDouble `._*`
  ajoutés par le tar macOS retirés). Lien `/opt/bon-kerlam/react` basculé
  dessus. Ancien dossier `20261206-165530` conservé. nginx et services NON
  touchés.
- Vérifié : `/react/assets/form-field-BOjRbvni.js` = 200
  (application/javascript), `/react/` sert `index-BqJ2Y7w1.js`, bêta racine =
  200 et `version.json` = beta.38.2, écran de connexion sans erreur console
  (mobile sombre et ordinateur clair), bouton à 48 px, theme-color
  #ffffff / #292928, manifest `theme_color` #FFFFFF.
- Retour arrière :
  `ln -sfn /opt/bon-kerlam/react-releases/20261206-165530 /opt/bon-kerlam/react`
- Pour éviter les `._*` la prochaine fois : `COPYFILE_DISABLE=1 tar -cf - .`
  côté Mac.

## Nouvelle version /react/ - recherche iOS et clavier (06/12/2026, 20 h 37)

- Commit e7398eb. Dossier `/opt/bon-kerlam/react-releases/20261206-203736/`
  (55 fichiers, 0 fichier `._*` grâce à `COPYFILE_DISABLE=1 tar --no-xattrs`,
  empreintes identiques au build local). Lien `/opt/bon-kerlam/react` basculé.
  Dossiers précédents conservés. nginx et services non touchés.
- Vérifié : `/react/assets/index-2Q4QnzcN.js` = 200, bêta racine = 200 et
  beta.38.2.
- Retour arrière :
  `ln -sfn /opt/bon-kerlam/react-releases/20261206-185502 /opt/bon-kerlam/react`

## Nouvelle version /react/ - horaires, quantité 1, WebKit (06/12/2026, 21 h 02)

- Commits 56fbd45 à 0af2d85. Dossier
  `/opt/bon-kerlam/react-releases/20261206-210207/` (0 fichier `._*`, empreintes
  identiques au build local). Lien `/opt/bon-kerlam/react` basculé ; dossiers
  précédents conservés ; nginx et services non touchés.
- Retour arrière :
  `ln -sfn /opt/bon-kerlam/react-releases/20261206-203736 /opt/bon-kerlam/react`

## Nouvelle version /react/ - projets, création depuis les listes, 48 px (06/12/2026, 22 h 45)

- Commits dc1d9d1 à 72f6cd0. Dossier
  `/opt/bon-kerlam/react-releases/20261206-224504/` (0 fichier `._*`, empreintes
  identiques). Lien basculé ; dossiers précédents conservés ; nginx et
  services non touchés. Vérifié : `index-CFNU_zpw.js` = 200, bêta = 200 et
  beta.38.2, connexion sans erreur console.
- Retour arrière :
  `ln -sfn /opt/bon-kerlam/react-releases/20261206-210207 /opt/bon-kerlam/react`

## Nouvelle version /react/ - projets en saisie (06/12/2026, 23 h 16)

- Commits 939e42f et 40775a7. Dossier
  `/opt/bon-kerlam/react-releases/20261206-231637/` (0 fichier `._*`, empreintes
  identiques). Lien basculé ; dossiers précédents conservés ; nginx et
  services non touchés. Vérifié : `index-Ci_5Trh-.js` = 200, bêta = 200 et
  beta.38.2, connexion sans erreur console.
- Retour arrière :
  `ln -sfn /opt/bon-kerlam/react-releases/20261206-224504 /opt/bon-kerlam/react`

## Nouvelle version /react/ - modifier un projet depuis sa pastille (07/12/2026)

- Commit 2f33178. Dossier `/opt/bon-kerlam/react-releases/20261207-075055/` (0 fichier `._*`,
  empreintes identiques). Lien basculé ; dossiers précédents conservés ; nginx
  et services non touchés. Vérifié : `index-DGevL7dC.js` = 200, bêta = 200 et beta.38.2,
  connexion sans erreur console.
- Retour arrière :
  `ln -sfn /opt/bon-kerlam/react-releases/20261206-231637 /opt/bon-kerlam/react`

## Nouvelle version /react/ - modifier un site ou un projet depuis la fiche de lieu (07/12/2026)

- Dossier `/opt/bon-kerlam/react-releases/20261207-083102/` (0 fichier `._*`, empreintes
  identiques). Lien basculé ; dossiers précédents conservés ; nginx et
  services non touchés. Vérifié : `index-mdK9aCmY.js` = 200, bêta = 200 et beta.38.2,
  connexion sans erreur console.
- Retour arrière :
  `ln -sfn /opt/bon-kerlam/react-releases/20261207-075055 /opt/bon-kerlam/react`

## Nouvelle version /react/ - projets au changement de client, retour prérempli (07/12/2026)

- Dossier `/opt/bon-kerlam/react-releases/20261207-090934/` (0 fichier `._*`, empreintes
  identiques). Lien basculé ; dossiers précédents conservés ; nginx et
  services non touchés. Vérifié : `index-DqzQf1F1.js` = 200, bêta = 200 et beta.38.2,
  connexion sans erreur console.
- Retour arrière :
  `ln -sfn /opt/bon-kerlam/react-releases/20261207-083102 /opt/bon-kerlam/react`

## Nouvelle version /react/ - panneau Retour, numéro au premier tour (07/12/2026)

- Dossier `/opt/bon-kerlam/react-releases/20261207-095633/` (0 fichier `._*`, empreintes
  identiques). Lien basculé ; dossiers précédents conservés ; nginx et
  services non touchés. Vérifié : `index-Bydp1Moz.js` = 200, bêta = 200 et beta.38.2,
  connexion sans erreur console.
- Retour arrière :
  `ln -sfn /opt/bon-kerlam/react-releases/20261207-090934 /opt/bon-kerlam/react`

## Numérotation : base migrée et nouvelle version /react/ (07/12/2026, 17 h 50)

- Accord de Manu (« 1 ok vas y go »). Sauvegarde préalable :
  `/opt/bon-kerlam/backups/20261207-145621/`.
- Migrations 0039 à 0043 appliquées une par une avec `supabase/apply.py --apply
  --no-backup`, lancé dans un conteneur éphémère de l'image worker (psycopg)
  sur le réseau `bon-kerlam_default`, fichiers envoyés par tar sur l'entrée
  standard (rien écrit sur l'hôte). Table de suivi à 0043. API rechargée par
  NOTIFY : RPC sans jeton = 401 (et non 404).
- Dossier `/opt/bon-kerlam/react-releases/20261207-175143/` (56 fichiers,
  empreintes identiques au build local), lien basculé. nginx et services non touchés.
- Retour arrière :
  - site : `ln -sfn /opt/bon-kerlam/react-releases/20261207-095633 /opt/bon-kerlam/react` ;
  - base : `supabase/down/0043_down.sql` puis 0042, 0041, 0040, 0039 (psql dans
    bon-db), puis `DELETE FROM meta.schema_migrations WHERE version >= '0039'` ;
  - en dernier recours : `docker exec -i bon-db pg_restore -U postgres -d postgres
    --clean --if-exists < /opt/bon-kerlam/backups/20261207-145621/bon-db.dump`
    (perd toute saisie postérieure à 14 h 56).

## Nouvelle version /react/ - suppression des lignes à droite (07/12/2026, 19 h 15)

- Commit fe8e5ee. Dossier `/opt/bon-kerlam/react-releases/20261207-191454/`
  (56 fichiers, empreintes identiques au build local), lien basculé. nginx,
  base et services non touchés.
- Retour arrière :
  `ln -sfn /opt/bon-kerlam/react-releases/20261207-175143 /opt/bon-kerlam/react`

## Publications /react/ du 07/12/2026 (soir)

- 19 h 29 - `20261207-192910` (commit 6432b55) : barres du bas masquées au
  clavier, prestation à 1 par défaut.
- 20 h 20 - `20261207-202025` (commit cb11ee4) : fiche du bon repliable
  (piste D), « Ajouter un tour » au pouce, correctif clavier (toucher avalé).
- 56 fichiers chacune, empreintes identiques au build local ; nginx, base et
  services non touchés.
- Retour arrière :
  `ln -sfn /opt/bon-kerlam/react-releases/20261207-192910 /opt/bon-kerlam/react`
  (avant la fiche repliable) ou `.../20261207-191454` (avant les deux).

## Mise en ligne du 08/12/2026 (10 h 31) - retours Manu

- Sauvegarde : `/opt/bon-kerlam/backups/20261208-103124/bon-db.dump` (978 Ko,
  600, 68 tables lues par pg_restore --list).
- Migration 0044_terminer_sans_tour appliquée (apply.py, conteneur éphémère) :
  26 lettres / 31 tours / 33 lignes inchangés, compteur 3018, API rechargée
  par NOTIFY (RPC sans jeton = 401).
- /react/ : `20261208-103152` (commit fdbee3a), 56 fichiers, empreintes OK.
- Retour arrière : lien vers `20261207-202025` ; base : `supabase/down/0044_down.sql`
  puis `DELETE FROM meta.schema_migrations WHERE version = '0044_terminer_sans_tour'` ;
  dernier recours : pg_restore de la sauvegarde ci-dessus.

## Nouvelle version /react/ - rien de flottant (08/12/2026, 10 h 58)

- Commit 8bd6474. Dossier `/opt/bon-kerlam/react-releases/20261208-105837/`
  (56 fichiers, empreintes OK), lien basculé. Base, nginx et services non touchés.
- Retour arrière :
  `ln -sfn /opt/bon-kerlam/react-releases/20261208-103152 /opt/bon-kerlam/react`

## Nouvelle version /react/ - terminer sans les infos (08/12/2026, 11 h 22)

- Commit a3fb613. Dossier `/opt/bon-kerlam/react-releases/20261208-112249/`
  (55 fichiers, empreintes OK), lien basculé. Base, nginx et services non touchés.
- Retour arrière :
  `ln -sfn /opt/bon-kerlam/react-releases/20261208-105837 /opt/bon-kerlam/react`

## Nouvelle version /react/ - fin du bon côte à côte (08/12/2026, 11 h 44)

- Commit e009ed7. Dossier `/opt/bon-kerlam/react-releases/20261208-114403/`
  (55 fichiers, empreintes OK), lien basculé. Base, nginx et services non touchés.
- Retour arrière :
  `ln -sfn /opt/bon-kerlam/react-releases/20261208-112249 /opt/bon-kerlam/react`

## Nouvelle version /react/ - Terminer / Signer égaux (08/12/2026, 12 h 07)

- Commit 8351328. Dossier `/opt/bon-kerlam/react-releases/20261208-120703/`
  (55 fichiers, empreintes OK), lien basculé.
- Retour arrière :
  `ln -sfn /opt/bon-kerlam/react-releases/20261208-114403 /opt/bon-kerlam/react`

## Nouvelle version /react/ - lettre envoyée + Ajouter un tour orange (08/12/2026, 12 h 25)

- Commit eec6097. Dossier `/opt/bon-kerlam/react-releases/20261208-122524/`
  (55 fichiers, empreintes OK), lien basculé.
- Retour arrière :
  `ln -sfn /opt/bon-kerlam/react-releases/20261208-120703 /opt/bon-kerlam/react`

## Mise en production du 08/12/2026 (13 h 18) - verrou de signature, worker, AIPR

- Sauvegarde : `/opt/bon-kerlam/backups/20261208-131841/bon-db.dump` (68 tables).
- 0045_verrou_signature (13 h 18 m 48) puis 0046_document_aipr (13 h 19 m 09) :
  26 lettres / 34 tours / 37 lignes inchangés ; KER-03016 (envoyée, document 80)
  strictement identique (même empreinte) ; refus vérifié dans une transaction
  annulée.
- Worker : image `ghcr.io/kervizic/bon-kerlam-worker:0.1.0-beta.39-numerotation`
  (commit 0d65c5d), aussi étiquetée `0.1.0-beta.38` (étiquette lue par la pile
  via APP_VERSION) ; ancienne image conservée en `0.1.0-beta.38-avant-0045`.
  Redémarré seul à 13 h 20 (sain en 40 s), aucune signature en cours, suivi de
  KER-03016 actif, aucune erreur.
- /react/ : `20261208-133609`.
- Retours arrière :
  - worker : `docker tag ghcr.io/kervizic/bon-kerlam-worker:0.1.0-beta.38-avant-0045 ghcr.io/kervizic/bon-kerlam-worker:0.1.0-beta.38 && cd /opt/bon-kerlam/deploy && docker compose up -d --no-deps worker`
    (Vérifié le 10/12/2026 : cette image n'existe plus sur le serveur, ce retour arrière du worker n'est plus possible ; retour possible : voir la dernière section.)
  - base : `supabase/down/0046_down.sql` puis `0045_down.sql` (et effacer leurs
    lignes de meta.schema_migrations) ; dernier recours : pg_restore de la sauvegarde ;
  - site : lien vers `20261208-122524`.

## Nouvelle version /react/ - passe impeccable (08/12/2026, 14 h 08)

- Commit 5a68979. Dossier `/opt/bon-kerlam/react-releases/20261208-140858/`
  (55 fichiers, empreintes OK), lien basculé. Worker sain depuis 48 min, aucune
  erreur ; KER-03016 inchangée.
- Retour arrière :
  `ln -sfn /opt/bon-kerlam/react-releases/20261208-133609 /opt/bon-kerlam/react`

## Nouvelle version /react/ - échelle typographique, barre du bas, bon envoyé (08/12/2026, 19 h 07)

- Commit 15ebb1e. Dossier `/opt/bon-kerlam/react-releases/20261208-190729/`
  (55 fichiers, empreintes OK), lien basculé.
- Retour arrière :
  `ln -sfn /opt/bon-kerlam/react-releases/20261208-140858 /opt/bon-kerlam/react`

## Nouvelle version /react/ - visionneuse unique (08/12/2026, 21 h 17)

- Commit 07ad236. Dossier `/opt/bon-kerlam/react-releases/20261208-211755/`
  (64 fichiers, empreintes OK), lien basculé. Base, worker, nginx non touchés.
- Fichiers à la demande servis en application/javascript et mis en cache par le
  service worker : viewer (16 Ko), pdf-view (2 Ko), pdf-engine (443 Ko),
  pdf.worker.min.mjs (1,27 Mo).
- Retour arrière :
  `ln -sfn /opt/bon-kerlam/react-releases/20261208-190729 /opt/bon-kerlam/react`

## Correctif /react/ - menus « ⋮ » (08/12/2026, 21 h 35)

- Commit b4dfc55. Dossier `/opt/bon-kerlam/react-releases/20261208-213502/`
  (64 fichiers, empreintes OK), lien basculé. Base, worker, nginx non touchés.
- Retour arrière :
  `ln -sfn /opt/bon-kerlam/react-releases/20261208-211755 /opt/bon-kerlam/react`

## Retouches /react/ - barre chauffeur, focus, tour replié (08/12/2026, 22 h 02)

- Commit 17cb4b5. Dossier `/opt/bon-kerlam/react-releases/20261208-220247/`
  (64 fichiers, empreintes OK), lien basculé. Base, worker, nginx non touchés.
- `20261208-220229/` : envoi raté (fichiers macOS `._*` copiés), jamais servi,
  laissé en place ; à supprimer par Manu s'il le souhaite. Envoyer désormais avec
  `COPYFILE_DISABLE=1 tar --no-xattrs` et comparer les empreintes triées en `LC_ALL=C`.
- Retour arrière :
  `ln -sfn /opt/bon-kerlam/react-releases/20261208-213502 /opt/bon-kerlam/react`

## Listes sans « ⋮ » et onglet Documents refait (08/12/2026, 22 h 45)

- Commit fd40dea. Dossier `/opt/bon-kerlam/react-releases/20261208-224554/`
  (66 fichiers, empreintes OK, aucun fichier `._*` ni `.DS_Store`), lien basculé.
  Base, worker, nginx non touchés.
- `20261208-220229/` (parasite, jamais servi) : toujours en place, suppression
  récursive soumise à la validation de Manu :
  `ssh kerlam 'rm -r /opt/bon-kerlam/react-releases/20261208-220229'`.
- Retour arrière :
  `ln -sfn /opt/bon-kerlam/react-releases/20261208-220247 /opt/bon-kerlam/react`

## Barre du bas, titres, icônes (08/12/2026, 23 h 38)

- Commit 3931307. Dossier `/opt/bon-kerlam/react-releases/20261208-233825/`
  (66 fichiers, empreintes OK, sans fichiers parasites), lien basculé.
- Retour arrière :
  `ln -sfn /opt/bon-kerlam/react-releases/20261208-224554 /opt/bon-kerlam/react`

## Correctif titres en vue Bureau (08/12/2026, 23 h 46)

- Commit f82f9f6. Dossier `/opt/bon-kerlam/react-releases/20261208-234610/`
  (66 fichiers, empreintes OK), lien basculé. Remplace 20261208-233825 (où
  Réglages et Documents perdaient aussi leur titre en vue Bureau).
- Retour arrière vers la version de départ de la mission :
  `ln -sfn /opt/bon-kerlam/react-releases/20261208-224554 /opt/bon-kerlam/react`

## Poubelle « Annuler la lettre » (09/12/2026, 8 h 20)

- Commit 878e836. Dossier `/opt/bon-kerlam/react-releases/20261209-082031/`
  (66 fichiers, empreintes OK, sans fichiers parasites), lien basculé.
- Retour arrière :
  `ln -sfn /opt/bon-kerlam/react-releases/20261208-234610 /opt/bon-kerlam/react`

## Glisser, documents simplifiés, « Informations » (09/12/2026, 8 h 59)

- Commit 3a648b9. Dossier `/opt/bon-kerlam/react-releases/20261209-085856/`
  (66 fichiers, empreintes OK, sans fichiers parasites), lien basculé.
- Retour arrière :
  `ln -sfn /opt/bon-kerlam/react-releases/20261209-082031 /opt/bon-kerlam/react`

## Mise en production du partage QR / lien (09/12/2026, 9 h 36 - 9 h 45)

- Accord de Manu (« Ok go »). Sauvegarde : `/opt/bon-kerlam/backups/20261209-093657-avant-0047/bon-db.dump` (68 tables).
- Migration 0047_partage_documents appliquée (apply.py, conteneur éphémère) :
  RLS active, aucun accès authenticated, bon_worker en écriture ; documents (21) intacts.
- Worker : image `ghcr.io/kervizic/bon-kerlam-worker:0.1.0-beta.40-partage` (commit 5f6cb62,
  construite par archive sur l'entrée standard, rien écrit sur l'hôte), étiquetée
  `0.1.0-beta.38` (lue par la pile) ; ancienne image gardée en `0.1.0-beta.38-avant-0047`.
  Redémarré seul à 9 h 38 (sain), aucune signature en cours, KER-03016 inchangée.
- /react/ : `20261209-093933` (70 fichiers, dont partage.html).
- Vérifié sur les SPÉCIMEN du compte de Manu (partages de test n° 1 et 2, jetons jamais
  affichés) : ouverture sans session 200 (noindex, no-store), recto / verso / PDF 200,
  CACES non coché 404, arrêt 410, expiration forcée 410. UN mail de test vers
  manu@kervizic.fr (bon@kerlam.fr, Cc contact@kerlam.fr). Aucun partage actif à la fin.
- Retours arrière :
  - site : `ln -sfn /opt/bon-kerlam/react-releases/20261209-085856 /opt/bon-kerlam/react`
  - worker : `docker tag ghcr.io/kervizic/bon-kerlam-worker:0.1.0-beta.38-avant-0047 ghcr.io/kervizic/bon-kerlam-worker:0.1.0-beta.38 && cd /opt/bon-kerlam/deploy && docker compose up -d --no-deps worker`
    (Vérifié le 10/12/2026 : cette image n'existe plus sur le serveur, ce retour arrière du worker n'est plus possible ; retour possible : voir la dernière section.)
  - base : `supabase/down/0047_down.sql` (psql dans bon-db) ; dernier recours : pg_restore de la sauvegarde.

## Retouches icônes / partage / panneaux du bas (09/12/2026, 10 h 11)

- Commit 030d774. Dossier `/opt/bon-kerlam/react-releases/20261209-101055/` (70 fichiers,
  empreintes OK, sans fichiers parasites), lien basculé. Base, worker, nginx non touchés.
- Retour arrière : `ln -sfn /opt/bon-kerlam/react-releases/20261209-093933 /opt/bon-kerlam/react`

## Adresse, civilité, nom officiel (09/12/2026, 10 h 36 - 10 h 40)

- Accord de Manu (adresse « 2 rue des Plantes », civilité « Mets-le pour tout le monde »).
- Sauvegarde : `/opt/bon-kerlam/backups/20261209-103623-avant-0048/bon-db.dump` (70 tables).
- 0048_civilite_chauffeur : colonne `civilite` (avant : absente, 7 fiches ; après : 7 fiches
  « M. »), en fin de vue api.chauffeurs ; API rechargée (cache de schéma relu).
- Worker : `0.1.0-beta.41-civilite` (commit 0e8958f), étiqueté `0.1.0-beta.38` ; ancienne
  image gardée en `0.1.0-beta.38-avant-0048`. Sain, signature inchangée, aucun mail.
- /react/ : `20261209-103816`. Vérifié : nom officiel « M. Emmanuel » (la fiche de Manu
  ne contient que « Emmanuel »), adresse « 2 rue des Plantes, 77410 Villevaudé »,
  partage arrêté = « Lien expiré » (410), jeton jamais créé = « Lien inconnu » (404).
  Partage de test n° 4 arrêté ; le partage n° 3 (créé par Manu à 9 h 58) n'a pas été touché.
- Retours arrière :
  - site : `ln -sfn /opt/bon-kerlam/react-releases/20261209-101055 /opt/bon-kerlam/react`
  - worker : `docker tag ghcr.io/kervizic/bon-kerlam-worker:0.1.0-beta.38-avant-0048 ghcr.io/kervizic/bon-kerlam-worker:0.1.0-beta.38 && cd /opt/bon-kerlam/deploy && docker compose up -d --no-deps worker`
    (Vérifié le 10/12/2026 : cette image n'existe plus sur le serveur, ce retour arrière du worker n'est plus possible ; retour possible : voir la dernière section.)
  - base : `supabase/down/0048_down.sql` ; dernier recours : pg_restore de la sauvegarde.

## Uniformisation par briques partagées (09/12/2026, 11 h 38)

- Commit 57d9864. Dossier `/opt/bon-kerlam/react-releases/20261209-113832/` (68 fichiers,
  empreintes OK, sans fichiers parasites), lien basculé. Base, worker, nginx non touchés.
- Retour arrière : `ln -sfn /opt/bon-kerlam/react-releases/20261209-103816 /opt/bon-kerlam/react`

## Lot 09/12/2026 midi (annulation, poubelle, documents, noms, recherche)

- Sauvegarde avant écriture : `/opt/bon-kerlam/backups/20261209-121944-avant-lot-midi/`
  (`bon-db.dump`, `categories-avant.txt`, `fiches-avant.txt`). Pas de migration (0049 inutile :
  `annulation_categorie` est un texte libre sans contrainte).
- Données : catégorie d'annulation mise à NULL sur 4 lettres (KER-03000, 03001, 03011, 03015 ;
  `updated_at` conservé, trigger `trg_touch` coupé puis rétabli dans la transaction) ;
  6 fiches renommées « NOM Prénom » ; 10 vignettes `.thumb.jpg` ajoutées pour les PDF existants
  (aucun original modifié).
- Interface : commit 9293564, dossier `/opt/bon-kerlam/react-releases/20261209-122548/`
  (empreintes OK), lien basculé, /react/ et /react/partage.html en 200.
- Retours arrière :
  - interface : `ln -sfn /opt/bon-kerlam/react-releases/20261209-113832 /opt/bon-kerlam/react` ;
  - catégories : UPDATE par id depuis `categories-avant.txt` ;
  - noms : UPDATE par id depuis `fiches-avant.txt` ;
  - vignettes : suppression des 10 chemins `*.thumb.jpg` listés au rattrapage ;
  - en dernier recours : `pg_restore` de `bon-db.dump`.

## Liste en interrupteurs (partie A, 09/12/2026, 12 h 57)

- Commit c5adde9, dossier `/opt/bon-kerlam/react-releases/20261209-125741/` (empreintes OK), lien basculé.
  Interface seule. Retour : `ln -sfn /opt/bon-kerlam/react-releases/20261209-122548 /opt/bon-kerlam/react`

## Uniformisation visible (partie B, 09/12/2026, 13 h 52)

- Commit c90324a, dossier `/opt/bon-kerlam/react-releases/20261209-135220/` (empreintes OK), lien basculé,
  /react/ et /react/partage.html en 200. Interface seule (ni base, ni worker, ni migration).
- Retour : `ln -sfn /opt/bon-kerlam/react-releases/20261209-125741 /opt/bon-kerlam/react` (garde la partie A),
  ou `…/20261209-122548` (avant les deux parties).

## Bascule : React à la racine de bon.kerlam.fr (09/12/2026, 14 h 36 - 14 h 50)

- Accord de Manu (« 1 de suite 2 non vas y drop l'ancienne ! », colonnes « Drop le »).
- Sauvegardes `/opt/bon-kerlam/backups/20261209-142113-bascule/` : bon-db.dump, bon-db-avant-0049.dump,
  documents-numero.csv (16 numéros), front.tgz (75 fichiers), front-anciens.tgz, nginx-bon.kerlam.fr.
- Appli : `react-releases/20261209-143749` (version 1.0.0, noms de stockage définitifs, manifeste
  de la bêta), servie à la racine ; `/react/…` en 301 vers `/…` ; /assets/config.js depuis
  `/opt/bon-kerlam/runtime/` ; pages publiques dans `/opt/bon-kerlam/pages-publiques/`.
  Vhost : deploy/nginx/bon.kerlam.fr.conf (certificats repris), nginx -t puis reload.
- Ancien front `/opt/bon-kerlam/front` supprimé après archive (front.old / prebeta / rollback
  laissés en place, jamais servis, archivés).
- Worker `0.1.0-beta.42-bascule` (lien de partage à la racine), étiqueté `0.1.0-beta.38` ;
  ancienne image `0.1.0-beta.38-avant-bascule`. Sain. Aucune signature en cours, KER-03016 inchangée.
- Migration 0049_suppression_colonnes (documents_chauffeur.numero, lettres_voiture.annulation_categorie).
- Retours arrière :
  - interface + nginx : `cp /opt/bon-kerlam/backups/20261209-142113-bascule/nginx-bon.kerlam.fr /etc/nginx/sites-available/bon.kerlam.fr && tar -xzf /opt/bon-kerlam/backups/20261209-142113-bascule/front.tgz -C /opt/bon-kerlam && ln -sfn /opt/bon-kerlam/react-releases/20261209-135220 /opt/bon-kerlam/react && nginx -t && systemctl reload nginx`
  - worker : `docker tag ghcr.io/kervizic/bon-kerlam-worker:0.1.0-beta.38-avant-bascule ghcr.io/kervizic/bon-kerlam-worker:0.1.0-beta.38 && cd /opt/bon-kerlam/deploy && docker compose up -d --no-deps worker`
    (Vérifié le 10/12/2026 : cette image n'existe plus sur le serveur, ce retour arrière du worker n'est plus possible ; retour possible : voir la dernière section.)
  - base : `supabase/down/0049_down.sql` (psql dans bon-db), puis numéros depuis documents-numero.csv ; dernier recours pg_restore de bon-db-avant-0049.dump.

## Barre de la Liste cliquable (09/12/2026, 14 h 53)

- Commit d1a1d3b, dossier `/opt/bon-kerlam/react-releases/20261209-145344/` (empreintes OK), lien basculé.
  Interface seule. Retour : `ln -sfn /opt/bon-kerlam/react-releases/20261209-143749 /opt/bon-kerlam/react`

## Ouverture sur Bon, tours sans « Aller » (09/12/2026, 15 h 19)

- Commit f0e2a66, dossier `/opt/bon-kerlam/react-releases/20261209-151901/` (empreintes OK), lien basculé.
  Interface seule. Retour : `ln -sfn /opt/bon-kerlam/react-releases/20261209-145344 /opt/bon-kerlam/react`

## Corrections iPhone : chargement, dernière vue, contours, clavier (09/12/2026, 16 h 13)

- Commit e594471, dossier `/opt/bon-kerlam/react-releases/20261209-161342/` (empreintes OK), lien basculé.
  Interface seule. Retour : `ln -sfn /opt/bon-kerlam/react-releases/20261209-151901 /opt/bon-kerlam/react`

## Correctif Face ID et reconnexions (09/12/2026, 16 h 54)

- Commit e133e4d, dossier `/opt/bon-kerlam/react-releases/20261209-165427/` (empreintes OK), lien basculé.
  Interface seule. Retour : `ln -sfn /opt/bon-kerlam/react-releases/20261209-161342 /opt/bon-kerlam/react`
- À décider (nginx, non fait) : servir à `/react/sw.js` un service worker de désinstallation pour
  l'ancienne installation de test (voir DECISIONS.md).

## Tours et listes de choix, migration 0050 (09/12/2026, 17 h 29)

- Sauvegardes : `/opt/bon-kerlam/backups/20261209-171322-avant-0050/` (bon-db.dump, bon-db-frais.dump juste avant 0050).
- 0050_usages_habituels (additive) : fonction api.usages_habituels, compteurs seulement ; essai à
  blanc et test de droits (chauffeur sans rôle bureau : sa demande pour un collègue est ignorée,
  5 colonnes de compteurs, aucune lettre du collègue visible ; anonyme : refusé).
- Interface : commit ffd9327, `/opt/bon-kerlam/react-releases/20261209-172950/`, lien basculé ;
  /LICENSES-THIRD-PARTY.txt en 200 text/plain (sans changement nginx).
- Retours arrière :
  - interface : `ln -sfn /opt/bon-kerlam/react-releases/20261209-165427 /opt/bon-kerlam/react`
  - base : `supabase/down/0050_down.sql` (psql dans bon-db) ; dernier recours : pg_restore de bon-db-frais.dump.

## Retour chargé en action texte, récapitulatif sans « Aller » (09/12/2026, 17 h 54)

- Commit 81e9820, `/opt/bon-kerlam/react-releases/20261209-175417/`, lien basculé. Interface seule ;
  worker (donc PDF) inchangé : aucune différence dans worker/ depuis l'image en service.
- Retour : `ln -sfn /opt/bon-kerlam/react-releases/20261209-172950 /opt/bon-kerlam/react`

## Mission urgente iPhone (09/12/2026, 18 h 27 et 18 h 56)

- A + B (panneaux à formulaire, signature) : commit 9bb34f7, `react-releases/20261209-182706`.
- C + E (reprises sur lettre neuve, comptes exclus des statistiques) : commits deae179 / c84c34c,
  `react-releases/20261209-185655` ; migration 0051_exclu_statistiques (sauvegarde
  `/opt/bon-kerlam/backups/20261209-183702-avant-0051/`). Worker et PDF inchangés.
- Retours arrière :
  - interface : `ln -sfn /opt/bon-kerlam/react-releases/20261209-182706 /opt/bon-kerlam/react` (garde A+B),
    `…/20261209-175417` (avant la mission) ;
  - base : `supabase/down/0051_down.sql` ; dernier recours : pg_restore de la sauvegarde.

## Position à la prise de photo (09/12/2026, 20 h 53)

- Commit 0126e8d, `/opt/bon-kerlam/react-releases/20261209-205336/`, lien basculé. Interface seule.
- Retour : `ln -sfn /opt/bon-kerlam/react-releases/20261209-185655 /opt/bon-kerlam/react`

## Panneaux au-dessus du menu, retour chargé v2 (09/12/2026, 21 h 12)

- Commit 968a14a, `/opt/bon-kerlam/react-releases/20261209-211243/`, lien basculé. Interface seule.
- Retour : `ln -sfn /opt/bon-kerlam/react-releases/20261209-205336 /opt/bon-kerlam/react` (garde la position photo).

## Barre de menu nette sous un panneau (09/12/2026, 22 h 16)

- Commit 3af9360, `/opt/bon-kerlam/react-releases/20261209-221604/`, lien basculé. Interface seule.
- Retour : `ln -sfn /opt/bon-kerlam/react-releases/20261209-211243 /opt/bon-kerlam/react`

## Barre de menu cliquable sous un panneau (09/12/2026, 22 h 37)

- Commit 6d31907, `/opt/bon-kerlam/react-releases/20261209-223654/`, lien basculé. Interface seule.
- Retour : `ln -sfn /opt/bon-kerlam/react-releases/20261209-221604 /opt/bon-kerlam/react`

## PDF de la lettre de voiture, maquette v12 (10/12/2026, 9 h 00)

- Validation de Manu (10/12/2026) : « ok bien vu. ce model me va . Met le en place ».
- Worker : image `ghcr.io/kervizic/bon-kerlam-worker:0.1.0-beta.43-pdf-v12` (commit fa56cfb), aussi
  étiquetée `0.1.0-beta.38` ; ancienne image conservée en `0.1.0-beta.38-avant-pdf-v12`
  (sha256:83492af9bebd). Redémarré seul, sain. Aucune migration, interface inchangée.
- Sauvegarde : `/opt/bon-kerlam/backups/20261210-085949-pdf-v12/` (cache PDF d'avant, compose,
  image d'avant, RETOUR-ARRIERE.txt).
- Contrôles : KER-03016 (envoyée, document 80) inchangée (même empreinte, cache non touché) ;
  aucune lettre signée re-rendue ; PDF de contrôle KER-03022 (compte n°1, non signée) regardé.
- Retour : `docker tag ghcr.io/kervizic/bon-kerlam-worker:0.1.0-beta.38-avant-pdf-v12 ghcr.io/kervizic/bon-kerlam-worker:0.1.0-beta.38 && cd /opt/bon-kerlam/deploy && docker compose up -d --no-deps worker`

## Signature plein écran, lieux du nouveau tour (10/12/2026, 9 h 41)

- Commit a21f031, `/opt/bon-kerlam/react-releases/20261210-094123/`, lien basculé. Interface seule.
- Retour : `ln -sfn /opt/bon-kerlam/react-releases/20261209-223654 /opt/bon-kerlam/react`

## Signer à une action, filtre des états (10/12/2026, 11 h 22)

- Commit db49072, `/opt/bon-kerlam/react-releases/20261210-112206/`, lien basculé. Interface seule.
- Retour : `ln -sfn /opt/bon-kerlam/react-releases/20261210-094123 /opt/bon-kerlam/react`

## Documents d'entreprise et de clients : migration 0052 et interface (10/12/2026, 11 h 48)

- Accord de Manu : « ne met pas les vieux doc. vas y go ». Tests SQL de la 0052 verts en CI ;
  suite complète de la branche documents verte (Vitest 404, Playwright 795).
- Sauvegarde : `/opt/bon-kerlam/backups/20261210-114756-avant-0052/` (bon-db.dump 1,15 Mo,
  liste des objets 1 173 lignes, comptes avant, script inverse, RETOUR-ARRIERE.txt).
- 0052_documents_partages appliquée (sha 83affb0a24ea, identique au fichier validé par la CI),
  `apply.py --apply --no-backup` dans un conteneur éphémère de l'image worker, fichiers par tar.
  Vérifié : tables, vues, RLS, règles storage, bucket privé ; essai des droits annulé (chauffeur :
  lecture seule ; bureau : écriture) ; comptes inchangés (31 lettres, 47 tours, 60 lignes,
  30 documents chauffeur, 32 clients), KER-03016 même empreinte.
- Interface : commit f28396c, `/opt/bon-kerlam/react-releases/20261210-114931/`, lien basculé.
- Dépôt des documents : NON fait (connexion du compte de Manu impossible sans mail ni secret) ;
  Manu les dépose depuis l'écran Documents du bureau.
- Retours arrière :
  - base : `docker exec -i bon-db psql -U postgres -d postgres -v ON_ERROR_STOP=1 < /opt/bon-kerlam/backups/20261210-114756-avant-0052/0052_down.sql` ;
  - interface : `ln -sfn /opt/bon-kerlam/react-releases/20261210-112206 /opt/bon-kerlam/react`.

## Menu du bureau : Lettres, Clients, Entreprise, Réglages (10/12/2026, 13 h 15)

- Commits 0d403a0 et dbcdece, `/opt/bon-kerlam/react-releases/20261210-131531/`, lien basculé.
  Interface seule (aucune migration, aucune écriture en base).
- Retour : `ln -sfn /opt/bon-kerlam/react-releases/20261210-114931 /opt/bon-kerlam/react`

## Documents (0053, client du bon, Partages, partage de tout, vignettes PDF) et « Télécharger » (10/12/2026, 14 h 43)

- Accords de Manu : 0053 (« 1 oui je pensais qu'on avait deja validé! ») ; partage de tous les
  documents et vignettes PDF (« go », 10/12/2026). CI : tests SQL, worker, pile réelle verts ;
  front : 777 tests verts, 3 tests de glisser du projet iPhone en échec sur le WebKit Linux de la
  CI seulement (verts en local sur WebKit macOS).
- Sauvegarde : `/opt/bon-kerlam/backups/20261210-140336-0053-partage-vignettes/` (base.dump
  vérifié par pg_restore -l, comptes avant, objets avant / après, image worker d'avant,
  RETOUR-ARRIERE.txt).
- Base : migration `0053_documents_partages_chauffeur` (empreinte 2b064f2b4202). Contrôles par
  rôle simulé : chauffeur A 10 documents dont sa propre attestation, chauffeur B 9 (aucune
  attestation d'un autre), bureau 12, sans session 0 ; mêmes résultats sur fichiers et stockage.
  Comptes inchangés : 33 lettres, 49 tours, 32 clients, 12 documents partagés, 14 fichiers.
- Worker : image `ghcr.io/kervizic/bon-kerlam-worker:0.1.0-beta.44-partage` (commit 675b1e1),
  aussi étiquetée `0.1.0-beta.38` ; ancienne image en `0.1.0-beta.38-avant-partage`. Sain.
- Stockage : 14 vignettes `.thumb.jpg` ajoutées dans `documents-entreprise` (rattrapage des PDF
  déposés le matin), aucun original modifié ni supprimé ; liste : `vignettes-ecrites.txt`.
- Interface : commit 42934a1, `/opt/bon-kerlam/react-releases/20261210-144332/`, lien basculé.
- Retours :
  - base : `docker exec -i bon-db psql -U postgres -d postgres -v ON_ERROR_STOP=1 < supabase/down/0053_down.sql`
  - worker : `docker tag ghcr.io/kervizic/bon-kerlam-worker:0.1.0-beta.38-avant-partage ghcr.io/kervizic/bon-kerlam-worker:0.1.0-beta.38 && cd /opt/bon-kerlam/deploy && docker compose up -d --no-deps worker`
  - interface : `ln -sfn /opt/bon-kerlam/react-releases/20261210-131531 /opt/bon-kerlam/react`

## Vue chauffeur : seulement sa propre attestation (10/12/2026, 15 h 26)

- Commit ce01f3e, `/opt/bon-kerlam/react-releases/20261210-152601/`, lien basculé. Interface seule.
- Retour : `ln -sfn /opt/bon-kerlam/react-releases/20261210-144332 /opt/bon-kerlam/react`

## Bureau en cartes, « Ajouter … », « Ajouter une personne », migration 0054 (10/12/2026, 15 h 59)

- Accord de Manu pour 0054 (« ok »). Sauvegarde : `/opt/bon-kerlam/backups/20261210-152621-0054-utilisateurs-roles/`
  (base.dump vérifié, comptes avant, RETOUR-ARRIERE.txt).
- Base : `0054_utilisateurs_roles` (empreinte ff9e449eb312). Contrôles : bureau lit 8 comptes, 8 avec
  rôles ; un chauffeur ne lit que sa ligne ; 33 lettres, 49 tours, 32 clients, 8 comptes inchangés.
- Interface : commit 5b051b9, `/opt/bon-kerlam/react-releases/20261210-155945/`, lien basculé.
  CI : 794 tests verts ; échecs seulement sur les tests de glisser du projet iPhone dans le WebKit
  Linux de la CI (verts en local sur WebKit macOS, 199/199).
- Retours :
  - base : `docker exec -i bon-db psql -U postgres -d postgres -v ON_ERROR_STOP=1 < supabase/down/0054_down.sql`
  - interface : `ln -sfn /opt/bon-kerlam/react-releases/20261210-152601 /opt/bon-kerlam/react`

## Essai du nouveau scanner, derrière un interrupteur (10/12/2026, 16 h 59)

- Commit 39e3044, `/opt/bon-kerlam/react-releases/20261210-165941/`, lien basculé. Interface seule ;
  dépendance ajoutée : scanic 1.8.0 (MIT, version figée). Interrupteur éteint par défaut.
- CI : 825 tests verts ; échecs seulement sur les 3 tests de glisser du projet iPhone (WebKit
  Linux de la CI), verts en local (207/207).
- Retour : `ln -sfn /opt/bon-kerlam/react-releases/20261210-155945 /opt/bon-kerlam/react`

## Essai du scanner : toutes les entrées par l'écran de l'essai (10/12/2026, soir)

- Manu : « remplacé me revoie sur l'apapreil photo ». Interrupteur allumé : recto, verso, Remplacer,
  documents d'une fiche chauffeur et documents partagés (entreprise, fiche client) ouvrent l'écran
  de prise de vue de l'essai ; « Photothèque » (images) et « Fichiers » (PDF) toujours visibles.
- Commit afaf506, `/opt/bon-kerlam/react-releases/20261210-174855/`, lien basculé. CI : 853 verts ; échecs seulement sur les 3 tests de glisser iPhone (WebKit Linux).
- Retour : `ln -sfn /opt/bon-kerlam/react-releases/20261210-165941 /opt/bon-kerlam/react`

## Scanner essai : cartes plastifiées (10/12/2026, 19 h 44)

- Commit 5d21400, `/opt/bon-kerlam/react-releases/20261210-194414/`, lien basculé. Interface seule,
  derrière l'interrupteur « Nouveau scanner (essai) ». Mesure : 8/48 -> 44/48 cartes fabriquées
  détectées à 3 % près. Écran de cadrage 95 -> 101 Ko (41 Ko gzip) ; démarrage et précache
  inchangés (3,87 Mo).
- CI (après relance des jobs en échec) : 857 verts ; restent les tests de glisser iPhone connus.
- Retour : `ln -sfn /opt/bon-kerlam/react-releases/20261210-174855 /opt/bon-kerlam/react`

## Scanner essai : icônes seules, croix discrète (10/12/2026, soir)

- Retour (écrit avant la bascule) : `ln -sfn /opt/bon-kerlam/react-releases/20261210-194414 /opt/bon-kerlam/react`
- Commit 9a409a0, `/opt/bon-kerlam/react-releases/20261210-202619/`, lien basculé, version.json du 10/12 19:03 UTC. Interface seule, écrans de l'essai seulement. CI : 865 verts ; échecs
  seulement sur les 3 tests de glisser iPhone connus (WebKit Linux).

## Scanner de documents pour tous, cadrage en icônes (10/12/2026, soir)

- Retour (écrit avant la bascule) : `ln -sfn /opt/bon-kerlam/react-releases/20261210-202619 /opt/bon-kerlam/react`
- Commit ddb132e (interface) + correctif de test, `/opt/bon-kerlam/react-releases/20261210-223303/`, lien basculé, version.json du 10/12 21:06 UTC. CI : 864 verts ; échecs seulement sur les tests de
  glisser iPhone connus ; 1 test instable (cadrages enchaînés) corrigé dans le test.

## Scanner : format imposé par le type de document (10/12/2026, nuit)

- Retour (écrit avant la bascule) : `ln -sfn /opt/bon-kerlam/react-releases/20261210-223303 /opt/bon-kerlam/react`
- Commit 1b940c7, `/opt/bon-kerlam/react-releases/20261210-235114/`, lien basculé, version.json du 10/12 22:38 UTC. Démarrage et précache inchangés (3,87 Mo). CI (après relance des jobs en échec) : 876 verts ; échecs seulement sur les 4 tests iPhone instables connus (glisser, signature, poignée, ligne glissée).

## Photo d'origine en sauvegarde, migration 0055 (11/12/2026)

- Accord de Manu pour 0055 (« Oui », 11/12 à 0 h 15). Sauvegarde : `/opt/bon-kerlam/backups/20261211-081644-0055-documents-originaux/`
  (base.dump vérifié, comptes avant, RETOUR-ARRIERE.txt, copie de 0055_down.sql).
- Retours (écrits avant l'application) :
  - base : `docker exec -i bon-db psql -U postgres -d postgres -v ON_ERROR_STOP=1 < /opt/bon-kerlam/backups/20261211-081644-0055-documents-originaux/0055_down.sql`
  - interface (écrit avant la bascule) : `ln -sfn /opt/bon-kerlam/react-releases/20261210-235114 /opt/bon-kerlam/react`
- Base : `0055_documents_originaux` appliquée (empreinte b1092569e74a). Contrôles par rôles simulés
  (transaction annulée) : chauffeur 0 original visible, dépôt accepté pour sa face, refusé pour celle
  d'un autre ; bureau sans admin 0 visible, refusé sur une face chauffeur ; anon 0 visible, aucun accès
  au schéma bon. 33 lettres, 49 tours, 32 clients, 8 comptes, 28 documents, 12 documents partagés,
  14 fichiers, 133 objets : inchangés.
- Interface : commit ab33859 (+ correctifs de test), `/opt/bon-kerlam/react-releases/20261211-093657/`,
  lien basculé, version.json du 11/12 07:33 UTC. Démarrage inchangé (814 Ko), précache 3,87 Mo.
  CI (après relance des jobs en échec) : 890 verts ; échecs seulement sur les tests iPhone instables
  connus (poignée, ligne glissée, signature, glisser).
- Production, sans dépôt : dépôt anon refusé (403, règle de sécurité), liste anon vide, 0 original.

## Règle des bons, migration 0056 (11/12/2026, soir)

- Accord de Manu (« Oui go », 11/12) pour appliquer 0056, publier, annuler le bon sans numéro du 17/11.
  Sauvegarde : `/opt/bon-kerlam/backups/20261211-200539-0056-regle-bon-ouvert/` (base.dump vérifié, état des bons en cours, 0056_down.sql, RETOUR-ARRIERE.txt).
- Retours (écrits avant d'agir) :
  - interface : `ln -sfn /opt/bon-kerlam/react-releases/20261211-093657 /opt/bon-kerlam/react`
  - base : `docker exec -i bon-db psql -U postgres -d postgres -v ON_ERROR_STOP=1 < /opt/bon-kerlam/backups/20261211-200539-0056-regle-bon-ouvert/0056_down.sql`
  - bon id 12 (si annulé) : `UPDATE bon.lettres_voiture SET statut = 'en_cours', annulation_motif = NULL, annulee_at = NULL, annulee_par = NULL WHERE id = 12 AND statut = 'annulee';`
- Bon id 12 (sans numéro, 17/11, sans tour, ni signature ni envoi ni PDF, seul de ce type) : annulé par
  api.lv_supprimer au nom du compte admin, motif « Bon antérieur à la numérotation, annulé à la demande
  de Manu le 11/12/2026 » ; rien supprimé.
- Base : `0056_regle_bon_ouvert` appliquée (empreinte 468cda85e42c). Contrôles par rôles simulés
  (transaction annulée) : Manu ouvre KER-03025, Allan KER-03020, Guillaume KER-03021 ; aucune lettre ni
  tour créé ; Valider sur KER-03020 refusé (« Client obligatoire pour valider le bon »). Comptes
  (36 lettres, 53 tours, 32 clients, 28 documents, 12 documents partagés, 8 comptes) inchangés, seul
  changement : 1 bon passé de « en cours » à « annulé ».
- Interface : commit 0621b0a (CI 906 verts, 3 échecs iPhone connus), `/opt/bon-kerlam/react-releases/20261211-200650/`,
  lien basculé, version.json du 11/12 19:06 UTC, / et /partage.html en 200.

## Démarrage sur réseau faible, configuration hors réseau (13/12/2026)

- Accord de Manu : « Go pour les 2 » (appli, puis compression du serveur).
- Retour interface (écrit avant la bascule) : `ln -sfn /opt/bon-kerlam/react-releases/20261211-200650 /opt/bon-kerlam/react`
- Commit a9324d4 (CI 921 verts, 3 échecs iPhone connus), `/opt/bon-kerlam/react-releases/20261213-095515/`, lien
  basculé, version.json du 13/12 08:30 UTC. Précache 3,89 Mo, démarrage 815 Ko.
- Rejoué en ligne (Pixel 7 simulé, sans compte) : configuration muette en première visite : écran de
  démarrage à 1,1 s, « réseau lent » et « Réessayer » à 7 s, rien d'effacé ; appli installée et
  configuration muette : ouverte en 0,4 s ; hors ligne : ouverte en 0,4 s, plus de « Configuration
  indisponible », caches identiques.

## Compression nginx (13/12/2026)

- Fichier : `/etc/nginx/nginx.conf` (nginx de l'hôte, bloc http, commun à tous les sites ; non suivi dans le dépôt).
  Sauvegarde : `/etc/nginx/nginx.conf.bak-gzip-20261213-095644`.
- Retour (écrit avant) : `cp -p /etc/nginx/nginx.conf.bak-gzip-20261213-095644 /etc/nginx/nginx.conf && nginx -t && systemctl reload nginx`
- Modifié : `gzip_vary on`, `gzip_min_length 1024`, `gzip_types text/css application/javascript text/javascript
  image/svg+xml application/manifest+json` (pas de JSON : l'API api.kerlam.fr reste non compressée). `nginx -t` OK,
  reload (pas de restart).
- Contrôles : JS, CSS, SVG, sw.js compressés (Vary: Accept-Encoding) ; version.json, images, police, API inchangés ;
  bon.kerlam.fr, /partage.html, kerlam.fr 200, sign.kerlam.fr et kervic.fr 302 (comme avant). Copie hors réseau :
  4 062 927 -> 1 560 164 octets transférés (82 fichiers). Installation et ouverture hors ligne rejouées après : OK.
- Effet de bord : réglage commun à tous les sites du serveur ; leurs JS, CSS et SVG sont désormais compressés aussi.

## iPhone en mode avion : plus de chargement sans fin (13/12/2026, après-midi)

- Retour interface (écrit avant la bascule) : `ln -sfn /opt/bon-kerlam/react-releases/20261213-095515 /opt/bon-kerlam/react`
- Commit 0c5c2a3 (CI 935 verts, 3 échecs iPhone connus), `/opt/bon-kerlam/react-releases/20261213-121133/`, lien
  basculé, version.json du 13/12 10:43 UTC. Précache 3,89 Mo, démarrage 816 Ko.
- Rejoué en ligne (Chromium, profil Pixel 7, session factice, appels à l'API coupés) : téléphone connu,
  jeton expiré : onglet Bon en 5 s ; rien de connu : « Pas de réseau » en 4 s. WebKit en ligne : non
  rejouable sans vrai compte (une partie des appels échappe au blocage de Playwright, le serveur refuse
  la session factice et déconnecte, ce qui est attendu) ; WebKit couvert par la CI (API simulée).
