# Décisions (front React web/)

## Scanner de documents : moteur maison conservé (Manu, 05/12/2026)

- Essai jscanify + OpenCV.js (@techstark/opencv-js 5.0.0-release.1) : morceau de 15,6 Mo (3,95 Mo gzip), plus de 5 s de chargement à la première ouverture, détection en échec dans l'appli sur l'image de test (initialisation du module Emscripten), et le paquet npm jscanify tire un module natif (`canvas`).
- Banc d'essai hors appli (11 images, dont 10 photos jscanify) : jscanify 10/11 bons contours, maison 7/11, 40 à 130 ms par image pour les deux.
- Décision : on garde le scanner maison porté de front/ (détection, 4 coins ajustables, « Pleine image », 3000 px de travail). Rien d'OpenCV ni de jscanify dans les dépendances, le bundle ou le service worker.

## CSP : styles en ligne autorisés au déploiement de /react/ (Manu, 05/12/2026)

motion (composants @fluid) pose des styles en ligne (`style=`). Décision : au
moment du déploiement de /react/, la CSP autorisera `style-src 'self'
'unsafe-inline'`, et seulement pour les styles. `script-src` reste verrouillé
(aucun script en ligne, aucun `unsafe-eval`). Aucun nginx n'est modifié avant le
déploiement. Voir DEPLOIEMENT.md.

## Tirets simples (Manu, 05/12/2026)

Les libellés repris de front/ qui contenaient un tiret cadratin utilisent un
tiret simple (guide d'installation, titre du récapitulatif de signature).

## Écrans chargés à la demande (Manu, 05/12/2026)

Chaque écran est un morceau de code chargé à la première visite (`React.lazy`,
état « Chargement de l'écran… »), comme les écrans hors session (connexion,
accès non autorisé), la signature, l'offre Face ID et les fiches rapides.
Code initial : 1 068,8 Ko (338,2 Ko gzip) avant, 825,5 Ko (267,3 Ko gzip)
après. Le reste est le socle (react-dom, motion requis par les composants
@fluid, react-router, TanStack Query) : on ne peut pas le découper sans
modifier les fichiers du registre.

## Tableau des écrans bureau : composition au lieu de DataTable @fluid (05/12/2026, à valider par Manu)

DataTable @fluid ajouterait 6 dépendances npm (`@tanstack/react-table`,
`@daypicker/react`, `@radix-ui/react-select`, `@radix-ui/react-switch`, `clsx`,
`tailwind-merge`) et réinstallerait une vingtaine de fichiers du registre déjà en
place. Consigne : pas de nouvelle dépendance sans accord. Le tableau est donc
composé (`components/app/entity-list.tsx`) : `<table>` sémantique, tri par en-tête
(`aria-sort`), recherche, menu d'actions @fluid (DropdownMenu + MenuItem), cartes
sous 900 px. Tout passe par ce seul composant : il pourra être remplacé par
DataTable si Manu accepte ses dépendances.

## Filigrane des photos selon leur origine (Manu, 05/12/2026, écart voulu avec front/)

- « Prendre une photo » (appareil, input capture) : date/heure et GPS de la photo
  (EXIF) s'ils existent, sinon l'horloge de l'appareil au moment de la prise et la
  géolocalisation du navigateur. La position est demandée sur ce geste seulement,
  avec l'explication « pour inscrire le lieu sur la photo ».
- « Importer » (galerie / fichier) : aucune donnée du navigateur (on peut importer
  plus tard, ailleurs) ; seulement la date (DateTimeOriginal) et le lieu contenus
  dans le fichier, sinon rien. Aucune demande de position.
- Sans GPS : rien n'est inscrit (« GPS indisponible » disparaît).
- Localisation refusée : fiche « Position non autorisée » (iPhone/Safari,
  Android/Chrome, ordinateur), une fois par session, sans bloquer la photo.
- Lecteur EXIF maison (`lib/logic/exif.ts`, sans dépendance). L'EXIF reste retiré
  du fichier envoyé (le canvas ne le recopie pas).
- La colonne `taken_at` (obligatoire) reçoit, pour un import sans date, l'heure de
  l'import ; elle n'est PAS inscrite sur la photo.

## Tableaux bureau sur DataTable @fluid (Manu, 05/12/2026 au soir : « passe sur fluid »)

Remplace la décision précédente (composition locale). `components/ui/data-table.tsx`
installé par le CLI shadcn sans retouche, avec ses dépendances du registre
(calendar, command-menu, context-menu, date-picker, select, switch, table).
Dépendances npm ajoutées : `@tanstack/react-table`, `@daypicker/react`,
`@radix-ui/react-select`, `@radix-ui/react-switch` (`clsx` et `tailwind-merge`
inutiles : `cn` couvre). Vérification `shadcn add @fluid/data-table --diff` :
41 fichiers du registre identiques ; seul `index.css` (notre thème) diffère.
Le CLI avait modifié `index.css` (variante `dark` par classe `.dark`, surfaces
`.dark`, couleur de sélection, `:root { scrollbar-width: none }`) : refusé, notre
thème reste ; les styles utiles au tableau sont dans `styles/fluid-datatable.css`.
La liste partagée garde son API : tableau DataTable à partir de 900 px (tri et
menu de colonne @fluid, sélection, menu de ligne), cartes en dessous. Libellés
internes du registre en anglais (« Sort ascending », « Actions »), comme le reste
du registre. Le morceau du tableau (377 Ko, 111 Ko gzip) n'est chargé que par les
écrans bureau.

## Sites terminés visibles côté bureau (Manu, 05/12/2026, écart voulu avec front/)

Onglets « Actifs / Terminés » sur l'écran Sites ; « Rouvrir le site » repasse le
statut à actif. Aucun changement serveur : `api.sites` (0022) expose tous les
statuts, la lecture est ouverte aux membres (`sites_select`, 0004) et la
modification au bureau (`sites_update`, 0018). Seul le client filtrait
`statut = actif` ; nouvelle lecture `listSitesTermines` (hors sites fusionnés).

## Documents des chauffeurs gérés par l'admin : en ligne seulement (accepté par Manu, 05/12/2026)

L'ajout, la modification et la suppression d'un document d'un chauffeur par
l'admin (fiche Chauffeur) passent par une opération directe, sans file hors
ligne.

## Photo importée sans date : heure de l'import en base (EN ATTENTE de confirmation de Manu)

La colonne `taken_at` (obligatoire) reçoit l'heure de l'import ; elle n'est
PAS inscrite sur la photo. À confirmer, sinon rendre la colonne facultative
côté serveur.

## Textes anglais du DataTable @fluid : inventaire et traitement (Manu, 05/12/2026)

Registre non modifié ; tout passe par notre adaptateur `components/app/entity-data-table.tsx`.

| Texte visible (data-table.tsx) | Rôle | Traitement |
|---|---|---|
| « Sort ascending / Sort descending / Clear sort » (l. 3766-3769) | menu de colonne | en-tête à nous : tri direct au clic, flèche d'état, infobulle « Trier par ordre croissant / décroissant » ; aria-sort posé par le tableau |
| « Freeze up to here / Unfreeze columns » (l. 3779) | figer des colonnes | fonction retirée (aucune colonne figée, menu de colonne supprimé) |
| « Move left / right », « Filter » (l. 3771-3776) | déplacer / filtrer une colonne | jamais activés (pas de réordonnancement ni de filtres) |
| « Select all N / Unselect all N », « Select / Unselect » (l. 4498, 4524) | infobulles des cases | cases à nous (Checkbox du registre), sans infobulle, « Tout sélectionner » / « Sélectionner la ligne » |
| « Row actions » (l. 8168) | nom du bouton ⋯ | remplacé par notre libellé « Actions » |
| « No results », « Clear filters » (l. 3286-3294) | état vide | jamais affiché : notre liste montre son propre état vide en français |
| « Search… », « Columns », pagination « rows / of / Rows per page / Previous / Next page », barre de sélection | outils non utilisés | non affichés (nous n'utilisons ni DataTableSearch, ni Columns, ni pagination, ni SelectionBar) |

Aucun texte anglais ne reste visible dans nos tableaux. Restent en anglais, seulement
pour lecteurs d'écran ou non utilisés : les `aria-label` internes des parties non
montées (pagination, filtres).

## Photo importée sans date : aucune date affichée (05/12/2026)

L'appli n'affiche la date d'une photo nulle part (visionneuse, vignettes, bureau) ;
seul le filigrane la porte, et il n'inscrit rien pour un import sans date. Le
champ `taken_at` (heure d'import) n'est donc jamais présenté comme heure de prise
de vue. Rien à changer côté base.

## Boutons : contour orange, plus d'orange plein (Manu, 06/12/2026)

Remplace « bouton principal orange plein ». Tout bouton principal (BrandButton :
Signer, Valider, Créer, connexion, création en tête de liste…) est en contour :
bord 2 px, texte et icône de la même couleur `--brand-outline`, fond de la
surface, léger fond orangé au survol (10 %) et à l'appui (14 %).
- Clair : `#A25001`, l'orange de la teinte charte le plus clair qui tient 4,5:1
  sur le fond réel du bouton (`--card` = #FFFFFF, 5,70:1), au survol (4,96:1)
  et à l'appui (≥ 4,5:1). #B95E06 (4,50:1 sur blanc) tombe sous 4,5:1 dès le
  survol orangé.
- Sombre : `#FD8008` tel quel, 5,96:1 sur `--card` = #262625.
- Désactivé : gris lisible (pas d'opacité). Secondaires : variante grise du
  registre, sans orange. Bouton de création : pleine largeur sous 900 px.

## Bascule Chauffeur / Bureau (Manu, 06/12/2026)

Un seul composant (`app/shell/mode-switch.tsx`, onglets @fluid en mode
`activeLabel`, comme la barre du bas) : espace actif = icône + texte côte à côte,
espace inactif = icône seule (nom accessible conservé), glissement animé,
prefers-reduced-motion respecté (MotionConfig `reducedMotion="user"`), onglets
de 44 px de haut. Mobile : dans l'en-tête, en haut à droite (à la place de
l'étiquette « Démo ») ; ordinateur : dans le menu de gauche. Retirée du menu
« Plus ». Visible seulement pour un compte qui a les deux espaces. La barre du
bas utilise déjà la même animation du registre.

## Démo retirée de la production (Manu, 06/12/2026 : « supprime la démo »)

- Rien de visible : plus d'étiquette « Démo », plus de « (démo) » à côté du nom,
  aucun bouton ni lien vers la démo.
- Le jeu de fausses données ne sert plus qu'aux tests automatiques et aux
  captures. Il s'active UNIQUEMENT :
  - dans le build de test `npx vite build --mode demo --outDir dist-demo`
    (lancé par Playwright, cf. playwright.config.ts), qui définit
    `import.meta.env.VITE_DEMO = "1"` ; on y ouvre ensuite `?demo=1` ;
  - dans Vitest (vitest.config.ts définit `VITE_DEMO = "1"`).
- Build de production (`npx vite build`, servi sous /react/) : `VITE_DEMO = ""`,
  donc `isDemoMode()` est toujours faux (`?demo=1` ignoré, écran de connexion
  sans session), et `demo-data.ts` est remplacé à la compilation par
  `demo-data.prod.ts` (module vide). Vérification : aucune donnée de démo dans
  `dist/` (e-mail démo, noms, « KER-03042 » introuvables), alors que
  `dist-demo/` les contient.

## Passe de lisibilité (Manu, 06/12/2026, captures iPhone en sombre)

### Bloc 1 - Lettre du jour : le tour se lit d'un coup d'œil

- Hiérarchie : « Tour n°X » (titre 18 px) > sections « Aller » et « Retour »
  (titres h4 16 px gras, icône orange) > libellés « Chargement » /
  « Déchargement » (15 px, graisse 600, couleur du texte, plus de gris) >
  lieux (16 px) > lignes d'articles.
- Itinéraire à rail : rond plein = chargement, épingle = déchargement, reliés
  par un trait pointillé (liste ordonnée « Itinéraire de l'aller / du retour »).
- Le retour est un panneau teinté (`bg-muted`) qui contient SES lieux
  (Chargement = l'ancien déchargement, Déchargement = l'ancien chargement, en
  lecture) et SES lignes : il ne se confond plus avec l'aller.
- Icônes : « Inverser » a désormais un libellé visible, posé sur la ligne
  « Aller » (une flèche double isolée était ambiguë) ; l'itinéraire garde
  l'icône de navigation (convention des apps de cartes) collée au champ, avec
  un nom accessible explicite (« Itinéraire vers le lieu de chargement ») et
  une infobulle ; le retour se supprime par une corbeille (plus une croix, qui
  se lisait « fermer »).
- « Repris du dernier chargement à … » s'affiche sous LA ligne reprise, avec
  une icône d'historique, au lieu d'une note flottante sous la liste.
- En-tête de la lettre : les libellés de tous les champs (`FormField`) passent
  en couleur du texte, graisse 550 (au lieu du gris 400). Rien retiré.
- Contrastes mesurés (WCAG) : libellés `--foreground` 14,16:1 clair / 13,30:1
  sombre ; texte secondaire `--muted-foreground` 7,00:1 sur blanc, 7,48:1 sur
  carte sombre ; icônes `--brand-text` 6,26:1 / 7,17:1.
- Bordures des champs : `--border` ne tenait que 1,40:1 (clair) et 1,33:1
  (sombre). Nouveau jeton `--field-border` pour les champs saisissables :
  #858279 en clair (3,84:1 sur blanc, 3,49:1 sur le fond, 3,22:1 sur muted),
  #807e79 en sombre (3,74:1 sur carte, 3,35:1 sur popover, 3,21:1 sur muted,
  4,25:1 sur le fond). `--border` reste pour les cartes et séparateurs.

### Bloc 4 - Hauteur uniforme de 48 px (mobile ET ordinateur)

- Champs natifs (select, date, heure, saisie) : `nativeControlClass` passe de
  `h-9` à `h-12`.
- Composants du registre (36 px, `sizeClasses.control`) relevés par CSS hors
  couche dans `brand.css`, sans modifier le registre : Button (texte `h-9` -> 48,
  icône seule `w-9` -> 48 × 48), Input, cadre du Combobox, onglets (barre du
  bas, bascule, filtres). Boutons `size="compact"` de notre code repassés en
  taille normale. Aide ⓘ : icône inchangée, zone tactile 48 × 48 par
  pseudo-élément. Cartes de liste mobiles : au moins 48 px.
- Exclusions volontaires : tout ce qui est dans un `<table>` (hauteur des
  lignes du tableau inchangée), lignes de menus et de listes déroulantes.
- Contrôle automatique : `tests/e2e/hauteurs.spec.ts` mesure chaque contrôle
  visible des 20 écrans principaux (ordinateur 1440 px et mobile 360 px) et
  vérifie l'absence de débordement horizontal à 360 px.
- Registre : aucun composant UTILISÉ ne reste sous 48 px. Ne peuvent pas
  l'atteindre sans modifier le registre (non utilisés ou hors périmètre) : les
  lignes d'options des menus / Select / Combobox (36 px, partagent le jeton
  `control` avec leur déclencheur), les contrôles internes du DataTable, le
  DatePicker @fluid (non utilisé : dates et heures natives), Checkbox / Radio /
  Switch (cases de 16-20 px, cliquables par leur libellé de 48 px).

### Bloc 2 - Fiche de choix d'un lieu

- Pré-remplissage iOS (« Préremplir le contact », adresse du domicile) : Safari
  le déclenche sur les champs dont le nom, le libellé ou l'indication contient
  « adresse ». Le champ devient une RECHERCHE : `type="search"`,
  `inputMode="search"`, `enterKeyHint="search"`, `name="kerlam-lieu-q"`,
  `autoComplete="off"`, `autoCorrect="off"`, `spellCheck=false`, ignoré des
  gestionnaires de mots de passe ; libellé « Rechercher un lieu », indication
  « Site, chantier, rue, ville… » (plus le mot « adresse »).
- Titre : « Chargement - tour n°2 » / « Déchargement - tour n°2 », sous-titre
  « Où chargez-vous ? » / « Où déchargez-vous ? ».
- Fermer : toutes les feuilles (`Sheet`, mobile ET ordinateur) ont un bouton
  « Fermer » visible de 48 × 48 en haut à droite (le tiroir mobile n'en avait
  pas ; celui du Dialog @fluid disait « Close », masqué via
  `showCloseButton={false}`). Il reçoit le focus à l'ouverture : le clavier iOS
  ne s'ouvre plus d'office et le titre reste visible.
- Liste : titres de groupes en 14 px gras couleur du texte (au lieu de 12 px
  gris) ; société groupée sur deux lignes (« Cemex » puis « 20 adresses » en
  gris), adresses dépliées en retrait avec un trait de 2 px ; chaque lieu fait
  au moins 48 px.
- Actions : « Ici » et « Près de moi » en secondaires (infobulle : « Remplir
  avec l'adresse de votre position », « Trier les sites du plus proche au plus
  loin »), « Créer un site » écarté à droite (action d'une autre nature).

### Bloc 3 - Cartes des lettres et bandeau

- Cartes mobiles (bureau ET chauffeur) : plus de chauffeur ni de camion ; les
  colonnes restent dans le tableau sur ordinateur. Bureau : numéro + date, puis
  client + statut ; chauffeur : titre, date, statut.
- Statut : simple texte gris italique (`LvStatusText`, `--muted-foreground`
  7,00:1 clair / 7,48:1 sombre), sans couleur ni cadre, sur les cartes ET dans
  la colonne « Statut » du tableau (tri inchangé). Rien sur un brouillon : le
  doublon « Brouillon du JJ/MM - client » + pastille « Brouillon » disparaît.
  Les alertes d'échéance du tableau de bord gardent leurs couleurs.
- Bandeau du haut : fond `--surface-3` (blanc en clair, #292928 en sombre),
  comme la barre du bas, sans transparence ; hauteur 56 px + zone de l'encoche
  (`env(safe-area-inset-top)`), le fond s'étend donc sous l'encoche. Le bandeau
  collant du Planning suit la même hauteur.
- `theme-color` : deux balises (clair #ffffff, sombre #292928 selon
  `prefers-color-scheme`), recolorées par `applyThemeToDocument` quand le thème
  est forcé dans Réglages. Manifest : `theme_color` #FFFFFF (au lieu de
  l'orange).

### Bloc 5 - Encadré « Doublons possibles » (Sites et Clients, affichage seul)

- Phrase d'explication sous le titre (« Ces fiches semblent désigner le même
  lieu / client. Fusionnez seulement si c'est bien le cas ; une fusion est
  réversible. »).
- Chaque paire : les deux fiches côte à côte sur ordinateur, empilées sur
  mobile. Sites : nom, « Société : … » (ou « aucune »), adresse complète.
  Clients : raison sociale, adresse, SIREN s'il est connu.
- « Rapprochées car : … » = raisons RÉELLES renvoyées par le serveur
  (`doublonRaisons`) : même SIREN, même adresse, même position GPS ou « à N m
  l'un de l'autre » (sous 120 m), « noms proches (ressemblance N %) » (score
  pg_trgm >= 0,45). Distance connue mais au-delà du seuil : affichée comme
  simple contexte. Aucune raison transmise : l'interface le dit (« raison non
  transmise par le serveur »), rien n'est inventé.
- Nombre de lettres rattachées : NON affiché, la donnée n'est pas chargée
  côté interface (les vues ne la renvoient pas).
- Pas de bouton « Pas un doublon » (rien de stocké aujourd'hui, cf. ci-dessous).
- Démo de test : un site 15 « Plateforme Bondy » doublon volontaire du site 10
  « RFM Bondy » et la paire correspondante (`DOUBLONS_SITES`), cohérents avec
  les règles serveur ; absents du build de production.

#### Comment la détection est faite (lecture du code)

- Côté SERVEUR uniquement : vues `api.doublons_clients` et `api.doublons_sites`
  (supabase/migrations/0022), recalculées à chaque lecture, sans stockage.
  - Clients actifs non fusionnés, toutes paires `a.id < b.id` : même SIREN OU
    `similarity(raison_sociale) >= 0,45` (extension pg_trgm). `meme_adresse` =
    une adresse identique (casse et espaces ignorés) dans `client_adresses`.
  - Sites actifs non fusionnés, de sociétés DIFFÉRENTES : `similarity(nom) >=
    0,45` OU même adresse OU GPS à moins de 120 m (`bon.haversine_m`).
- L'interface lit ces vues (`listDoublonsClients` / `listDoublonsSites`) et
  affiche les 8 premières paires ; elle ne calcule rien.
- Pour un futur « Pas un doublon » (non fait, hors périmètre web/) : stocker
  les paires écartées dans une table, par ex. `bon.doublons_ecartes (type
  'client'|'site', id_min, id_max, par, created_at, UNIQUE(type, id_min,
  id_max))`, et ajouter aux deux vues `AND NOT EXISTS (… doublons_ecartes …)`.
  Réversible en supprimant la ligne.

### Retour iPhone de Manu (06/12/2026, 20 h 24) : recherche et clavier

- A. Pré-remplissage iOS toujours présent. La documentation Apple indique que
  Safari IGNORE `autocomplete="off"` (l'utilisateur règle la saisie
  automatique dans Réglages) ; un développeur signale qu'un tiret dans `name`
  suffit à afficher l'icône de contact (notre `kerlam-lieu-q` en avait deux) ;
  l'indication « Site, chantier, rue, ville… » contenait « rue » et « ville ».
  Mesures (`components/app/search-field.tsx`) appliquées à TOUTES les recherches
  (fiche de lieu, listes, projets, fusion) :
  - chaque recherche dans son propre `<form role="search">` (soumission
    neutralisée) : Safari ne la regroupe plus avec les vrais champs d'adresse
    de la page (adresse du client, du destinataire) ;
  - `type="search"`, `name` / `id` en `xxx_search` sans tiret, `autocomplete`,
    `autocorrect`, `autocapitalize` à off, `spellcheck` faux, `inputmode` et
    `enterkeyhint` « search » ;
  - aucun mot d'adresse ni « contact » dans indication, libellé, name, id
    (fiche de lieu : « Rechercher… », libellé « Rechercher un lieu ») ;
  - combobox Camion / Client / Contact / Destinataire : mêmes attributs, `id`
    renommés `f_camion_search`, `f_client_search`, `f_interlocuteur_search`,
    `f_dest_client_search` (plus de « contact » ni de tiret).
  - Test `recherche-clavier.spec.ts` : échoue si un champ de recherche porte un
    mot d'adresse (placeholder, name, id, aria-label, title), un name sans
    `_search` ou avec tiret, ou hors `form[role=search]`.
  - Non prouvable ici (pas d'iPhone) : à confirmer sur l'appareil de Manu.
- B. Fiche et clavier : `repositionInputs={false}` sur le Drawer (prop vaul,
  registre intact), la feuille est posée au-dessus du clavier et limitée à la
  zone visible (`visualViewport`) moins l'encoche et 8 px ; option `fill` (fiche
  de lieu) : la feuille prend toute cette hauteur, titre / Fermer / champ /
  actions fixes, la liste prend le reste et défile seule. Toutes les autres
  feuilles mobiles en profitent (fiches rapides, création, fiches bureau).
- C. Bouton « Signer » rogné : RÉEL. Sa barre était posée à 43 px du bas (ancienne
  hauteur de la barre du bas) alors que la barre mesure 61 px depuis les
  onglets de 48 px. Variable `--bottom-bar-h` (55 px + marge basse) utilisée
  par la barre « Signer » ; test de mesure ajouté.

## Moteur Safari de test et horaires (retour iPhone de Manu, 06/12/2026 soir)

### Bloc 0 - Projet Playwright « iphone » (WebKit)

- `npx playwright install webkit` (accord de Manu) : moteur dans le cache de
  Playwright, aucune dépendance npm. Projet `iphone` = `devices["iPhone 15"]`
  (393 × 659, échelle 3, tactile, agent iOS), sans les options Chromium.
- Y tournent : hauteurs 48 px et débordement, recherche / clavier simulé,
  tours, horaires et chevauchements, captures WebKit et lisibilité. Chromium
  garde la série complète.
- Ce que WebKit de test NE reproduit PAS du vrai iPhone : c'est le moteur de
  rendu de Safari sur ordinateur, pas iOS. Les champs date / heure / select y
  sont dessinés comme sur Mac (pas de largeur intrinsèque iOS, pas de valeur
  centrée, pas de roue de sélection), il n'y a ni clavier, ni barre de
  pré-remplissage « Préremplir le contact », ni zone visible réduite par le
  clavier. Il reproduit : moteur CSS / mise en page WebKit, polices, `-webkit-`
  et `::-webkit-date-and-time-value`, agent iOS (détections côté code).
  Conséquence : le défaut des horaires vu par Manu n'apparaît PAS en WebKit de
  test ; le correctif suit les règles connues d'iOS et le test vérifie la
  géométrie, mais la confirmation finale reste sur l'iPhone.

### Bloc 1 - Horaires

- Titre « Heures » -> « Horaires » (titre, aide ⓘ « Aide : Horaires », texte
  d'aide, récapitulatif de signature). Le PDF (worker, NON modifié) garde le
  libellé « Heures » et une ligne « 8h00–12h00 · 13h00–17h00 ».
- Créneau : grille `minmax(0,1fr) auto minmax(0,1fr) 3rem` (deux heures de même
  largeur, tiret simple « - » entre elles, croix dans sa zone de 48 px).
- `brand.css` : `input[type=time|date]` sans apparence native, `min-width: 0`,
  valeur alignée à gauche (`::-webkit-date-and-time-value`) ; `select` borné
  à sa colonne. Corrige la largeur intrinsèque iOS qui faisait déborder un
  champ sur le tiret et le suivant.
- Tests `horaires.spec.ts` (Chromium et WebKit) : géométrie de chaque créneau
  et aucun champ / bouton qui se chevauche ou déborde sur « Aujourd'hui » à
  360 px.

### Bloc 2 - Quantité 1 par défaut en benne (décision de Manu)

- Ligne d'article neuve (ni article ni quantité, unité benne) : le champ
  Quantité affiche « 1 ».
- Ce « 1 » n'est ENREGISTRÉ qu'avec l'article choisi (même patch). Raison : le
  PDF du worker (lecture seule, `pdf.py`) imprime une ligne dès qu'elle a un
  article OU une quantité ; enregistrer le 1 seul imprimerait « 1 benne » sans
  nature. Une ligne sans article reste donc vide en base : ni comptée (résumé,
  complétude), ni imprimée. Article retiré ensuite : le 1 repart avec lui.
- Unité changée avant toute saisie : le 1 s'efface (enregistré `null` s'il
  l'avait été). Quantité tapée par l'utilisateur : plus jamais touchée. Le
  caractère « automatique » est mémorisé par ligne (le repli du tour démonte
  la ligne).
- Lignes reprises du dernier chargement : elles ont un article, leur quantité
  et leur unité sont gardées telles quelles.
- Test : tours.spec « quantité 1 par défaut » (Chromium bureau / mobile et
  WebKit).

### Bloc 3 - Ce que WebKit a révélé (captures `bon-captures/refonte-react/webkit/`)

- Corrigé : la date de la lettre était collée en haut de son champ une fois
  l'apparence native retirée (bloc 1) : hauteur de ligne 46 px sur les champs
  date / heure.
- Corrigé (vu en WebKit, vrai aussi en Chromium) : les cadres du Combobox
  (Camion, Client, Contact) et l'Input du registre gardaient la bordure pâle
  (1,40:1) ; ils prennent `--field-border` (>= 3:1) par CSS hors couche, hors
  focus et hors erreur.
- Non corrigé : nom de client long coupé net dans le Combobox, sans points de
  suspension (rendu interne du registre) ; la valeur d'une date est décalée
  de quelques pixels vers la droite par la boîte interne de WebKit
  (`::-webkit-date-and-time-value`), sans chevauchement.
- Propres sous WebKit : connexion, Aujourd'hui (5 écrans), fiche de lieu,
  signature, Mes lettres, horaires.

## Projets, création depuis les listes, 48 px des listes (retour iPhone de Manu, 06/12/2026, 22 h 20)

### Bloc 1 - Projets de la lettre

- Critique : la ligne ne ressemblait à aucun champ (texte gris + bouton
  secondaire « Projets du bon… », jargon tronqué) ; sans client, le bouton était
  actif et répondait par une erreur ; les projets liés apparaissaient en
  pastilles grises sans moyen visible de les retirer.
- Champ `#f_projets` au gabarit des autres (bordure de champ, 48 px, pleine
  largeur, chevron) : « Ajouter un projet (facultatif) » ; projets choisis
  listés « A, B » + leur nombre ; sans client : désactivé « Choisissez d'abord
  un client » ; client sans projet : « Aucun projet pour ce client - en créer
  un » (la fiche n'est pas vide : elle propose « Nouveau projet », qui existait
  déjà, fiche rapide « projet »). Rien inventé ni retiré.
- Fiche « Projets de la lettre » : explication, recherche (si le client a des
  projets), lignes de 48 px en cases à cocher visibles (`role=checkbox`), état
  vide expliqué, « Nouveau projet » en bas de liste, liste qui défile seule.
- Aide ⓘ : « Facultatif : rattache la lettre à un ou plusieurs chantiers ou
  affaires du client, pour les retrouver et les facturer ensemble. »
- Démo de test : 2e projet du client 1 (« Enrobés parking mairie »).

### Bloc 2 - Créer depuis une liste

- Existant (avant) : Contact et Client avaient déjà la création, mais seulement
  quand la saisie ne correspondait à rien (ligne « Créer un contact signataire
  « … » » du Combobox, prop `onCreate`) ; « Modifier la fiche » était dans le
  menu « ⋮ » (« Actions sur la fiche »). Articles : option « + Créer un
  article… » de la liste native (inchangée). Sites : « Créer un site » de la
  fiche de lieu (inchangé). Projets : « Nouveau projet » de la fiche des
  projets. Camion et Destinataire : aucune fiche rapide, rien ajouté.
- Composition du Combobox (registre intact) : deux éléments réservés ajoutés à
  `items` et filtrés dans `filter` : « + Nouveau contact » / « + Nouveau
  client » TOUJOURS en bas de liste sans saisie (ouvre la fiche rapide
  existante), et en tête la phrase « Aucun contact pour ce client » (élément
  désactivé) quand le client n'a aucun contact. En saisie, la ligne « Créer …
  « texte » » du registre prend le relais (fiche préremplie), sans doublon.
- Menu « ⋮ » : « Actions sur le client / le contact », entrée « Modifier le
  client / le contact ».
- Noms accessibles anglais du registre (Clear, Open, Selected, Close,
  Remove …) traduits dans le DOM par `lib/registry-labels-fr.ts` (observateur
  unique, une passe par image).
- Constat non traité (logique métier) : changer de client laisse liés les
  projets de l'ancien client.

### Bloc 3 - 48 px pour les lignes des listes

- CSS hors couche (`brand.css`), registre intact : `[role=option|menuitem|
  menuitemcheckbox|menuitemradio].h-9` -> 48 px (options de Combobox, menus
  « ⋮ », menus d'actions du tableau) ; texte à 16 px sur écran tactile.
  Aucune hauteur n'est calculée en JS par le registre : défilement et
  positionnement (au-dessus du champ quand la place manque) inchangés.
- Cases à cocher, radios, interrupteurs : rendu inchangé, zone tactile 48 × 48
  par pseudo-élément (sans changer la hauteur des lignes du tableau).
- Combobox : son cadre dessine le bord avec un anneau (`ring-1`), d'où l'échec
  de la règle précédente (`border-color`) ; corrigé via `--tw-ring-color`.
  Champ texte du Combobox à largeur de base nulle (`width: 0; flex: 1`) : sur
  iPhone, sa largeur intrinsèque repoussait la croix et le chevron hors du
  cadre à côté du menu « ⋮ ».
- Test `hauteurs.spec.ts` : options et entrée de menu >= 48 px, liste dans la
  fenêtre, croix / chevron dans le cadre à 360 px, zone tactile des cases.
- Reste sous 48 px : rien d'utilisé. Non vérifiable ici : le rendu exact du
  champ texte du Combobox sur Safari iOS (WebKit de test ne reproduit pas la
  largeur intrinsèque d'iOS).

## Projets en saisie, retour à la création d'origine (Manu, 06/12/2026 fin de soirée)

### Bloc 2 - Contact et Client : plus d'entrée permanente

- Manu : « on peut créer le contact en l'écrivant ». Les entrées permanentes
  « + Nouveau contact » / « + Nouveau client » sont retirées. Reste la création
  d'origine (« Créer … « texte » » quand la saisie ne correspond à rien), l'état
  vide « Aucun contact pour ce client - tapez un nom pour le créer », le menu
  « ⋮ » nommé, les noms accessibles traduits, les 48 px. Test « récents »
  remis dans son état d'origine.

### Bloc 1 - Projets : un champ où l'on tape

- Demande de Manu : « un truc qu'on tape : s'il n'existe pas on le crée et s'il
  existe on l'ajoute ». Champ `#f_projet_search` = même EntityCombobox que
  Contact / Client (48 px, attributs de recherche iOS, name sans tiret),
  invite « Projet (facultatif) » ; sans client : désactivé « Choisissez
  d'abord un client » ; client sans projet : « Aucun projet pour ce client -
  tapez un nom pour en créer un ».
- Sélection multiple COMPOSÉE (pas la prop `multiple` du registre : ses
  pastilles sont dans le champ, croix de 20 px, impossible à porter à 48 px
  sans chevauchement) : valeur du combobox toujours vide ; toucher un projet
  l'ajoute, un projet déjà ajouté est coché (et annoncé « ajouté (toucher pour
  retirer) ») et le toucher le retire ; la saisie se vide après chaque choix.
  Pastilles sous le champ (`Projets de la lettre`), sur plusieurs lignes, croix
  « Retirer le projet … » de 48 px.
- Création par saisie : « Créer « texte » » appelle EXACTEMENT
  `QC_SPECS.projet.create` (chemin de la fiche rapide « projet ») avec le
  client de la lettre et le nom tapé (adresse vide), invalide la liste des
  projets puis lie le projet (même `linkLvProjet` que l'ancienne fiche ; hors
  ligne : même file d'attente). Un projet créé à la volée contient : client,
  nom ; adresse, lat / lon, références de contrat vides ; `created_by` =
  chauffeur (défaut serveur). Droits : `projets_insert` (migration 0018) =
  `bon.is_member()`, donc chauffeur autorisé ; il ne peut modifier que les
  projets qu'il a créés.
- La fiche « Projets de la lettre » disparaît (choisir, retirer, créer, chercher
  par nom ou adresse sont dans le champ). Pour ne rien perdre, la fiche rapide
  existante (nom ET / OU adresse) reste ouverte par « Nouveau projet avec
  adresse » sous le champ. Aide ⓘ complétée : « Tapez pour chercher ou créer. »

#### Projets et changement de client (constat, non modifié)

- web/ : `onClient` enregistre le nouveau client, remet l'adresse à vide et
  retire le contact s'il n'appartient pas au nouveau client ; il ne touche PAS
  aux projets liés (`lv_projets`). Les projets de l'ancien client restent donc
  liés et s'affichent en pastilles (retirables), mais n'apparaissent plus dans
  la liste du champ (qui ne propose que les projets du nouveau client).
- front/ (`onClientChange`, app.js:1451) : vide seulement l'ancien champ
  unique `projet_id` s'il appartient à un autre client ; les projets multiples
  (`lv_projets`) restent liés, et leurs puces restent affichées.
- PDF (worker `pdf.py`) : ligne « Projets : A, B » = TOUS les projets liés à la
  lettre (nom, ou adresse sans nom), sans filtre sur le client. Une lettre
  peut donc imprimer un projet d'un autre client que celui imprimé en
  expéditeur. À trancher par Manu (retrait automatique, avertissement, ou rien).

### Projets : modifier depuis la pastille (Manu, 07/12/2026)

- « + Nouveau projet avec adresse » retiré : le champ « Projet (facultatif) »
  reste seul pour chercher, ajouter, créer.
- Modifier un projet de la lettre, comme « Modifier le contact » : le NOM de la
  pastille est le bouton « Modifier le projet X » (48 px, petit crayon), la
  croix « Retirer le projet X de la lettre » (48 px) est à part, sans
  chevauchement. Il ouvre la fiche rapide « projet » existante en mode
  modification (le mode existait déjà, générique à toutes les fiches rapides) :
  `QC_SPECS.projet.update` -> `updateProjet(id, { nom, adresse })`, même appel
  que l'écran Projets du bureau (`referentiels.tsx`), mêmes champs et même
  règle (nom OU adresse). Enregistrement à la volée, hors ligne comme le
  contact. Après modification, la liste `["projets"]` est rafraîchie : pastille,
  liste du champ et « Projets de la lettre » de la fiche de lieu suivent.
- Droits (migration 0018) : crayon si rôle bureau, ou si `created_by` du projet
  = e-mail de la session (chauffeur créateur) ; sinon nom sans crayon. Refus du
  serveur malgré tout : « Modification refusée : seul le créateur de la fiche
  ou le bureau peut la modifier. » dans la fiche.
- Démo de test : `created_by` posé à la création (comme le défaut serveur) et
  listes renvoyées en copies (sinon une fiche modifiée sur place paraissait
  inchangée au cache).
- Aide ⓘ : « Facultatif : rattache la lettre à un ou plusieurs chantiers du
  client. Tapez pour chercher ou créer ; touchez un projet ajouté pour
  compléter son adresse. »

### Fiche de choix d'un lieu : modifier un site ou un projet (Manu, 07/12/2026)

- État des lieux (avant) : aucun moyen de modifier un site ni un projet depuis
  la fiche de choix, ni dans web/ ni dans front/ (front/ : sélection seule,
  étoile « Garder comme site » sur les adresses). La fiche rapide « site »
  avait déjà un mode modification (générique) appelant `updateSite(id, { nom,
  adresse })`, le même appel que l'écran Sites du bureau
  (`clients-sites.tsx`), mais rien ne l'ouvrait. Un projet SANS adresse
  n'apparaissait pas dans « Projets de la lettre » (filtre sur l'adresse).
  L'écran Sites du bureau ne montre pas les projets (ils ont leur écran
  Projets).
- Crayon « Modifier le site X » / « Modifier le projet X » (48 × 48) à droite
  des lignes de sites (y compris dans les sociétés dépliées et en saisie) et de
  projets, si `peutModifier` (bureau, ou `created_by` = e-mail de la session ;
  helper partagé `lib/logic/droits.ts`, aussi utilisé par les pastilles de
  projets). Le toucher principal continue de CHOISIR le lieu. L'étoile
  « Garder comme site » ne concerne que les adresses (chantiers), jamais un
  site ou un projet : étoile et crayon ne sont jamais sur la même ligne.
- Le crayon ferme la fiche de choix, ouvre la fiche rapide existante en
  modification (nom + adresse, mêmes validations), puis la fiche de choix se
  rouvre à jour. Refus serveur : même message que pour les projets.
- Projet sans adresse : listé après les autres ; avec droit « Adresse à
  compléter » (couleur d'action) -> fiche de modification, puis le projet est
  choisi comme lieu une fois l'adresse enregistrée ; sans droit « Adresse à
  faire compléter par le bureau », titre grisé, non sélectionnable.
- Corrigé au passage : « Créer un site » laissait la recherche remplie à la
  réouverture ; deux défauts axe préexistants de la fiche (nom accessible du
  bouton société, `<p>` direct dans une liste).
- Démo de test : compteur des sites avancé (le site de doublon n°15 entrait en
  collision avec le premier site créé), projet n°5 sans adresse ni créateur,
  listes de sites renvoyées en copies.

#### Tours en cours quand une adresse est modifiée (constat, non modifié)

- Lieu choisi parmi les SITES : le tour garde une référence vivante
  (`site_chargement_id` / `site_dechargement_id`, adresse du tour vidée). Le
  nouveau nom et la nouvelle adresse s'affichent dans les tours et sont repris
  par le prochain PDF (`pdf.py` : `COALESCE(t.chargement_adresse, sc.adresse)`
  via la jointure sur le site). Une modification de site ne déclenche PAS de
  régénération des PDF (la file `lv_pdf_dirty`, migrations 0029 / 0033, ne
  suit que la lettre et ses tables enfants : tours, lignes, prestations,
  projets liés, photos ; rien sur `sites` ni `projets`) : le PDF déjà produit d'une lettre signée reste tel quel.
- Lieu choisi parmi les PROJETS (ou adresse / chantier) : l'adresse est COPIÉE
  dans le tour (`chargement_adresse`, lat / lon, `projet_id` noté). Modifier
  ensuite le projet ne change pas les tours déjà renseignés (il faut choisir à
  nouveau le lieu) ; seules les pastilles et les nouvelles propositions
  suivent.

## Projets au changement de client (décision Manu, 07/12/2026)

- « Les projets sont attitrés au client, donc on le vire. » Au changement de
  client (autre client ou client vidé), `onClient` enregistre le client comme
  avant (même `save` / file hors ligne, contact remis à zéro s'il n'est pas du
  nouveau client) PUIS retire de la lettre les projets liés dont `client_id`
  n'est pas le nouveau client (tous si vidé), par l'appel existant
  `unlinkLvProjet` ; message discret « N projets retirés : ils appartenaient à
  l'ancien client ». Même client re-choisi : on sort tout de suite (plus de
  remise à zéro de l'adresse non plus). Lettre non modifiable : champ
  désactivé, et garde `readOnly` dans le retrait.
- Hors ligne : la file d'attente (`lib/offline/outbox.ts`) ne sait mettre en
  attente que des modifications de lignes (table, id, champs) ; le retrait
  d'une liaison lettre-projet (suppression dans `lv_projets`, clé composée)
  n'y entre pas. Le changement de client, lui, est mis en file ; si le retrait
  échoue, message « Projets de l'ancien client non retirés (hors ligne ?) :
  retirez-les depuis leurs pastilles une fois reconnecté. ». Étendre la file aux
  suppressions de liaison serait possible dans web/, à décider.
- Lettres déjà incohérentes : aucun nettoyage à l'ouverture, pastilles
  affichées et retirables. L'interface PEUT les repérer (chaque projet porte
  son `client_id`, comparable au client de la lettre) : un marquage ou un
  bouton « retirer les projets d'un autre client » est faisable sans serveur.
- front/ (bêta gelée) garde l'ancien comportement : écart voulu.

## Retour : quantité et unité préremplies (retour de Manu, 07/12/2026)

- Constat : la ligne d'office du retour, « + Retour » après coup, « Ajouter une
  ligne » (aller et retour), le repli / dépli d'un tour et « Inverser »
  appliquent DÉJÀ la règle du 06/12 (1 benne) : vérifié en démo sous Chromium
  et WebKit iPhone. Le seul chemin du code qui produit une quantité vide en
  benne dans un retour : la REPRISE du dernier chargement au même lieu, quand la
  ligne source a un article mais pas de quantité (lignes saisies avant la règle
  du 06/12, ou quantité effacée). La reprise copiait « vide », et le « 1 »
  automatique ne concerne que les lignes sans article. Cause la plus probable
  du cas de Manu (non reproduit tel quel sur ses données).
- Correction : à la création d'une ligne reprise, quantité vide + unité benne
  -> quantité 1 (enregistrée, l'article étant connu), marquée « automatique » :
  elle s'efface si l'unité change avant toute saisie ; une saisie n'est jamais
  écrasée ; une reprise AVEC quantité est copiée telle quelle (priorité à la
  reprise).
- Mémoire de la « dernière unité » (lecture, rien changé) : table serveur
  `bon.derniere_unite` (chauffeur, article) -> unité, ÉCRITE par le déclencheur
  `trg_ligne_unite` (chaque ligne avec article + unité) et par
  `rpcSetDerniereUnite` (web/ et front/ au changement d'unité). Fonction de
  lecture `bon.derniere_unite_de(chauffeur, article)`, mais AUCUN client ne la
  lit (ni front/ ni web/) : elle n'influence aujourd'hui aucun pré-remplissage.
  Il n'existe aucune « dernière quantité ».
- Pour une vraie « dernière mesure » (question pour Manu) : choisir la clé
  (chauffeur + article, comme l'unité ? ou + lieu ?), exposer en lecture
  `derniere_unite_de` (et une nouvelle mémoire de quantité, table ou colonne,
  donc une migration) via l'API, puis l'appliquer AU CHOIX DE L'ARTICLE
  (l'unité, et la quantité si elle n'a pas été saisie). La reprise du dernier
  chargement resterait prioritaire.

## Panneau « Retour » revu par impeccable (Manu, 07/12/2026 : « pourquoi en gris ? »)

- Critique : le retour se distinguait par une MATIÈRE (fond `--muted` plein)
  au lieu d'une structure ; en clair ce gris est la convention du « désactivé »,
  en sombre il s'enfonce. Aller posé sur la carte, retour enfermé dans une
  boîte : asymétrie qui le rendait secondaire alors que ce sont deux étapes
  égales du même tour ; champs posés sur gris (apparence différente) et décalés
  par le retrait intérieur.
- Choix : deux étapes symétriques sur la même surface de carte. Le retour est
  séparé par un filet pleine largeur (`border-t`, bord à bord de la carte) et
  20 px d'espace, avec un en-tête identique à « Aller » (titre + icône orange
  « retour »). Mêmes champs actifs (fond, bordure `--field-border` >= 3:1),
  mêmes colonnes que l'aller. Ni boîte imbriquée, ni barre latérale, ni teinte.
- Même défaut corrigé ailleurs : lignes de documents de la fiche chauffeur
  (bureau), actions sur fond `bg-muted/60` -> lignes bordées sur la carte.
  Laissés : vignettes et fonds de visionneuse PDF (pas des contenus actifs),
  étapes d'aide à l'installation et récapitulatif de signature (lecture
  seule ; ce dernier garde une barre latérale, à revoir si souhaité).

## « Brouillon » qui reste affiché après le premier tour (Manu, 07/12/2026)

- Constat : le numéro KER est attribué par le serveur à l'insertion du PREMIER
  tour. La lettre détenue par l'écran est la copie reçue à sa création
  (`createLv`), jamais relue ensuite : le sous-titre restait « Brouillon »
  jusqu'au rechargement (à l'ouverture, `getLv` relit bien le numéro). En démo
  le défaut était masqué (l'objet créé était l'objet stocké, numéroté sur
  place) : la démo renvoie désormais une copie, comme le réseau.
- Correction : `Tours` signale chaque création de tour (`onTourCreated`) ; la
  page relit la lettre (`getLv`) tant qu'elle n'a pas de numéro et reprend le
  numéro. Libellé et règle inchangés ; le « numéro dès l'ouverture » reste un
  chantier base à part.
- Test : today.spec « Sous-titre Brouillon -> numéro au premier tour ».

## Chantier numérotation - interface (07/12/2026, branche feat/numerotation)

Base : migrations 0039-0043 (voir supabase/). Interface :

- Ouverture d'« Aujourd'hui » : `api.ouvrir_bon` (lettre préparée du jour, sinon
  bon en cours du jour avec tours, sinon bon vierge, sinon nouveau bon). Le
  sous-titre est TOUJOURS le numéro. Hors ligne : bon local, sous-titre
  « Numéro attribué à la connexion », saisie de l'en-tête gardée puis envoyée au
  bon rattaché à la reconnexion (événement `online`, le serveur garantit un seul
  bon). Les tours ne peuvent pas être créés hors ligne sans bon (inchangé).
- Date différente du jour : valeur en orange de texte (--brand-text, 6,3:1),
  phrase « Ce n'est pas la date du jour. » reliée au champ, bouton secondaire
  « Aujourd'hui » collé au champ (tant que la lettre est modifiable).
- « Nouvelle lettre » (Mes lettres) masquée tant que le chauffeur a un bon
  vierge (lettre en cours sans tour) ; le serveur rend de toute façon le bon
  vierge s'il existe.
- « Terminer le bon » : bouton secondaire à côté de « Signer » (au moins un
  tour) ; confirmation courte (« rien n'est envoyé au client ») ; ouvre ensuite
  le bon suivant. Bon terminé (« à signer » sans signature engagée) : lecture
  seule, bandeau « Bon terminé, à signer » + « Rouvrir pour corriger » ; il reste
  SIGNABLE depuis sa page et depuis Mes lettres.
- Annulation : fiche partagée `AnnulationSheet` (Mes lettres, une ou plusieurs
  lettres, et Aujourd'hui) : motif en trois boutons radio (Doublon / Erreur /
  Autre, choix signalé par un anneau orange) + précision facultative ; « Annuler »
  remplace « Supprimer » partout (glisser, menu, barre de sélection, tableau).
  Onglet « Annulées » à la place de la corbeille (statut en gris italique avec
  motif) ; une lettre annulée s'ouvre en lecture seule avec son motif.
- Doublons (bureau) : bouton « Pas un doublon » sur chaque paire (raison déjà
  expliquée : même SIREN, même adresse, GPS, noms proches à x %) ; « Paires
  écartées (N) » repliable, chaque paire avec « Rétablir ».
- Ligne d'article : au choix de l'article sur une ligne encore automatique,
  unité ET quantité de la dernière mesure (chauffeur + article), relue à chaque
  choix ; la reprise du dernier chargement reste prioritaire ; à défaut,
  1 benne. Une saisie manuelle n'est jamais écrasée.
- Démo de test fidèle aux migrations : numéro à la création, ouverture du bon,
  terminer / rouvrir, annulation sans corbeille, paires écartées, mémoire des
  mesures tenue comme le déclencheur serveur ; lettre préparée de démo numérotée.
- Worker : préchauffage du cache PDF et clôture manuelle limités aux lettres
  ayant au moins un tour.
- Tests Playwright : port configurable (`PW_PORT`) pour ne pas réutiliser le
  serveur d'une autre copie du dépôt (4190 est refusé par WebKit, utiliser 4183).

À CONFIRMER : « Nouvelle lettre » est seulement masquée dans Mes lettres (il n'y
en a pas d'autre) ; « Rouvrir » est proposé depuis la lettre (pas dans le menu de
la liste).

### Décisions de Manu sur les points « À CONFIRMER » de la base (07/12/2026)

1. Bon vierge (sans tour) repris un autre jour : rendu STRICTEMENT tel quel
   (client, contact, camion, projets, horaires, date) ; seule la date est
   signalée (orange + « Aujourd'hui »). La remise à jour du pré-remplissage est
   retirée (0039 corrigée, démo alignée).
2. Bon NEUF à l'ouverture : camion (dernier bon, sinon celui du chauffeur),
   client, projet et contact du dernier bon (pré-remplissage existant) +
   derniers horaires + projets liés du dernier bon appartenant à ce client.
3. Bon ouvert par le bureau pour un chauffeur : la lettre appartient au chauffeur.
4. Purge des essais : référentiels effacés seulement sur liste explicite
   (créateurs et / ou identifiants), inventaire par créateur avec lettres liées.
5. Lettre « à signer » rouverte et datée du jour : redevient le bon en cours.

Méthode : 0039 corrigée directement (appliquée sur aucune base réelle, seulement
la base jetable de la CI) plutôt qu'une 0044, pour un historique sans règle
jamais mise en service ; script inverse inchangé (il retire les fonctions).

### Détails d'interface confirmés par Manu (07/12/2026 : « Ok pour les 3 détails »)

- « Nouvelle lettre » masquée seulement dans Mes lettres (seul endroit où elle
  existe) tant qu'un bon vierge existe.
- « Rouvrir pour corriger » proposé depuis la page de la lettre.
- Lettre « à signer » sans signature engagée = bon terminé : lecture seule
  jusqu'à « Rouvrir », toujours signable.

## Suppression des lignes répétées : un seul modèle (07/12/2026, retour Manu)

« La croix pour supprimer une prestation … est au milieu de tout » : en mobile
(≤ 480 px) la ligne passait sur 3 rangées et la croix tombait sur la 2e, entre
l'unité et le matériel. Désormais (`components/app/row-delete-button.tsx`) :
- action de suppression toujours dans la dernière colonne (3rem), à l'extrémité
  droite ; en mobile, sur la PREMIÈRE rangée (nom de la prestation / article) ;
- même bord droit pour prestations, lignes d'articles, créneaux et corbeille du
  tour (testé, Chromium et WebKit) ; zone tactile 48 px ;
- icône : CORBEILLE partout (comme le tour) ; la croix reste pour fermer une
  fiche ou retirer / effacer (projet de la lettre, recherche). Corbeille grise
  sur les lignes, rouge seulement pour le tour entier ;
- nom accessible : « Supprimer la prestation 1 (Jour de régie …) »,
  « Supprimer la ligne 1 (Terre végétale) ». Comportement inchangé.

## Clavier ouvert : barres du bas masquées (07/12/2026, retour Manu)

« Signer remonte au-dessus du clavier » : sur iPhone, le clavier réduit la zone
visible (visualViewport) sans réduire la fenêtre ; les barres `position: fixed`
restent collées au bas de la fenêtre, donc au milieu de l'écran. Désormais
(`lib/soft-keyboard.ts`, monté dans la coquille) : sur mobile, focus dans un
champ de la page (hors tiroir) => `<html data-clavier="ouvert">` et les barres
fixes (navigation, action principale, sélection de Mes lettres) sont masquées ;
elles reviennent à la sortie du champ, ou si la zone visible retrouve sa hauteur
alors que le focus reste (clavier refermé). Place réservée conservée : aucun
saut. Rien sur ordinateur. Testé en simulant focus et visualViewport ; la
vérification réelle se fait sur iPhone.

## Prestation : quantité 1 par défaut (07/12/2026, Manu)

Même règle que les lignes d'articles : 1 enregistré au choix d'une prestation
sans quantité ; jamais d'écrasement d'une saisie ; le 1 automatique s'efface si
la prestation est retirée ; la dernière prestation préremplie garde sa quantité.

## Fiche du bon repliable - piste D (07/12/2026, Manu : « ok » aux 4 choix)

Étude : `Claude/bon-kerlam-etude-lettre-infos-tours.md` (piste D = B + action au
pouce). Décisions appliquées :
1. Horaires dans la fiche (résumé « 07:00 - 16:00 ») ; Prestations après les
   tours, section à part.
2. Barre du bas mobile : « Ajouter un tour » (BrandButton, contour orange) +
   « Terminer le bon » (secondaire). « Signer » : bouton principal de la barre
   sur un bon TERMINÉ (le geste de fin) et entrée « Signer » du menu « ⋯ »
   (« Autres actions ») de l'en-tête pour signer sans terminer, à côté de
   « Annuler la lettre ». Retenu car la signature directe d'un bon en cours est
   rare : elle n'a plus sa place sous le pouce, mais reste à deux touchers.
3. Repli : décidé à l'ouverture (dépliée si aucun tour, date décalée ou champ
   manquant ; lecture seule : seulement sans tour), replié au premier tour sauf
   saisie en cours dans la fiche ou date décalée ; ensuite seulement par
   l'utilisateur. Logique pure : `today-logic.ts` (ficheOuverteALouverture,
   replierAuPremierTour).
4. Anciens tours repliés en une ligne ; le choix de l'utilisateur vaut tant que
   le tour garde son rang.
- Composants : `components/app/disclosure-panel.tsx` compose `motion` selon les
  règles de l'Accordion @fluid (hauteur mesurée en px, spring.fast sans rebond,
  sortie courte, `hidden` après la sortie, durée 0 si « réduire les
  animations ») ; menu « ⋯ » = DropdownMenu + MenuItem existants. Aucun fichier
  de src/components/ui modifié, aucune dépendance.
- Ordinateur ≥ 1024 px : deux colonnes (fiche à gauche, toujours dépliée).
  Entre 768 et 1024 px : une colonne, fiche repliable, « Ajouter un tour » en
  tête des Tours.
- Écart à l'étude : « Terminer le bon » (libellé complet) au lieu de
  « Terminer », pour garder le même nom que la confirmation ; « Terminer » est
  refusé tant qu'un champ obligatoire manque (la fiche se déplie sur le champ).

## Clavier : retour des barres différé (07/12/2026)

Correctif de la publication 1 : un champ retiré du DOM avec le focus (ex.
« Projets », remonté après un choix) laissait les barres masquées ; au toucher
suivant, elles réapparaissaient PENDANT le toucher et WebKit / Safari iOS
n'envoyait pas le clic (« Retirer le projet » sans effet). Désormais : masquage
immédiat, retour toujours différé de 350 ms (au-delà de la surveillance des
minuteurs de Safari, ~250 ms) et vérification toutes les 500 ms tant que les
barres sont masquées.

## Retours Manu du 08/12/2026 - REMPLACENT les choix 1 et 2 du 07/12

1. Prestations DANS la fiche du bon (après les horaires) : « la prestation fait
   partie du bon ». Résumé replié : ligne « Prestations » (« Jour de régie avec
   chauffeur · 1 jour », « 2 prestations », « aucune » en gris, jamais une
   alerte : facultatives). Heures supplémentaires en fin de journée :
   « Modifier » puis Prestations ; la fiche ne se replie qu'au premier tour,
   jamais pendant la saisie.
2. « Ajouter un tour » revient dans l'en-tête de la section Tours, mobile
   compris (« on a déjà le + ») ; il sort de la barre fixe. Anciens tours
   toujours repliés en une ligne.
3. Barre du bas : « Terminer le bon » (secondaire) + « Signer » (principal),
   TOUJOURS sur un bon en cours, même SANS tour (spec de départ : journée en
   régie). Migration 0044 : bon.lv_terminer n'exige plus de tour. Menu « ⋯ » :
   « Annuler la lettre » seulement. Bon terminé : « Signer » + « Rouvrir pour
   corriger » (bandeau).
   - Champs obligatoires pour « Signer » = ceux de la bêta (front/assets/
     completeness.js, porté tel quel dans lib/logic/completeness.ts) : client,
     date, contact signataire ET son e-mail, destinataire (si « autre
     destinataire ») et l'adresse du destinataire (ou du client si identique).
     Les tours ne bloquent jamais (beta.21.1).
   - « Terminer le bon » refuse avec la MÊME liste (fiche dépliée sur le champ) :
     à trancher par Manu.
4. Défauts corrigés : (a) fiche repliée malgré une date décalée et un contact
   manquant : la règle n'était appliquée qu'à l'ouverture de l'écran ; une
   appli iPhone restée ouverte puis reprise le lendemain gardait l'état de la
   veille. Désormais le retour au premier plan est une nouvelle ouverture
   (règle réappliquée) ; le nombre de tours d'un bon précédent n'est plus
   jamais lu pour un autre bon. (b) Prestation sans quantité : affichée à 1 et
   ENREGISTRÉE à 1 dès l'ouverture d'un bon modifiable (l'écran, le PDF et la
   signature disent la même chose), jamais sur un bon en lecture seule ni
   par-dessus une valeur saisie.

## Rien de flottant (Manu 08/12/2026 : « tout reste dans la page, rien par-dessus tout »)

RÈGLE : sur mobile, les SEULS éléments fixes sont le bandeau du haut (logo +
bascule Chauffeur / Bureau) et la barre de navigation du bas ; sur ordinateur,
le bandeau du haut et le menu de gauche (navigation). Plus AUCUNE barre
d'action flottante ou collante, sur aucune page (chauffeur ET bureau) : tous
les boutons d'action sont dans le flux de la page. Tiroirs, menus, boîtes de
confirmation et messages temporaires ne sont pas concernés. Garde :
e2e `rien-de-flottant.spec.ts` (tous les écrans principaux, Chromium + WebKit).

Éléments remis dans le flux :
- Aujourd'hui : barre « Terminer le bon » + « Signer » (fixe en bas sur
  mobile, collante sur ordinateur) -> section « Fin du bon » en fin de page,
  après les Tours (mobile : empilés pleine largeur, « Signer » d'abord ;
  ordinateur : côte à côte à droite, colonne des Tours). Bon terminé :
  « Signer » + « Rouvrir pour corriger » au même endroit (le bandeau du haut
  garde seulement le message). Réserve de bas de page de l'ancienne barre
  retirée (la coquille ne réserve plus que la hauteur de la navigation).
- Mes lettres : barre de sélection (fixe en bas, par-dessus la navigation, ou
  collante sur ordinateur) -> bandeau dans la page, sous les onglets, au-dessus
  de la liste ; toujours présent dès qu'une lettre est signable (« Aucune
  lettre sélectionnée », actions inactives) pour que cocher ne fasse pas bouger
  la liste sous le doigt.
- Tableau de bord (bureau) : bandeau du planning collant sous l'en-tête -> dans
  le flux.
- Tableaux du bureau (EntityList / DataTable) : colonnes épinglées (cases et
  menu de ligne collants au défilement horizontal) -> plus d'épinglage
  (réglage de `entity-data-table.tsx`, composant ui inchangé).
- Clavier iPhone : seule la barre de navigation est encore masquée (délai de
  350 ms et contrôle du champ disparu conservés).
Conservé : le lien d'évitement « Aller au contenu » (fixe seulement quand il
a le focus clavier, invisible sinon ; accessibilité).

## Terminer sans les infos, signer avec (Manu 08/12/2026)

« On peut terminer mais pas signer sans les infos. »
- « Terminer le bon » n'est JAMAIS refusé (champ manquant ou aucun tour) ;
  la confirmation ajoute une ligne neutre « Il manquera le contact pour
  signer. » (lib/logic/completeness : phraseManquePourSigner). Côté serveur,
  bon.lv_terminer (0040/0044) n'exige aucun champ : rien à changer en base.
- « Signer » garde la liste de la bêta (client, date, contact + e-mail,
  destinataire + adresse) : fiche dépliée sur le premier champ manquant. Bon
  TERMINÉ (lecture seule) : le bandeau « À compléter » propose directement
  « Rouvrir pour corriger » ; une fois rouvert, ses liens mènent aux champs.
- Mes lettres : une lettre incomplète (terminée ou non) est marquée « à
  compléter » (gris, discret) ; en signature groupée elle est écartée avec un
  message qui la nomme, les autres partent. Avant : aucune vérification dans la
  signature depuis la liste.

## Fin du bon côte à côte (Manu 08/12/2026 : « Le titre fin du bon est nécessaire ? »)

Plus de titre « Fin du bon » ni de filet : en fin de page après les tours, UNE
ligne, mobile compris : « Terminer le bon » (secondaire, à gauche) et « Signer »
(contour orange, à droite) ; bon terminé : « Rouvrir pour corriger » + « Signer ».
Le libellé secondaire n'est jamais tronqué, « Signer » prend la place restante
(vérifié à 393, 360 et 320 px, e2e fiche.spec). Nom de groupe invisible
(role="group", aria-label « Fin du bon »).


## Fin du bon : « Terminer » et « Signer » à parts égales (Manu 08/12/2026)

« Pourquoi pas uniquement Terminer ? pourquoi de tailles différentes ? » : le
bouton s'appelle « Terminer » (nom accessible « Terminer le bon »), comme le
bouton de validation de la confirmation (titre « Terminer KER-xxxxx ? »
inchangé). Deux moitiés exactement égales (grille 2 colonnes, 48 px) :
« Terminer » à gauche, « Signer » à droite ; bon terminé : « Rouvrir » (nom
accessible « Rouvrir pour corriger », le libellé complet ne tient pas dans une
moitié à 320 px) et « Signer ». Ordinateur : même paire, 22rem, à droite.
Test : largeurs égales à 1 px près à 393, 360 et 320 px (e2e fiche.spec).

## « Ajouter un tour » en texte orange (Manu 08/12/2026)

En-tête de la section Tours : « + Ajouter un tour » en texte et icône
--brand-outline (orange de « Signer » : #A25001 clair, #FD8008 sombre ;
≥ 4,5:1 sur le fond de page dans les deux thèmes, test contrast.test), sans
contour ni fond au repos ; fond très léger seulement à l'appui ; 48 px. Les
autres boutons « ajouter » ne changent pas (critique impeccable en attente).

## Lettre envoyée en signature (incident bêta du 08/12/2026, KER-03016)

Sur la bêta, une lettre envoyée par e-mail restait modifiable et « Signer »
restait proposé : un retour de 12 t a été ajouté après l'envoi. Version React :
- la lettre ouverte est RELUE dès l'envoi (signal `onSignatureChange` du
  lanceur de signature, aussi après signature sur place et annulation) ;
- signature engagée (statut « envoyée », document créé, enregistrement sur
  place) = lecture seule (use-lv-editor : `enSignature`), comme une signée ;
- à la place de « Terminer » / « Signer » : état dans la page « Envoyée en
  signature le JJ/MM à HH:MM à <contact> (<e-mail>) », bouton « Relancer ou
  annuler » (feuille existante « Signature déjà en cours » : renvoyer le lien,
  annuler et recommencer) ;
- un double toucher sur « Envoyer par mail » n'envoie qu'une fois (garde
  pendant l'envoi + rien si la feuille est déjà fermée) ;
- Mes lettres : une lettre envoyée n'est pas cochable (déjà le cas) ;
  Aujourd'hui rouvert : bon neuf (déjà le cas, ouvrir_bon ne reprend que
  « en cours »).
- Démo fidèle au worker : envoi => « envoyée » + heure + document ; annulation
  => « à signer ».
Garde-fous SERVEUR manquants (à décider par Manu, rien de modifié) :
1. worker `signature.par_mail` : refuser (409) une lettre déjà « envoyée » ou
   avec un document Documenso, après `SELECT … FOR UPDATE` ;
2. migration 0045 : étendre le verrou de 0027 (lettre signée immuable) aux
   lettres « envoyée » / en enregistrement : refus d'INSERT / UPDATE / DELETE
   sur bon.tours, bon.tour_lignes, bon.lv_prestations, bon.ligne_photos et sur
   les champs de saisie de bon.lettres_voiture (le worker garde la main sur les
   colonnes de signature).


## Signature : verrou, un seul envoi, annulation toujours possible (Manu 08/12/2026)

Accords : « 1 ok, 2 ok mais il faut prévoir d'annuler une signature qui a planté ».
- 0045 (base) : bon en signature (statut « envoyee », document attaché, envoi
  « sending » ou enregistrement « recording ») = refus, pour l'appli
  (authenticated / anon), de tout ajout / modification / suppression de tours,
  lignes, prestations, projets, de la modification / suppression de photos et
  de tout champ de la lettre : « Ce bon est parti en signature : annulez la
  demande pour le modifier. » Ajouter une photo reste permis (hors document
  signé, même règle que pour une lettre signée depuis beta.35 : écart assumé
  avec la demande initiale, à confirmer par Manu). Lettre signée : protection
  existante inchangée (RLS 0004 + 0027). Worker et fonctions SECURITY DEFINER
  non concernés.
- Worker : réservation atomique avant Documenso (2 demandes = 1 envoi, 409),
  libération si Documenso échoue, envoi interrompu libéré après 10 min,
  annulation qui aboutit toujours (« supprime » / « absent » / « injoignable »).
- Cas de signature plantée et sortie :
  1. Documenso en échec / délai dépassé à l'envoi par mail : lettre libérée
     tout de suite (modifiable).
  2. Worker arrêté en plein envoi par mail : « envoi en cours » libéré
     automatiquement après 10 min ; « Annuler la demande » à tout moment.
  3. E-mail jamais reçu par le client : « Relancer » ou « Annuler la demande ».
  4. Travail de signature sur place en erreur : 3 tentatives puis abandon
     automatique (document supprimé, lettre « à signer ») ; repris après un
     redémarrage du worker.
  5. Signature sur place bloquée : nettoyage automatique après 15 min ;
     « Annuler la demande » à tout moment.
  6. Document supprimé / expiré chez Documenso : « Annuler la demande »
     aboutit quand même (et le dit) ; expiration automatique à 7 jours.
  7. Documenso ne répond pas à l'annulation : annulation locale faite, message
     « si le client reçoit un lien, il doit l'ignorer ».
  Bureau : même bouton sur n'importe quelle lettre (droits du worker).
- Reste possible : si le worker s'arrête APRÈS que Documenso a créé et envoyé
  le document mais AVANT d'en noter le numéro, le client peut recevoir un lien
  orphelin ; la lettre, elle, est libérée après 10 min.
- Bêta (front/, beta.38.2) face au verrou : champs de l'en-tête = échec
  silencieux (la valeur saisie n'est pas enregistrée, revient au rechargement) ;
  tours = alerte « Enregistrement impossible : Ce bon est parti en signature… » ;
  lignes = « Ligne non enregistrée pour le moment (hors ligne ?) ».

## Type de document AIPR (0046)

« AIPR » ajouté aux documents du chauffeur (même formulaire : numéro facultatif,
échéance, recto / verso), aide « valable 5 ans », échéance dans la fiche
chauffeur du bureau. Bêta : l'affiche « Document » (libellé inconnu), sans casse.

## Passe de finition impeccable (Manu 08/12/2026 : « impeccable, lance sur tout »)

Points de la critique du 08/12 traités :
1. Tour replié sur UNE ligne (~56 px) : « Tour n°1 · Lieux à choisir · Enrobé à
   chaud 0/10 1 benne » ; un lieu manquant se dit (« Chargement à choisir »),
   jamais « Choisir… » ; l'article distingue les tours.
2. Client (et contact) : « Modifier » sur la ligne du libellé, le menu « ⋮ » à
   côté du champ disparaît : le nom tient sur toute la largeur.
3. Titres de tour au même niveau que les titres de section (16 px semi-gras).
4. Une seule manière d'ajouter (components/app/add-text-button) : texte et « + »
   orange sans contour ni fond (modèle « Ajouter un tour » choisi par Manu) pour
   Ajouter un tour, Ajouter une ligne, Ajouter (créneau, nom accessible
   « Ajouter un créneau ») et Ajouter (prestation, « Ajouter une prestation »).
5. Fiche : « Modifier » + chevron, sans crayon.
6. Résumé : client en 16 px semi-gras ; retour à la ligne équilibré (pas de mot
   isolé) ; créneaux insécables.
7. Mes lettres : barre de sélection toujours affichée, « Tout sélectionner »
   rangé dedans (case à gauche), « Signer » grisé de même forme (contour), icône
   d'annulation grise quand inactive.
8. « Envoyée en signature » : nom du contact dans la phrase, e-mail sur sa ligne
   (tronqué proprement).
9. Autres écrans (bureau : tableau de bord, lettres, clients, sites / doublons,
   chauffeurs, fiche chauffeur) relus : rien de plus à reprendre en finition.
Écartées ou laissées à Manu : libellés de la barre de navigation du bas
(décision de navigation, hors finition) ; pas de second « Ajouter un tour » en
bas de liste (une action, une place).


## Échelle typographique unique (impeccable, Manu 08/12/2026)

« Il doit y avoir une cohérence dans la taille des polices ! » Constat
(inventaire rendu, iPhone et ordinateur) : boutons de 12 à 16 px, actions
orange 13 px, libellés 13 / 14 px, titres de section 16 px comme les titres de
carte, texte de 12 à 16 px. Cause : les jetons --fs-* de src/index.css étaient
restés aux valeurs du registre (texte 13 px) alors que les pages utilisaient
text-base / text-sm.
Échelle retenue par impeccable (mode « Operate », lecture en extérieur) :
titre de page 24 / 600 ; titre de section 18 / 600 ; titre de carte,
sous-partie et libellé (« Tour n°1 », « Aller », « Chargement », « Date »)
16 / 600 ; texte, valeurs, champs, boutons et actions en texte orange 16 /
400-500 ; intertitre de liste 14 / 600 ; secondaire 14 / 400 ; pastilles et
barre du bas 12 ; tableaux du bureau (rôle dense) 14. Jetons : src/index.css
(--fs-*), rôles nommés : lib/typo.ts. « Ajouter un tour » = 16 / 500 orange :
même taille que « Chargement », plus léger, sous « Tours » (18).

## Barre du bas sans pastille (Manu 08/12/2026, avis d'impeccable)

Plus de pastille derrière l'onglet actif, même fond que la barre ; l'onglet
actif = icône et libellé orange (--brand-outline) ET libellé affiché en
semi-gras (second repère : WCAG 1.4.1, pas la couleur seule). Libellés 12 px.

## Bon envoyé : « Terminer » + « Relancer ou annuler » (Manu 08/12/2026)

À la place de « Terminer » / « Signer », même largeur : « Terminer » (gris) ouvre
le bon suivant sans rien modifier ; « Relancer ou annuler » (contour orange).
Envoi / enregistrement en suspens : « Annuler la demande » à droite. Signé :
« Terminer » seul.

## Visionneuse unique, reprise de kertec.fr (Manu 08/12/2026)

Source : kertec-cc-worktrees/ui-refonte-pro/app/src/features/viewer (lecture seule).
- Repris tel quel : kind.ts (formats, texte, XML), zip.ts (ZIP sans compression),
  viewer-lazy.tsx (chargée à la demande, préchargée au repos), viewer-types.ts,
  pdf-view.tsx (pages empilées, dessinées à l'approche), viewer.tsx (en-tête noir
  « ‹ 2 / 5 › » + 20 px + télécharger + fermer, sans boucle, gestes, clavier, Échap
  ferme d'abord le menu, focus rendu, URL d'objet révoquées à la fermeture),
  lib/file-delivery.ts (partage mobile / téléchargement ordinateur).
- Adapté : dialogue Radix composé dans viewer.tsx (src/components/ui intact),
  confirmation de suppression de l'appli, jetons du projet, marges par env(),
  PDF.js déjà dépendance du projet (6.5.438, même version que kertec.fr ; worker
  .mjs de même origine comme avant, useWasm: false) ; pas d'aperçu PDF DICT.
- Cibles de l'en-tête : 44 px comme la référence (exception assumée à la règle
  48 px) ; en-tête hors échelle typographique (titre 16 px, compteur 14 px).
- Branchée : Mes documents (« Montrer », recto / verso, aussi hors session),
  photos des lignes (suppression seulement si linePhotos.canDelete, jamais sur un
  bon envoyé ou signé), fiche chauffeur du bureau (« Voir », admin seul, URL
  signée lue en mémoire), PDF des lettres (remplace l'ancienne fenêtre).
- CSP /react/ inchangée : img-src blob: OK ; connect-src sans blob: -> une photo
  en attente d'envoi est lue dans la file, jamais par fetch d'URL d'objet.

## Retouches du 08/12/2026 au soir (retours iPhone de Manu)

- Page « Aujourd'hui » renommée « Bon » (le titre mentait quand la date du bon
  n'est pas celle du jour), numéro dessous ; le BOUTON « Aujourd'hui » du champ
  Date reste (c'est une action). « Mes lettres de voiture » devient « Liste ».
- Barre du bas chauffeur : Bon, Liste, Documents, Réglages. Onglet « … » supprimé
  côté chauffeur (il ne contenait que ces 4 pages + « Se déconnecter », déjà dans
  Réglages > Compte). Les documents ne sont plus qu'à un endroit (l'onglet) : le
  lien est retiré de Réglages. Bureau : inchangé (3 raccourcis + « Plus », menu
  des 12 sections, seul accès mobile à Projets, Clients, Mes documents…).
- Barre du bas (impeccable) : liens de navigation (aria-current) et non onglets ;
  libellé sous CHAQUE icône, 14 px (plancher du texte secondaire, pas 16 : la
  barre est un repère, elle doit rester plus calme que le contenu), icônes 24 px,
  cibles 56 px ; actif = orange + semi-gras, sans pastille.
- Bascule Chauffeur / Bureau de l'en-tête (mobile) : plus de pastille grise ;
  vue active = icône + libellé orange semi-gras, l'autre = icône grise seule.
- Anneau de focus : clavier SEULEMENT. Après un toucher, WebKit et Chromium
  laissaient l'onglet touché focalisé et :focus-visible (anneau orange
  « intermittent »). html[data-saisie] (lib/input-modality.ts) passe à
  « clavier » sur Tab / flèches hors champ, à « pointeur » sur tout toucher ou
  clic ; l'anneau est transparent en mode pointeur sauf dans les champs. Couleur
  = couleur du texte, 2 px (l'orange est réservé au contour des boutons
  principaux). Test : focus-toucher.spec.
- Tour replié : le résumé passe sous « Tour n°x », en entier (plus de « … »).
- Plus aucun texte utile sous 14 px : pastilles de liste, actions de glisser,
  « Avant / Après » des photos, sens du récapitulatif, nom de fichier de la
  visionneuse. Restent sous 14 px : le compteur de photos (pastille de 16 px,
  masqué aux lecteurs d'écran), la mention « PDF » de la miniature (10 px, sous
  l'icône) et les touches de raccourci clavier (ordinateur).

## Listes sans « ⋮ », documents refaits (Manu 08/12/2026, nuit)

- Listes (lettres chauffeur, lettres bureau, documents, fiches bureau sur
  mobile) : plus de bouton « ⋮ » ni de menu flottant. Téléphone : glisser la
  ligne vers la gauche révèle les actions (composant commun
  `components/app/swipe-row.tsx` : seuil 40 %, aucune action automatique, une
  ligne ouverte à la fois, toucher la ligne ouverte la referme). Ordinateur :
  icônes au survol (cartes) ou visibles dans la ligne (tableaux). Lecteurs
  d'écran : les mêmes actions en boutons masqués à l'œil. Indice du geste : la
  première ligne s'écarte une fois par appareil (jamais en mouvement réduit).
- Documents : ligne = vignettes (recto devant, verso derrière) + type court +
  échéance « Valable jusqu'au » (orange < 60 j, rouge « Expiré depuis le »,
  pastille). Toucher = visionneuse ; glisser = Modifier puis Supprimer (rouge).
- Écran d'un document dans la page (`#/mes-documents?doc=<id>|nouveau`), plus de
  tiroir : type choisi d'abord puis fixe ; un bouton par face (sélecteur du
  téléphone, accept="image/*,application/pdf", sans capture) ; vignette =
  visionneuse ; « Retirer le verso » libellé et confirmé ; échéance avec l'aide
  du type ; enregistrement automatique et état d'envoi lisible.
- Onglets @fluid sans pastille partout (lib/tabs-style.ts) : actif orange et
  semi-gras. Page « Documents » (plus « Mes documents »).
- Démo : spécimens de chaque type pour le profil de démonstration.

## Barre du bas, titres, icônes (Manu 08/12/2026, nuit)

- Barre du bas rétablie sur le modèle de Manu (onglets @fluid) : onglet actif =
  icône + libellé sur une ligne, orange, semi-gras, sans pastille ; inactifs =
  icône seule (nom accessible). La variante « libellé sous chaque icône » (non
  demandée) est retirée.
- Jetons communs barre du bas / bascule Chauffeur-Bureau (styles/brand.css,
  lib/tabs-style.ts ONGLETS_TAILLES) : --onglet-icone 24 px, --onglet-texte 16 px.
- Plus de titre de page visible sur Bon, Liste, Documents, Réglages (h1 réservé
  aux lecteurs d'écran, PageHeader hideTitle) ; sur le bon, le numéro est le h1
  visible (« Bon » masqué devant), 24 px (20 px sous 380 px de large) ; sans
  numéro : « Numéro attribué… ». Bureau : titres inchangés.
- Page du bon : le menu « … » (une seule entrée, « Annuler la lettre », dans tous
  les états modifiables) devient une icône directe (rond barré, comme dans la
  liste), masquée en lecture seule.
- Icônes : Bon = notebook-pen (aussi sur la carte du tableau de bord), Documents = id-card.

## « Annuler la lettre » = poubelle ; « rien de flottant » précisé (Manu 09/12/2026)

- L'action « Annuler la lettre » est dessinée par une POUBELLE rouge partout (tête du
  bon, glisser chauffeur et bureau, survol, tableaux, barre de sélection). Le
  comportement ne change pas : annulation avec motif et confirmation, numéro conservé,
  lettre visible dans « Annulées », rien de supprimé en base. Libellés inchangés
  (« Annuler la lettre » / « Annuler ») : « Supprimer » reste réservé aux vraies
  suppressions. Le rond barré ne marque plus que l'ÉTAT annulé (bandeau, liste vide).
- « Rien de flottant » : interdit = menus et barres d'action flottants. Admis, liste
  nommée du test de garde : en-tête, barre du bas, menu de gauche ; fenêtres d'outil
  métier (visionneuse plein écran, recadrage d'une photo de document, documents hors
  réseau de l'écran de connexion, marqués data-outil-metier / data-viewer, et leur fond
  tant qu'elles sont ouvertes) ; confirmations ; messages temporaires.

## Glisser, indice, documents simplifiés, « Informations » (Manu 09/12/2026)

- Glisser : icônes seules (nom accessible conservé), 64 px par action ; ordre de gauche
  à droite = destructif d'abord, action principale au bord droit : lettres poubelle,
  PDF, signer ; documents supprimer, modifier ; fiches bureau idem. Même ordre au survol
  et dans le tableau du bureau.
- Indice : la première ligne fait un sursaut à chaque ouverture de la liste tant que la
  personne n'a jamais réussi un glisser sur l'appareil (clé locale
  `kerlam.glisser-reussi`, lib/swipe-hint.ts) ; jamais en mouvement réduit, pendant une
  saisie ou un défilement. Ni poignée ni bord permanent. ⓘ permanent tout à droite de la
  ligne des onglets (lettres) et de « Ajouter un document ». À 360 px (bureau, avec la
  loupe) : marges des onglets réduites, zone tactile du ⓘ 40 × 48 px (dans l'écran).
- Documents : type + échéance + photos. Plus de numéro ni de libellé, ni saisis ni
  affichés (liste, écran, visionneuse, bureau) ; « Autre » : nom facultatif (colonne
  libellé), « Autre » par défaut. Colonnes gardées en base, valeurs existantes non
  effacées (champs absents des mises à jour).
- Page du bon : « Fiche du bon » devient « Informations », titre hors de la carte comme
  « Tours », bouton Replier / Modifier sur la même ligne.

## Retouches du 09/12/2026 (icônes, partage, panneaux du bas)

- Icônes d'action : tout bouton-icône (Button size="icon") porte son icône à la taille de
  référence (--onglet-icone, 24 px) ; poubelle de la barre de sélection rouge (atténuée
  si rien n'est coché) ; « Signer » de cette barre avec le stylo du « Signer » du bon.
- Partage : icône seule « Partager mes documents » juste à droite de « Ajouter un
  document » (avis du skill impeccable : regrouper les actions, l'aide ⓘ à part) ;
  bureau : icône seule « Partager les documents ».
- Panneaux du bas (components/app/sheet.tsx) : hauteur du contenu (80 % au plus de la
  zone visible), toute la feuille défile dans une enveloppe intérieure (rien ne passe
  sous le titre) ; poignée de 48 px : bas = fermer, haut = agrandir sous l'en-tête si
  le contenu dépasse, sinon léger rebond (avis du skill impeccable) ; croix agrandie.
- Confirmations : croix pour renoncer, un seul bouton d'action (annulation des lettres,
  « Terminer », confirm() : supprimer, arrêter un partage, se déconnecter…).

## Uniformisation par briques partagées (Manu + skill impeccable, 09/12/2026)

- Briques uniques (src/components/app) : SectionHeader, TextAction (orange ; « danger »
  rouge), AddTextButton, BackAction (retour, neutre), IconAction (24 px, neutre / marque /
  danger), Sheet, SwipeRow, confirm(). Test de garde : components/app/briques.test.ts.
- « Replier / Modifier / Détails », « Modifier » (client, contact), « Inverser »,
  « Changer de type », « Renvoyer le code » : orange (même brique que « + Ajouter un tour »).
- Documents du bureau : mêmes briques que l'onglet Documents du chauffeur (liste, glisser,
  écran dans la fiche, sélecteur, partage) ; vignettes et visionneuse par URL signées.
- Menu « Plus » du bureau : panneau Sheet (croix, poignée).
- Tableau complet et propositions : KERLAM/Claude/bon-kerlam-uniformisation-2026-12-09.md.

## Lot du 09/12/2026 midi (Manu)

- Annulation : plus de catégorie (Doublon / Erreur / Autre), un seul champ « Motif (facultatif) » ;
  les catégories existantes sont effacées en base. « Annulées » affiche le motif s'il existe.
- Poubelle dans l'en-tête de tout bon encore annulable, y compris « terminé, à signer » ;
  jamais sur un bon signé, annulé ou envoyé en signature.
- Documents : noms longs partout (liste unique `DOC_TYPES`), nom sur sa propre ligne ;
  vignette de la page 1 des PDF (`.thumb.jpg`, pdfjs) à l'envoi, dans la liste et le partage ;
  plus de « Propriétaire » au bureau.
- Fiches : « NOM Prénom » pour tous.
- Lettres au bureau : chauffeur sur chaque ligne ; recherche par morceaux (`lib/logic/recherche.ts`),
  sans accents ni casse, sur chauffeur, client, numéro, date, projet, contact, camion.

## Liste : états en interrupteurs, barre d'outils (Manu 09/12/2026, partie A)

- « À signer / Signées / Annulées » : trois interrupteurs indépendants (aria-pressed), orange = affiché,
  gris = masqué ; au moins un allumé ; « À signer » seul par défaut ; choix mémorisé sur l'appareil
  (`STORAGE.local.lvEtats`, lecture / écriture protégées). États mélangés : lignes triées par date,
  chaque ligne porte son état ; une lettre annulée n'a ni case ni geste.
- Barre d'outils (`ListToolbar`) : case « tout cocher », recherche toujours visible (aussi côté
  chauffeur), poubelle, « Signer N » en action texte ; n'agit que sur les lettres à signer.

## Uniformisation visible (Manu 09/12/2026, partie B)

Un jeu de styles court et fermé, une brique par rôle (src/components/app) :
titre de page / section (aussi titre de panneau, 18) / libellé ; `BrandButton` (principal, contour
orange, ton « danger » rouge) ; `SecondaryButton` (contour gris 1 px) ; `TextAction` (orange, icône
20 px DEVANT, obligatoire, rouge si destructive) ; `BackAction` (gris, navigation) ; `IconAction`
(24 px, cible 48 px, tableaux compris) ; champ = `nativeControlClass` (recherche comprise) ; `<select>`
sans apparence du navigateur, chevron dessiné (brand.css) ; `CARTE` / `LIGNE` (surface.ts) ;
`Etiquette` (état : texte 14, point de couleur si attention, plus de pastille) ; `ListToolbar` +
`ListSearch` + `StateToggles` ; `Sheet`, `confirm`, toasts inchangés. Pages : pile `gap-4`, cartes `p-4`,
lignes `px-4 py-3`, côté chauffeur largeur `max-w-2xl`. Garde : `briques.test.ts` (« une seule variante
par rôle »).

## Page d'ouverture et tours (Manu 09/12/2026)

- Ouverture : Bon la première fois (rien de mémorisé, valeur illisible ou inconnue), puis la dernière
  page visitée dans la vue (`STORAGE.local.dernieresPages`, { chauffeur, bureau }, onglet seulement).
  Bureau : Tableau de bord par défaut, même reprise. Un lien direct (#/…) reste prioritaire ; la
  bascule Chauffeur / Bureau garde son accueil (inchangée).
- Tours : plus de titre « Aller » ; Chargement / Déchargement directement sous « Tour n°N », « Retour »
  inchangé. Le PDF et le récapitulatif de signature gardent « Aller / Retour » (tour avec retour).

## Chargement, dernière vue, contours, clavier (Manu 09/12/2026, iPhone)

- Bouton « Nouvelle lettre de voiture » de la Liste supprimé (chauffeur et bureau, tous états) : il
  n'était masqué qu'une fois le bon vierge détecté, donc visible pendant le chargement. État vide =
  simple texte (EmptyState sans cadre ni pictogramme). Page générique « Rien pour le moment » retirée
  (jamais atteinte). Documents : squelettes tant que le serveur n'a pas répondu (plus de faux
  « Aucun document »). Démo : `&lent=MS` simule une réponse lente (tests « pendant le chargement »).
- Dernière vue : lettres, annulées, clients, contacts, projets, camions, chauffeurs (bureau) copiés
  dans le stockage local à chaque succès réseau, clé = empreinte du compte ; réinjectés périmés à
  l'ouverture (affichage immédiat, rafraîchissement silencieux) ; vues des autres comptes effacées à
  l'ouverture d'un compte ; tout effacé à la déconnexion. Documents : cache IndexedDB existant.
- Contours : champs encadrés (.champ, Input / Textarea / Combobox du registre, barre de recherche)
  1 px --field-border au repos, focus = un contour de 2 px couleur du texte ; bouton secondaire au
  contour des champs. Garde : briques.test.ts.
- Panneau du bas : clavier ouvert = hauteur de toute la zone visible, sans marge de sécurité du bas.

## Face ID et reconnexions (Manu 09/12/2026)

- Cause confirmée par test (faceid-maj.spec) : une mise à jour annoncée pendant la demande Face ID
  était appliquée aussitôt (l'écran de connexion est toujours « calme ») ; le bouton restait en
  chargement sans limite. Désormais : connexion en cours (Face ID, code, Google) et ouverture de
  session = « occupé », jamais de mise à jour pendant ce temps ; une mise à jour déjà en attente est
  appliquée avant toute connexion ; Face ID limité à 60 s (« Face ID n'a pas répondu. Réessayez. »).
- Ancienne session de test (« bonr-auth-token ») reprise une fois si la définitive manque, puis
  toutes les clés « bonr… » des stockages local et de session effacées (pas les bases IndexedDB).
- Journal local des arrivées sur la connexion (`bon_journal_connexion`, 20 entrées, date + raison :
  pas-de-session, session-expiree, deconnexion-volontaire, erreur-reseau), sans écran de lecture.
- Ancienne installation /react/ (non fait, nginx) : son service worker /react/sw.js reçoit une
  redirection 301 à chaque contrôle, refusée pour un script de service worker ; il reste actif et
  peut servir l'ancienne interface de test depuis son cache. Remède proposé : dans le vhost, AVANT
  la redirection de /react/, `location = /react/sw.js` servant (no-cache) un petit script qui se
  désinscrit (`self.registration.unregister()`), vide ses caches et renvoie ses fenêtres vers `/`.

## Tours et listes de choix (Manu 09/12/2026)

- « + Ajouter un tour » : chargement ET déchargement du tour précédent (site, adresse, position,
  chantier), jamais le retour ni les lignes.
- Articles : ceux (article + unité, jamais la quantité ni les photos) du DERNIER aller vers le site
  de déchargement choisi, sur les lettres de l'utilisateur ; changer le site de déchargement les
  remplace. Le choix du chargement ne reprend plus rien pour l'aller (la reprise du retour est
  inchangée). Une adresse sans chantier nommé ne sert jamais de référence.
- Listes de choix : « Les plus utilisés » (5 au plus) en tête, mutualisés par client (compteurs
  0050 : le chauffeur d'abord, puis les collègues pour ce client ; sans client ou sans historique :
  ses plus utilisés tous clients) ; client / contact / projets du Bon et lieux des tours ;
  chauffeur de la lettre au bureau ; mémorisés hors ligne (dernière vue). Articles non mutualisés.
- Adresses posées sans chantier : propres à leur bon (plus de « Chantiers récents », plus
  d'adresses libres dans la complétion, donc plus d'étoile « Garder comme site ») ; chantier nommé
  sans adresse : « Ici » enregistre l'adresse de la position sur le chantier.
- « Inverser » : icône seule à droite de « Chargement ». Licences : fichier généré à la construction.

## Mission urgente iPhone (Manu 09/12/2026)

- Panneaux du bas : contenu défilant hors du glisser du tiroir (`data-vaul-no-drag`), poignée vers
  le haut = agrandir toujours, pied (boutons) hors de la zone qui défile, clavier ouvert = toute la
  zone visible ; autoremplissage iOS aux couleurs du thème.
- Signature : depuis un bon, aucun choix (contact du bon sur une ligne) ; choix seulement pour une
  signature groupée aux contacts différents. « Signature du client » en plein écran, récapitulatif
  entier, « Valider » inactif sans tracé.
- Reprises (lettre neuve) : première prestation de la dernière lettre (quantité, unité, matériel),
  enregistrée sur un bon neuf ou vierge sans prestation ; chargement du dernier tour de la dernière
  lettre du chauffeur proposé sur le tour vide ; articles du dernier aller vers le site de
  déchargement AVEC quantité et unité. Ne plus retirer une reprise sans demande explicite.
- 0051 : `utilisateurs.exclu_statistiques` (compte n° 1), lettres ignorées dans « Les plus utilisés ».

## Position demandée avant l'appareil photo (09/12/2026)

Retour de Manu sur iPhone : « Il m'affiche ça après la prise sans me demander de débloquer le gps ».
La demande de position partait dans le même toucher que l'ouverture de l'appareil photo, qui
recouvrait la page : pas d'invite. Le panneau s'ouvrait aussi sur l'état annoncé par
`navigator.permissions` (peu fiable sur Safari iPhone). Aligné sur KERTEC : `lib/logic/geoloc.ts`
(demande dans le geste, aucun délai externe autour de l'invite, rien de « refusé » mémorisé, seule
une position obtenue est retenue le temps de la page). Première photo : invite, puis appareil
(directement si le geste est actif, sinon « Prendre la photo »). Refus réel (code 1) : panneau avec
l'aide du seul appareil (Safari ou appli de l'écran d'accueil, Android, ordinateur). Délai ou
indisponible : photo sans lieu, message discret. « Ici » et « Près de moi » : message selon le code.

## Panneaux du bas au-dessus de la barre de menu (09/12/2026)

Manu : « passe au-dessus du menu pour ne pas choquer », puis « Non pour tout c'est bien ». Sur
téléphone, la brique `components/app/sheet.tsx` pose tout panneau sur le bord haut de la barre de
menu (hauteur mesurée, encoche comprise), qui reste visible ; le prolongement de rebond de vaul
sous le panneau est retiré dans ce cas (il recouvrait la barre). Inchangés : signature du client
en plein écran, clavier ouvert (barre masquée), ordinateur. Retour chargé v2 : filet pleine
largeur identique à celui du bloc Retour, icône de retour (↩) à la place du « + ».

## Barre de menu nette sous un panneau (09/12/2026)

Manu, capture iPhone : « Le paneau masque le menu ? » (barre floutée et assombrie par le voile).
`components/app/sheet.tsx` arrête le voile au bord haut de la barre et pose sur la barre un calque
transparent sans filtre : un toucher ferme le panneau sans changer d'onglet. Calque et voile
raccourci gardés 600 ms après la fermeture (animation). Inchangés : plein écran, clavier, ordinateur.

## Barre de menu cliquable sous un panneau (09/12/2026)

Manu : « Le menu doit rester cliquable ! » (refus du calque qui fermait sans changer d'onglet).
Calque retiré. La barre (`app/shell/bottom-bar.tsx`) porte `pointer-events-auto` (la modale met
`pointer-events: none` sur body) et `aria-live="off"` (aria-hidden, utilisé par la modale, épargne
les éléments aria-live : barre lisible aux lecteurs d'écran, sans annonce). Un toucher sur un
onglet est un toucher hors du panneau : fermeture habituelle (mêmes effets : fiche rapide =
saisie enregistrée ; motif d'annulation = effacé, rien d'annulé), puis navigation. Voile toujours
arrêté au bord haut de la barre. Le piège à focus de la modale reste : au clavier, la barre ne
s'atteint pas par Tab tant que le panneau est ouvert (comportement d'avant).

## PDF de la lettre de voiture : maquette v12 (10/12/2026)

`worker/app/templates/lv.html` = gabarit v12 tel quel (logo SVG Sarpanch embarqué). pdf.py fournit
date en toutes lettres, un créneau par ligne (« de 7 h 00 à 16 h 00 »), quantités avec espace
insécable, numéro de trajet (aller et retour comptés chacun, sans libellé), « non renseigné »
pour une valeur absente, et plus aucun tiret long (le récapitulatif avant signature affiche
désormais les horaires au même format). Photos : MINIATURES seulement (`….thumb.jpg`, bucket
photos-lignes), chemins dans le contexte (empreinte), images lues au rendu ; absente ou illisible
= ignorée. Signature : inchangée dans son principe, le champ Documenso est MESURÉ sur l'ancre
#doc-signature placée dans l'espace réservé sous le nom (tests 0, 1, 8, 14 et 30 trajets ;
repère rouge sur les rendus réels).

## Signature plein écran, lieux du nouveau tour (10/12/2026)

Manu : « Le panneau de signature, il ne va pas jusqu'en haut ». Cause : depuis 182706, le plein
écran prenait la hauteur « agrandi » (zone visible moins l'en-tête de 3,5 rem et l'encoche) ; il
couvre désormais tout l'écran, contenu décalé sous l'encoche, « Valider » en bas.
Manu : « si il y a un retour ça doit être comme l'aller. Si il n'y a pas de retour ça doit être
inversé ». `lieuxDuTourSuivant` (tour-prefill) : précédent avec retour = lieux de l'aller ; sans
retour = inversés (site, adresse, position). Articles : règle inchangée (dernier aller vers le
site de déchargement du nouveau tour). Premier tour et précédent sans lieu : inchangés.

## Panneau « Signer » à une action, filtre des états (10/12/2026)

Manu : « On clique ça envoie ! », « un bouton signer sur place et signer par mail côte à côte ».
Plus d'onglets ni de bouton unique : un bloc par signataire, « Sur place » (icône signature) et
« Par mail » (avion en papier) en deux moitiés égales ; aucun dialogue de confirmation, seul le
bouton est désactivé pendant l'envoi. Sans e-mail : bloc grisé, « E-mail manquant ».
Filtre : « liste déroulante comme le filtre de KERTEC » (carte KERTEC : contrôle résumé + cases
appliquées aussitôt). Brique `components/app/multi-filtre.tsx` : champ à l'apparence d'une liste
déroulante, panneau commun de cases, au moins un choix, mémorisé par compte (empreinte de
l'e-mail). Une lettre cochée qui sort de la liste est décochée.

## Menu du bureau regroupé (Manu 09/12/2026, réclamé le 10/12)

Bureau : Lettres · Clients · Entreprise · Réglages. Clients = Clients, Articles, Prestations, Sites
et chantiers (Sites puis Projets) ; Entreprise = Équipe (Chauffeurs + Utilisateurs par e-mail,
interface seule), Documents (même source que la fiche client), Camions. Tableau de bord et Planning
retirés (anciennes adresses vers Lettres) ; anciennes adresses des écrans redirigées vers leur
section (`routes.ts` REDIRECTIONS). Ordinateur : menus dans la barre du haut, bascule à droite,
sommaire à ancres à gauche (bureau). Téléphone : barre du bas à 4 menus, plus de « Plus ».
Briques : `components/app/page-section.tsx` (sections, repli mémorisé, recherche par morceaux,
sommaire), `components/app/menu-lien.tsx`.

## Documents d'entreprise et de clients (migration 0052, Manu 10/12/2026)

Accord de Manu le 10/12/2026 (« ne met pas les vieux doc. vas y go »). Tables
`bon.documents_partages` (portée `entreprise` ou `client`, type, libellé, dates, chauffeur pour
l'attestation de louageur) et `bon.documents_partages_fichiers` (album de 1 à 30 fichiers,
feuilletés dans la visionneuse) ; bucket privé `documents-entreprise`, chemin
`d/<document>/<fichier>.jpg|pdf` (+ `.thumb.jpg`). Écriture : bureau seul. Le dossier d'un client
suit le client conservé après une fusion (`bon.client_effectif`). Une seule source : Entreprise >
Documents et la fiche du client lisent les mêmes lignes. Côté chauffeur : onglet Documents, sous
ses propres documents, en lecture seule et consultable hors réseau (`partages-store.ts`).

## Documents : client du bon, Partages, partage de tout, vignettes PDF (Manu 10/12/2026)

- Lecture (migration 0053, « Je vois aussi les docs des autres chauffeurs ? ») : un document lié
  à un chauffeur n'est lisible que par CE chauffeur et par le bureau ; sans chauffeur : tout
  compte actif. Même règle sur la ligne, ses fichiers et les objets du stockage (donc les liens
  signés). Compte -> fiche : même e-mail, sans tenir compte de la casse ni des espaces (règle des
  documents chauffeur, 0037). Fonctions `bon.doc_partage_lisible`, `bon.doc_partage_doc_lisible`,
  `bon.doc_partage_objet_lisible` (toujours vrai ou faux, jamais inconnu).
- Partie Clients du chauffeur (« si un client est en cours on n'affiche que le client si pas de
  client on n'affiche rien des clients ! ») : seul le dossier du client du bon ouvert par l'onglet
  Bon ; sans bon en cours ou bon sans client, la partie Clients disparaît (ni titre ni message).
  Filtre d'AFFICHAGE, pas une règle de base. L'onglet Bon publie son bon et son client
  (`lib/offline/bon-courant.ts`), mémorisés par compte comme les vues mémorisées (empreinte de
  l'e-mail, vidés à la déconnexion) : même règle hors réseau. Bureau : tous les dossiers.
- Section Partages (« Passe la section partage a la fin et repliee stp. ») : tout en bas, repliée
  par défaut (`PageSection` + `useRepli(cle, true)` : on mémorise qu'elle a été DÉPLIÉE), nombre de
  partages affiché une fois repliée.
- Partage (« Permet de sélectionner tous les docs en partage pas que les chauffeurs. ») : la
  sélection propose aussi, non cochés, les documents d'entreprise et de clients que l'écran
  montre (`partagesAffiches`, même liste que l'écran). Worker : `doc_ids` peut mêler les deux
  sortes ; création refusée si l'auteur ne peut pas lire un document (règle de 0053) ; sans
  document personnel, le partage est celui de son auteur. Page publique : titre + une face par
  fichier (`f1`, `f2`… feuilletables), lus dans `documents-entreprise`. Pas de migration 0054
  (le worker lisait déjà ces tables).
- Vignettes PDF (« Pourquoi les PDF sont pas de miniature ? ») : 1re page rendue au dépôt par
  PDF.js, 360 px, JPEG 0,75, enregistrée en `<fichier>.thumb.jpg` comme une photo ; icône
  seulement pendant le chargement ou sans vignette. Le bureau ne télécharge plus les originaux
  pour afficher la liste (miniatures seules) ; le chauffeur garde les originaux en cache pour le
  hors réseau. Rattrapage des 14 PDF déjà déposés : script serveur (pypdfium2, même gabarit),
  vignettes seules, sans écraser.

## « Télécharger » : téléchargement direct sur ordinateur (Manu 10/12/2026)

Symptôme : sur Mac / Safari, « Télécharger » ouvrait la feuille de partage (aucun « Enregistrer
sur le Mac »). Cause : « partage de fichiers possible » pris pour « mobile ». Correctif porté de
kertec.fr (de6042e) dans `lib/file-delivery.ts` : `isMobileDevice(env)` pure, `currentDeviceEnv()`
seul lecteur de l'appareil, décision unique `deliveryModeFiles` (partage seulement si blob en
main ET mobile ET partage de fichiers possible ; sinon téléchargement ; inconnu = ordinateur).
Visionneuse : « Ce document » et « Tous (n) » (ZIP) passent par elle. iOS : partage appelé
synchroniquement dans le toucher, annulation = rien, autre échec = téléchargement. `sharePdf`
(inutilisé) retiré. Reste un partage VOLONTAIRE : « Envoyer le lien » du partage de documents
(lien, pas fichier).

## Vue chauffeur : seulement SA propre attestation, même avec le rôle bureau (Manu 10/12/2026)

« dans l'appli chauffeur on est d'accord que les gens qui on bureau ne voient que leur doc ? ».
La base (0053) renvoie tout à un compte qui a le rôle bureau : dans la vue CHAUFFEUR, l'écran et
la sélection d'un partage ne gardent une attestation nominative que si c'est celle de la fiche
chauffeur liée au compte (même e-mail) ; fiche inconnue = aucune. Fiche mémorisée par compte
(`publierMaFiche` / `useMaFiche`, `lib/offline/bon-courant.ts`) pour le hors réseau. Vue bureau :
tout, inchangé. Constat sur la version 20261210-144332 : les trois attestations (toutes chez
Franciliane) restaient visibles, le filtre « client du bon » ne les distinguait pas.

## Bureau en cartes, proposition A (Manu 10/12/2026, après-midi)

- « Saute les menus de gauche il sont inutile » : plus de sommaire ; page centrée, 1 100 px au plus.
- « Il faut mieux delimiter chaque section » : `PageSection` dans une `SectionsPage` = carte bordée,
  en-tête entier qui replie (chevron, titre, nombre en pastille), recherche en 1re ligne de la
  carte ; `SousSection` pour le 2e niveau (Documents : Entreprise puis un dossier par client ;
  Sites et chantiers : Projets). La section Partages du chauffeur garde l'en-tête Replier / Déplier.
- « les nouveau et ajouter sont tous diferant !!! » : brique `AjouterButton` (contour, sans « + »),
  libellé typé `Ajouter ${string}`, dans l'en-tête (droite sur ordinateur, dessous sur téléphone),
  visible repliée ; la section s'ouvre sur l'élément ajouté (`ouvrirSur`). Sites : bouton placé
  dans l'en-tête de la carte par un emplacement (`useEmplacementAction`).
- « C'est pas la meme chause ? » : « Ajouter une personne », fiche unique (nom, prénom, mobile,
  e-mail, rôle), compte PUIS fiche chauffeur, compte annulé si la fiche échoue, e-mail déjà pris
  refusé (`personne-logic.ts`). Aucun mail : un compte est une ligne de liste blanche.
- Migration 0054 : `roles` ajouté à la vue `api.utilisateurs` (colonne Accès vide, création
  impossible). Lecture : bureau ou son propre compte ; écriture : bureau (inchangé).
- « Eneleve le titre de la page » : titres de Lettres, Clients, Entreprise, Réglages réservés aux
  lecteurs d'écran (Documents garde le sien).
- « Pourquoi le bandeau ne respecete pas la charte graphique ? » : `MenuLien` inactif = icône
  seule grise 24 px (cible 48 px, nom au survol et lu), menu ouvert = icône + libellé orange ;
  la bascule Chauffeur / Bureau suivait déjà cette règle.
- Réglages : blocs déjà bordés, communs à la vue chauffeur, laissés tels quels (la vue chauffeur
  ne devait pas changer).

## Essai du nouveau scanner : Scanic, caméra dans la page, lampe (Manu 10/12/2026)

« Le truc pour cadrer n'est pas fou ... on ne peut pas zoomer pour recadrer ... rien n'existe deja
fait ? » puis « ok » ; « la prise de photo ne permet pas de mettre le flash ».
- Bibliothèque : Scanic 1.8.0 (MIT, 17/11/2026, aucune dépendance), version figée. Son cœur
  WebAssembly est refusé par la CSP du site (script-src 'self', sans 'wasm-unsafe-eval') dans
  Chromium : Scanic bascule de lui-même sur son implémentation JavaScript (prouvé par les tests
  sous la CSP exacte). Détecteur « ml » jamais utilisé (2 Mo depuis un CDN), hors précache.
  react-easy-crop (MIT) écarté : rectangle fixe, sans coins ni redressement.
- Derrière l'interrupteur Réglages > « Nouveau scanner (essai) » (rôle bureau, éteint par
  défaut, mémorisé sur l'appareil, `lib/scanner-essai.ts`) ; éteint = scanner actuel inchangé.
- Détection : seuil de confiance 0,65, aire minimale 8 %, cadre de l'image refusé, seconde passe
  à seuils bas (faible contraste), 4 s au plus ; sinon coins aux bords.
- Écran plein écran (`scanner-essai/cadrage-essai.tsx`, outil métier admis) : coins de 48 px,
  loupe, zoom à deux doigts, déplacement, pivot, « Reprendre » / « Valider ». Image redressée
  plafonnée à 2 000 px puis circuit actuel (rendu couleur, JPEG 0,85, vignette 360 px ; partagés :
  préparation actuelle).
- Caméra dans la page (`camera-essai.tsx`) : bouton Lampe si la piste annonce `torch`.
- Poids : démarrage inchangé (+1 Ko), précache 3,77 Mo -> 3,87 Mo ; cadrage 94 Ko (39 Ko gzip)
  et caméra 4 Ko, chargés à la demande.

## Scanner essai : cartes plastifiées (Manu 10/12/2026, soir)

« Le calibrage auto a du mal mais ca fonctionne », « carte plastifié ». Mesure sur 48 cartes
FABRIQUÉES (format 85,6 × 54 mm, coins arrondis, reflet, fond proche, bureau encombré, biais,
main, faible lumière ; `tests/e2e/helpers/cartes-essai.ts`), sous la CSP du site :
8/48 coins justes à 3 % près avant, 44/48 après (`tests/e2e/mesure-cartes.spec.ts`, seuils ≥ 40/48,
≥ 5/8 par scène, écart médian ≤ 1,5 %).
- Candidats : droites de l'image (Hough orientée par le gradient, contours en COULEUR sur l'image
  lissée, `lib/logic/scanner-lignes.ts`) assemblées en quadrilatères, plus les passes de Scanic
  (brute, lissée, faible contraste toujours ; trois autres seulement sans candidat excellent).
- Note (`lib/logic/scanner-note.ts`) : appui des quatre côtés sur un vrai bord (gradient fort ET
  changement de couleur de part et d'autre : un trait fin du fond ne compte pas), format carte
  ou A4 pour départager seulement (poids 0,2, tolérance élargie en biais), taille, côtés
  cohérents ; classement rapide (16 points par côté) puis note complète des 16 meilleurs.
- Doute : meilleur candidat rentré de 2 % et « Bords incertains : vérifiez les coins. » ; rien de
  plausible : coins aux bords, comme avant. Délai maximal inchangé (4 s).
- Essayé et non retenu : affinage des côtés à quelques pixels (aucun gain mesuré) ; détecteur ML
  de Scanic et cœur WebAssembly (CSP du site, chargement externe).

## Scanner essai : icônes seules et croix discrète (Manu 10/12/2026, soir)

« lampe oui par contre ne laisse que les icone st !! pas besoin d'ecrir phototeque fichier /// au
pire met un i » ; croix discrète en haut à droite : « non c'est bien ». Prise de vue : Photothèque,
Fichiers, Lampe, Photo en icônes seules (56 px, noms accessibles inchangés, nom au survol), lampe
allumée = icône pleine + bouton de marque (contour) + aria-pressed, éteinte = lampe barrée ; « i » (brique
InfoPopover) = légende des quatre icônes. Prise de vue et cadrage : croix de 48 px en haut à droite
(style de la visionneuse, sous l'encoche), à la place du bouton « Fermer ». Plein écran conservé ;
Reprendre, Pivoter, Valider gardent leur texte. Aucun changement de comportement.

## Scanner de documents pour tous ; cadrage en icônes (Manu 10/12/2026, 21 h 49)

« t'as pas gardé la emem logique pour l'ecran d'apres !! ppour les icone. Vas y tu peux la deplyer
pour tout le monde ».
- Cadrage : Reprendre, Pivoter, Valider en icônes seules (56 px, noms accessibles inchangés), « i »
  (InfoPopover) avec la légende ; Valider (bouton de marque) à droite ; croix et messages inchangés.
- Le scanner (prise de vue dans l'appli, lampe, Photothèque, Fichiers, cadrage Scanic) est le
  parcours NORMAL pour tous les rôles et toutes les entrées de documents (recto, verso, Remplacer,
  fiche chauffeur côté bureau, documents d'entreprise et de clients). Interrupteur « Nouveau scanner
  (essai) » retiré des Réglages ; l'ancienne valeur (`bon_scanner_essai`) est effacée au démarrage
  (`effacerAncienInterrupteurScanner`, coquille). Photos avant / après et signature : inchangées.
- DETTE (suppression à décider plus tard) : l'ancien recadrage `ScannerDialog` (scanner.tsx) et
  `engine-choice.ts` ne sont plus appelés nulle part ; laissés en place pour garder ce changement
  petit (`exportScan` et `THUMB_SIDE` de scanner.tsx restent utilisés).

## Scanner : format imposé par le type de document (Manu 10/12/2026, nuit)

« j'ai l'impression que ca a applati mes docs ! », « plus large que haut en proportion ! ».
Cause : la taille de sortie était tirée des côtés du cadre VUS EN BIAIS (Scanic `extractDocument`,
comme l'ancien `outputSize`) ; une carte inclinée de 35° sortait à 2,01 au lieu de 1,59.
Règle (« permis et carte ne garde que le format carte », « cqc carte aipr a4 et autre A4 », CACES
« soit a4 … soit la bande de 21 de large par 10 de haut », « jamais en 4 bandes ») :
- permis, carte conducteur, carte CQC : carte 85,6 × 54 ; AIPR, Autre, documents partagés : A4 ;
  CACES : A4 ou bande 210 × 99, la plus proche du rapport réel.
- La géométrie ne choisit QUE l'orientation (portrait / paysage, « Pivoter » respecté) et, pour un
  CACES, A4 ou bande : rapport réel du rectangle estimé depuis la perspective des 4 coins (Zhang et
  He, point principal au centre ; focale supposée 0,6 diagonale si la photo ne la donne pas).
  Seuil CACES 1,77 (mesuré : A4 ≤ 1,73, bande ≥ 1,81 jusqu'à 55° de biais).
- Redressement par notre `warpPerspective` à la taille du format (≤ 2000 px), plus par Scanic.
- `lib/logic/format-document.ts` ; aucun sélecteur, aucun texte nouveau.
- Non prévu (question restée sans réponse) : CACES au format carte ; il sortirait en bande.
- Documents déjà déposés : non régénérés.

## Photo d'origine en sauvegarde (Manu 10-11/12/2026)

« on peut garder aussi la photo d'origine en backup ? », « stockage en BDD uniquement pas sur le
tel », « oui pas de partage ! backup que pur les developeur », « yes ca me va. . Attaché au doc que le
chquffeur voit ». Accord migration 0055 : « Oui » (11/12, 0 h 15).
- Stockage privé « documents-originaux » (0055), au MÊME chemin que le fichier cadré (face recto /
  verso, ou fichier d'album). Aucune colonne en base. L'appli peut seulement déposer : une règle
  INSERT, aucune règle de lecture, liste, modification ni suppression ; le partage public ne signe que
  les deux autres stockages. Lecture technique par la clé de service uniquement.
- Dépôt accepté seulement pour une face qui existe encore (chauffeur : les siennes ; admin : documents
  chauffeur et de fiche ; bureau : fichiers d'album). Face remplacée, document supprimé, fichier
  retiré : l'original part dans bon.storage_purge (déclencheurs), vidée par le worker existant.
- Choix par défaut (modifiables) : 3000 px au plus, JPEG 85, orientation appliquée, sans métadonnées ;
  aussi pour les images de la Photothèque ; aucun pour les PDF.
- Appli : l'original est préparé pendant le cadrage (3 s au plus d'attente, sinon la face part sans
  lui), mis en file JUSTE APRÈS sa face (même file hors réseau des documents), effacé du téléphone
  après envoi, doublon (409) ou refus. Seul le réseau absent le fait attendre ; tout autre échec est
  abandonné en silence : il ne bloque jamais la face ni la suite de la file. Bureau (fiche chauffeur,
  documents partagés) : envoyé après l'enregistrement, sans l'attendre, sans file hors réseau.
- Déconnexion : la file est vidée (règle existante), un original encore en attente est perdu.
- Préalable vérifié avant production : dépôt avec la seule règle INSERT sur storage-api v1.60.4 (même
  version que la production), par storage-js (upsert false) ; étape CI « Stockage » conservée.
- Correction d'un rendu précédent : les fichiers ne sont pas sur le disque du serveur mais sur le
  stockage S3 d'OVH (backend de storage-api) ; la sauvegarde de nuit ne copie que la base.

## Règle des bons : « Valider », un seul bon ouvert (Manu 11/12/2026), migration 0056 (non appliquée)

« A la place de terminer on met vailder. Et tant qu'on a pas cliqué sur valider ou signer pas de
nouveaux bon meme si on change de jours. », « on retombe indéfiniment sur le meme bon tant qu'il
n'est pas signe ou validé », « le bon prepare arrive dans la liste et on peut l'ouvrir en cliquant
dessus », « pas possible de valider sans client date. Ok sans contact complet ou tour. », « La date
ne bouge pas mais est signalée en orange. », « 2 bons ouvert, il faut valider le plus ancien. »
- Ouverture (bon.ouvrir_bon, 0056) : le bon « en cours » le PLUS ANCIEN du chauffeur (ordre de
  création), quelle que soit sa date, avec ou sans tour, hors bons préparés par le bureau ; sinon un
  bon neuf daté du jour à l'heure de Paris (bon.date_paris). Plus de bon neuf le lendemain. Un bon
  préparé n'est plus ouvert d'office : il reste dans la liste du chauffeur. Le paramètre « nouvelle »
  de l'API ne crée plus de bon en plus (la démo le garde comme raccourci des tests seulement, chemin
  absent de l'appli depuis le 09/12).
- « Terminer » devient « Valider » partout où le chauffeur le lit. Valider exige client et date
  (contrôle dans l'écran, puis en base) ; contact et tours facultatifs. Après Valider, le bon suivant
  s'ouvre (comportement conservé). Un bon validé se rouvre pour correction (« Rouvrir pour corriger »,
  inchangé) tant qu'aucune signature n'est engagée ; signé : immuable (inchangé).
- Inchangés : date jamais modifiée automatiquement, mention orange et bouton « Aujourd'hui », annulation
  d'un bon par la poubelle, verrou par chauffeur, numérotation.
- Non traité : la valeur par défaut de la colonne date_etablissement reste en heure universelle (seul
  bon.ouvrir_bon utilise l'heure de Paris).

## Démarrage sur réseau faible ou absent (Manu 13/12/2026)

« Le site n'etait pas censé fonctionner sans reseau ? Avec un faible reseau data j'ai une page
blanche », « Ou noir ». Accord : « Go pour les 2 » (appli, puis compression du serveur).
Causes vérifiées : /assets/config.js demandé au réseau à chaque ouverture et bloquant (ni en cache
ni précaché) ; au bout de 8 s, le garde-fou supprimait service worker et cache puis rechargeait (4 Mo
à retélécharger sur le même réseau) ; hors réseau, « Configuration indisponible » ; appels de
démarrage sans délai maximal.
- Configuration : gardée par le service worker (cache d'abord, rafraîchie en arrière-plan ; une
  configuration changée est prise à l'ouverture suivante). Retenu plutôt que l'intégrer à la
  version : elle reste la propriété du serveur (aucun risque de publier une mauvaise configuration
  construite sur le Mac). Téléphone déjà installé : tant que l'ancien service worker est actif, la
  configuration vient du réseau comme avant ; dès la nouvelle version active, elle est gardée.
- Garde-fou (boot-guard.js) : plus JAMAIS d'effacement parce que le réseau traîne ou manque. Au bout
  de 6 s sans démarrage : « Le réseau est lent. L'application s'ouvrira dès qu'il répondra. » et
  « Réessayer » (simple rechargement). Effacement (service worker + nos caches, un seul rechargement)
  seulement sur une vraie erreur d'un de nos fichiers d'appli (introuvable ou erreur d'exécution) ;
  la configuration n'en fait pas partie.
- Écran de démarrage écrit dans index.html (logo KER gris, LAM orange, « Ouverture… », fond clair ou
  sombre selon le thème), sans script en ligne (CSP) ; police du logo copiée dans public/fonts.
- Délai maximal de 6 s (lib/delai-demarrage) : au-delà, sur le terrain, l'utilisateur croit l'appli
  plantée ; en dessous, une 4G chargée (2 à 4 s) basculerait à tort.
  - session : jeton à rafraîchir qui traîne : session enregistrée sur le téléphone ;
  - profil : dernier profil connu de ce compte, puis celui du serveur dès qu'il répond ; sans profil
    connu, on attend (jamais « non autorisé » à tort) ;
  - ouverture du bon : bon local « Numéro attribué à la connexion » (pré-remplissage et horaires
    1,5 s au plus), RIEN créé par l'appli ; la réponse du serveur, quand elle arrive, est reprise (le
    bon en cours connu du serveur, règle 0056) et la saisie faite entre-temps lui est rattachée.
    Aucun bon en plus. Afficher hors réseau le bon en cours connu (avec ses tours) : non fait,
    question ouverte (les tours ne sont pas gardés sur le téléphone).

## iPhone en mode avion : plus de chargement sans fin (Manu 13/12/2026, 11 h 03)

« Ca ne fonctionne pas hors reseau » (capture : deux cartes grises, sans en-tête ni barre du bas).
- Écran vu : `SessionLoading` (app/router.tsx, état de session « loading », deux lignes de
  `LoadingState`), présent dans l'ancienne et la nouvelle version.
- Cause 1 : la session supabase est rangée sous la clé « undefined » (supabase-client.ts,
  `storageKey: STORAGE.supabaseAuth ?? undefined` : un undefined explicite remplace la clé par
  défaut). Le repli local du matin cherchait `sb-…-auth-token` : jamais trouvé. Avec un jeton expiré,
  supabase-js tente de le rafraîchir (jusqu'à 30 s) : squelette, puis écran de connexion.
  La clé n'est PAS changée (sinon tout le monde serait déconnecté) : le repli lit la clé réelle
  (`cleSession`). À traiter un jour avec une migration des sessions.
- Cause 2 : sans réseau, supabase-js émet « INITIAL_SESSION » sans session ; l'appli le prenait
  pour une déconnexion. Ignoré quand une session est enregistrée sur le téléphone ; seul
  « SIGNED_OUT » déconnecte. La session est rafraîchie au retour du réseau.
- Cause 3 (onglet Bon) : la fiche chauffeur attend une requête mise en pause hors réseau
  (« Ouverture de la lettre… » sans fin). Repli sur la fiche connue du téléphone (mémorisée par
  l'onglet Bon et l'onglet Documents) ; inconnue : message, jamais de bon créé sans chauffeur.
- Délais : mode avion déclaré (navigator.onLine faux) : session du téléphone tout de suite ; serveur
  muet : 3 s si une session est enregistrée (6 s sinon) ; ensuite « démarrage dégradé » : les
  appels suivants n'attendent plus que 0,3 s. Rien de connu : « Pas de réseau. Ouvrez
  l'application une première fois avec du réseau. » et « Réessayer ».
- Inchangé : la règle des bons (0056) ; hors réseau, le bon affiché reste le bon local « Numéro
  attribué à la connexion » (garder le bon complet et ses tours : en attente des choix de Manu).
- Tests : API simulée servie par le serveur de prévisualisation des tests (tests/e2e/helpers/
  api-simulee.ts, uniquement si BON_E2E_CONFIG) pour un démarrage réel hors démo, WebKit compris.

## Bon sur le téléphone : une journée sans réseau (Manu 13/12/2026), migration 0057 (non appliquée)

Décisions : « le chauffeur a raison ! Le bureau est sur le futur et le chauffeur sur le present. » ;
« Il peut valider sans reseau. Pas envoyer en signature » ; « le bureau ne peut pas annuler un bon en
cours d'un chauffeur » et « le bureau ne peut pas envoyer a signer un bon non validé! » ; « on a deja
le bandeau en haut qui previent si pas enregistré! » ; « max le jour. ».
- Moteur (lib/offline/bon-journal.ts pur, bon-local.ts, stockage IndexedDB `<base>-bon`) : copie du bon
  (lettre, tours, lignes) par compte, mise à jour à chaque réponse du serveur ; journal persistant des
  saisies (création, modification, suppression, validation, ouverture du bon suivant), par compte, y
  compris le bon provisoire. Écran = copie + saisies en attente (rebasage). Envoi dans l'ordre au retour
  du réseau, toutes les 30 s et à la connexion. Couche de données (data.ts, hors démo) branchée dessus :
  l'écran des tours n'a pas été réécrit.
- Identifiants : tour, ligne et bon créés sur le téléphone = identifiant NÉGATIF provisoire (jamais
  confondu avec ceux du serveur) + uid ; créations idempotentes côté base (api.creer_tour / creer_ligne,
  0057) : un envoi rejoué ne crée jamais de doublon. Correspondances gardées sur le téléphone.
- « Le chauffeur a raison » : ses modifications sont rejouées APRÈS celles du bureau (champ par champ :
  le bureau garde ce que le chauffeur n'a pas touché). Un tour supprimé par le bureau que le chauffeur
  modifie (ou dont il modifie une ligne) est rétabli ; une ligne supprimée par le bureau qu'il modifie
  est recréée.
- Valider sans réseau : au journal ; le bon suivant s'ouvre en provisoire (« Numéro attribué à la
  connexion ») ; au retour : validation, puis bon.ouvrir_bon (règle 0056), puis la saisie provisoire
  rattachée, dans l'ordre (plusieurs validations dans la journée : dans l'ordre). Aucun bon en plus.
- Saisie refusée par le serveur : mise de côté (jamais bloquante), dite au chauffeur (bandeau, avec le
  numéro du bon, « J'ai noté »), signalée au serveur (bon.saisies_refusees) ; le bureau la voit dans le
  bon concerné (même bandeau, sans nouvel écran). L'ancienne file (autres fiches) ne bloque plus non plus.
- Compte : saisies rattachées à l'empreinte du compte ; jamais envoyées sous un autre ; reprises à son
  retour. Les écritures d'avant cette version (sans compte) sont reprises par le premier compte connecté.
- Un seul écran actif par navigateur (Web Locks) : « Application ouverte ailleurs », « Utiliser ici ».
- navigator.storage.persist() demandé à la connexion, sans message.
- Photo d'une ligne créée sans réseau : reste en file jusqu'à l'enregistrement de la ligne.
- Signature : refusée sans réseau, ou si des saisies du bon ne sont pas parties, avec un message ; le
  bureau ne peut pas envoyer un bon en cours de chauffeur (contrôle de l'appli ; voir question worker).
- Lectures : tant que des saisies attendent, ou 30 s après une panne constatée, la copie du téléphone
  répond tout de suite (pas d'attente du serveur muet). « Load failed » (Safari) reconnu comme panne.
- Questions ouvertes : voir le rendu (worker pour la règle de signature, bon préparé, durée de vie des
  saisies mises de côté).
