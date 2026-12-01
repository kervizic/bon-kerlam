# Changelog

Format inspiré de [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/),
versionnage [SemVer](https://semver.org/lang/fr/). Ce journal ne décrit QUE ce
qui est réellement livré.

## [0.1.0-beta.38.2] - 2026-12-01

### Corrigé
- **Page blanche après une mise à jour.** Cause : certains modules (data.js,
  supabase-client.js, photo-queue.js…) étaient importés SANS version alors que le
  serveur les sert « immutables 1 an » : un app.js neuf pouvait démarrer avec un
  data.js ancien resté en cache -> import impossible -> page blanche jusqu'à un
  rechargement manuel. Désormais **une seule version de build** (`?v=<rev>`) sur tous
  les modules et styles, changée à chaque mise en ligne (script
  `scripts/bump_asset_version.py`, contrôle en CI) : jamais de mélange N / N+1.
- Mise à jour automatique : rechargement UNE fois, au moment sûr : hors champ actif
  ET **après l'enregistrement des saisies en attente** (plus de perte de la dernière
  saisie). Garde-fou de démarrage : si un de nos fichiers échoue avant le démarrage,
  récupération immédiate (désinscription du service worker + vidage des caches +
  rechargement unique, sans boucle).
- « Mes documents » de l'admin n'affiche plus (et ne met plus en cache) les
  documents des chauffeurs : uniquement les siens.
- **Type d'un document changé par erreur** : toucher une pastille de type en
  modification changeait et enregistrait le type (permis d'Andy passé en FCO / FIMO,
  remis en « Permis de conduire » en prod). En modification, le type est affiché (pas
  de pastilles ; « Changer de type » avec confirmation) ; à la création, la pastille
  choisie est bien sélectionnée. Ouvrir / fermer sans rien toucher n'enregistre rien.
  « Enregistré » discret dans l'en-tête.

### Changé
- **Suppression d'un document depuis la liste** (Mes documents et fiche Chauffeur) :
  téléphone : glisser la carte vers la gauche -> Corbeille rouge (même geste que les
  lettres, rien d'automatique) ; ordinateur : petite corbeille au survol de la carte ;
  toujours confirmée (« Supprimer ce document ? »). Plus de gros bouton rouge dans la
  fenêtre d'édition (petite corbeille dans l'en-tête).
- **« + Retour » intuitif** : bouton pleine largeur sous les lignes de l'aller,
  « + Retour chargé : <déchargement> → <chargement> » (grisé tant que les lieux ne
  sont pas remplis), infobulle ⓘ. Avec un retour, le tour affiche deux blocs titrés
  « Aller : A → B » et « Retour : B → A » (corbeille sur le bloc Retour).
- **Recto + verso ensemble** : miniatures côte à côte sur la carte d'un document ;
  « Montrer » affiche les deux faces (côte à côte sur grand écran, l'une sous l'autre
  sur téléphone), zoom indépendant sur chacune.
- Types : **« Carte CQC (FCO/FIMO) »** et **« Carte conducteur (chronotachygraphe) »**.
- Entrée « Documents des chauffeurs » retirée de Réglages, du menu latéral et du menu
  Plus, ainsi que son ancienne adresse (les documents sont dans la fiche Chauffeur).
- Fiche Chauffeur : champs « Échéance FCO / code 95 » et « Échéance carte conducteur »
  retirés (doublon des documents) ; échéances affichées en lecture seule depuis les
  documents (Carte CQC, Carte conducteur) pour l'admin. Colonnes conservées en base
  (encore lues par les alertes du tableau de bord et /worker/alertes ; vides en prod).

### Ajouté
- **Documents d'une fiche chauffeur sans compte** (chauffeur sans accès à l'appli) :
  l'admin ajoute / modifie / supprime ses documents depuis la fiche.

### Base de données
- Migration **0038** (additive, down avec garde-fou) : documents_chauffeur.chauffeur_id
  (document de compte OU de fiche), chemins c/<fiche>/…, contrôle et plafond adaptés,
  dépôt storage des documents de fiche = admin seul ; RLS inchangée dans sa forme
  (documents de fiche : admin seul ; bureau sans admin et anon refusés).

### Tests
- E2E mise à jour N -> N+1 (WebKit iPhone + Chromium, service worker, PWA standalone
  simulée, en-têtes de cache de prod) : pas de rechargement pendant une saisie,
  rechargement unique après enregistrement, N+1 cohérente, aucune page blanche ; et
  sans service worker (cache HTTP seul).
- E2E suppression (glissement tactile WebKit iPhone, survol souris Chromium), type
  verrouillé en modification, documents (recto + verso ensemble, zoom indépendant,
  fiche sans compte, échéances en lecture seule, menus), aller / retour (bouton, blocs).
- SQL 0038 (fiche : admin seul, propriétaire unique immuable, chemins, plafond,
  cascade + purge, down).

## [0.1.0-beta.38.1] - 2026-12-01

### Ajouté
- **« Documents » dans la fiche Chauffeur** (écran Chauffeurs, administrateur
  uniquement ; le bureau ne voit toujours pas les documents). Cartes par document
  (miniature, n°, expiration, pastille), visionneuse, et l'admin peut **ajouter,
  modifier, supprimer** un document pour ce chauffeur (même parcours que « Mes
  documents » : photo / galerie / PDF, scanner, recto / verso). Le document reste au
  chauffeur, qui le voit dans « Mes documents ». Les documents sont ceux du compte
  du chauffeur (même e-mail) ; une fiche sans compte l'indique.

### Changé
- L'ancien écran admin « Documents des chauffeurs » (Réglages, menu) est remplacé
  par un raccourci vers l'écran Chauffeurs.

### Base de données
- Migration **0037** (additive, down fourni) : INSERT / UPDATE des documents par le
  propriétaire OU l'admin (bureau sans admin refusé, anon refusé, propriétaire
  immuable) ; dépôt storage dans le dossier d'un autre = admin ; RPC admin
  `api.documents_compte_chauffeur(chauffeur)`.

### Tests
- SQL : admin crée / modifie pour un chauffeur, chemins, propriétaire immuable,
  bureau / autre chauffeur / anon refusés, RPC (casse de l'e-mail, fiche sans
  compte, vide hors admin), down. Test beta.36 mis à jour (l'admin peut modifier).
- E2E WebKit iPhone + Chromium : section Documents de la fiche, ajout (PDF CACES) /
  modification / suppression par l'admin, propriétaire = le chauffeur, fiche sans
  compte, bureau sans documents, ancienne adresse redirigée.

## [0.1.0-beta.38] - 2026-12-01

Inclut beta.37.1 (jamais déployée seule) : lignes vides jamais imprimées.

### Ajouté
- **Aller / Retour dans un tour.** Le tour reste l'aller (chargement A → déchargement
  B, ses lignes). Sous l'aller, un bouton discret **« + Retour »** ajoute une section
  Retour au même tour : trajet **B → A repris automatiquement**, affiché en lecture
  (jamais ressaisi ; il suit l'aller si on modifie une extrémité ou si on fait
  « Inverser »). Le retour a **ses propres lignes d'article** (1re ligne vide affichée
  d'office comme beta.37, photos possibles) et sa corbeille (confirmation simple
  seulement si une ligne est remplie ou porte une photo).
- **Reprise (beta.34) au retour** : les lignes du retour se pré-remplissent depuis le
  dernier chargement fait au lieu B (aller ou retour d'un autre tour), seulement si
  elles sont vides ; jamais d'écrasement. Les lignes reprises gardent leur unité.
- **Enchaînement (beta.37)** : le tour suivant est chargé en **A** si le tour
  précédent a un retour (camion revenu au point de départ), sinon en **B**. Même
  règle côté serveur (trigger) ; la proposition de la dernière adresse de chantier
  en livraison (beta.28) ne s'applique qu'après un aller simple.
- **PDF + récap de signature** : un tour avec retour s'affiche en deux transports
  consécutifs, « Aller » A → B puis « Retour » B → A, chacun avec ses lignes
  (libellé discret). Sans retour : rendu identique.

### Changé
- **Unité par défaut « benne »** pour toute nouvelle ligne d'article (aller et
  retour). Les lignes reprises gardent leur unité d'origine.

### Corrigé
- Sélecteur de lieu : « Utiliser cette adresse » enregistrait l'adresse tapée **en
  minuscules** (le texte de recherche était passé en minuscules). Le texte saisi est
  désormais gardé tel quel (prod au 01/12 : aucune adresse concernée).

### Base de données
- Migration **0036** (additive, rejouable, down fourni avec garde-fou) :
  `tours.avec_retour` (défaut false), `tour_lignes.sens` ('aller' | 'retour', défaut
  'aller', contrôlé) ; normalisation NULL → défaut (annulation d'actions antérieures
  à 0036) ; vues `api.tours` / `api.tour_lignes` recréées ; RPC
  `dernier_chargement_lignes` : un retour A → B charge en B ; trigger de
  pré-remplissage des tours mis à jour ; index partiels. RLS, immuabilité des
  lettres signées et photos (0033) inchangées.

### Tests
- SQL : colonnes et défauts, contrôle du sens, normalisation (undo), RPC (retour
  charge en B, aller seul en A, exclusion du tour, adresse normalisée, retour
  supprimé ignoré), RLS, lettre signée non modifiable, pré-remplissage A/B, down +
  garde-fou.
- Worker : transports Aller / Retour, contexte inchangé sans retour, rendu HTML,
  `build_context` (PDF + récap) avec ligne vide du retour non imprimée.
- JS : unité par défaut, sens des lignes, enchaînement A/B, lieu de chargement du
  retour, reprise du retour sans écrasement.
- E2E WebKit iPhone + Chromium (`scripts/e2e_retour.py`, clair + sombre) : scénario
  chantier → Veolia (gravats), + Retour (sable), Inverser, récap Aller / Retour, tour
  suivant chargé au chantier, reprise du retour, suppression avec confirmation,
  photo sur une ligne du retour.

### Déploiement
- Migration 0036 → worker (TEMPLATE_VERSION change : **prewarm**) → front.

## [0.1.0-beta.37.1] - 2026-11-30

### Corrigé
- **Ligne d'article vide non imprimée.** Une ligne enregistrée mais sans nature ni
  quantité (photo prise sur la ligne vide d'office, ligne vidée après coup, « + Ligne
  d'article » laissé vide) n'apparaît plus sur le PDF ni dans le récapitulatif de
  signature (même contexte worker). Une ligne avec seulement une nature ou seulement
  une quantité reste imprimée. Les photos de ces lignes sont conservées.

### Technique
- Worker seul : filtre SQL + `pdf.lignes_imprimables()`. Gabarit `lv.html` inchangé :
  TEMPLATE_VERSION identique, pas de prewarm. Contexte identique pour les lettres sans
  ligne vide (aucun re-rendu inutile) ; seules les lettres concernées (3 non signées en
  prod au 30/11, aucune signée) sont re-rendues à la demande.
- Front inchangé (reste 0.1.0-beta.37), aucune migration.

### Tests
- Worker : filtrage (vide, nature seule, quantité seule), contexte inchangé pour les
  lignes remplies, `build_context` (PDF + récap) sans la ligne vide, filtre SQL présent.

## [0.1.0-beta.37] - 2026-11-30

### Ajouté
- **Ligne d'article affichée d'office.** Un tour ajouté avec « + », le tour vide
  affiché à l'ouverture d'une lettre (et tout tour encore sans ligne) montrent
  directement une première ligne d'article vide. Comme le tour vide : **non
  enregistrée tant qu'elle est vide**, absente du PDF et du récapitulatif, aucun
  champ rouge, rien de bloquant. Une nature ou une quantité saisie l'enregistre
  (avec le tour s'il ne l'était pas encore). « + Ligne d'article » est conservé pour
  les lignes suivantes (tant que la ligne vide est là, il la cible au lieu d'en
  créer une deuxième).
- **Photo sur la ligne vide** : l'icône appareil photo est utilisable tout de
  suite ; la ligne (et au besoin la lettre et le tour) s'enregistre alors
  automatiquement pour rattacher la photo. Une ligne portant une photo n'est jamais
  remplacée par la reprise du dernier chargement.

### Changé
- **Lieu de chargement = lieu de déchargement du tour précédent, côté appli.** À
  l'ajout du tour n°N (N ≥ 2), le site ou l'adresse de chantier de déchargement du
  tour N-1 (s'il est renseigné) devient le lieu de chargement, modifiable. Ce
  pré-remplissage déclenche la **reprise des lignes du dernier chargement à ce lieu**
  (beta.34) : la ligne vide d'office est remplacée par les lignes reprises (exemple :
  tour 1 Cemex → Veolia, « + » → tour 2 au départ de Veolia avec « 1 benne DIB »).
  Une saisie manuelle n'est jamais écrasée (ligne saisie, chargement changé à la
  main, changement de lieu pendant la requête). Le tour n°1 est inchangé. Le trigger
  serveur beta.28 reste en place (même règle si le chargement n'est pas fourni) et
  garde la proposition de la dernière adresse de chantier en livraison : aucun
  conflit. « Inverser » inchangé. Aucun nouveau message.
- Le tour vide d'ouverture devient un tour réel **sur place** (même carte) au premier
  choix ou à la première saisie, sans re-rendu.

### Tests
- JS : ligne brouillon, enregistrement seulement avec nature ou quantité, tour
  précédent, chargement repris (site, adresse + GPS, rien si pas de livraison).
- E2E WebKit iPhone + Chromium (`scripts/e2e_tours.py`, clair + sombre) : ligne vide
  visible sans rien enregistrer ; tour 1 Cemex → Veolia puis « + » → chargement
  Veolia + lignes reprises ; ligne vide absente des données du récap ; Inverser ;
  saisie manuelle jamais écrasée ; photo sur la ligne vide → lettre, tour et ligne
  enregistrés.
- Démo : un ancien chargement au départ de Veolia (lettre signée KER-03040) ; le
  récap démo reflète les tours et lignes réellement enregistrés.

### Déploiement
- Front seul (aucune migration, worker inchangé).

## [0.1.0-beta.36.1] - 2026-11-28

### Retiré
- Documents réglementaires **bureau** de la migration 0011 (permis + catégories, FCO,
  carte conducteur, CACES : panneau de la fiche Chauffeur, alertes associées du
  tableau de bord, réglage « retard carte conducteur »). Jamais utilisés en
  production (0 ligne, 0 fichier) ; remplacés par « Mes documents » (beta.36).
- Worker : `/alertes` ne renvoie plus la clé `documents` ; `/chauffeur/{id}/depart`
  renseigne seulement la date de sortie (plus de scans bureau à purger).

### Base de données
- Migration **0035** (down fourni : recrée 0011 à l'identique) : suppression des 5
  tables, 5 vues api, `alertes_documents`, `purge_documents_chauffeur`, policy storage
  `chauffeur_docs_bureau`. Garde-fou : échec si une table contient une ligne.
  Conservés : bucket `chauffeur-docs` (PNG de diagnostic des signatures en échec,
  service_role), `bon.chauffeurs.date_sortie`, réglages.

## [0.1.0-beta.36] - 2026-11-27

### Ajouté
- **Mes documents** (Réglages, menu Plus, menu latéral) : permis de conduire, carte
  conducteur, FCO / FIMO, CACES (plusieurs, catégorie libre), Autre (libellé libre).
  Recto + verso facultatif, date d'expiration et n° facultatifs. Carte par document
  avec miniature, date d'expiration et pastille discrète (orange < 60 j, rouge si
  expiré) : affichage seul, aucune notification, aucun rappel. Enregistrement
  immédiat (pas de bouton de validation).
- Prise : appareil photo, galerie ou PDF (10 Mo max). **Mode scanner** après chaque
  photo : 4 coins détectés automatiquement (sans dépendance), ajustables au doigt,
  « Pleine image », redressement de perspective, contraste Couleur ou N&B, export
  JPEG ≤ 2000 px, EXIF retiré, pas de filigrane.
- **Montrer** : visionneuse plein écran (zoom pincé, double tape, recto / verso,
  PDF intégré), luminosité inchangée.
- **Hors ligne** : documents conservés sur l'appareil (IndexedDB) pour être montrés
  sans réseau ; ajout / modification / suppression hors ligne mis en file et envoyés
  au retour du réseau. Démarrage sans réseau : dernier profil connu utilisé ; si la
  session a expiré, l'écran de connexion propose « Mes documents (sans réseau) »
  (lecture seule, documents déjà en cache). Tout est purgé à la déconnexion.
- **Confidentialité** : visibles uniquement par leur propriétaire et par l'admin
  (nouveau rôle `admin`) ; le bureau seul ne les voit pas ; jamais anonyme. Écran
  admin « Documents des chauffeurs » : liste des chauffeurs puis leurs documents en
  lecture (suppression possible).

### Base de données
- Migration **0034** (additive, rejouable, down fourni) : rôle `admin` (valeur de
  `bon.utilisateurs.roles`, `bon.is_admin()`) attribuable / retirable uniquement par
  un admin ou le superuser (trigger, le bureau ne peut pas se l'octroyer) ; table
  `bon.documents_chauffeur` + vue `api.documents_chauffeur` ; RLS propriétaire +
  admin ; cohérence des chemins, propriétaire immuable, 40 documents max par
  personne ; bucket privé `documents-chauffeurs` (10 Mo, JPEG / PDF) + policies
  storage ; fichiers remplacés et documents supprimés (cascade utilisateur comprise)
  envoyés dans la file `bon.storage_purge` (worker beta.35, inchangé) ; RPC admin
  `api.documents_proprietaires()`. Tables bureau de 0011 inchangées.

### Divers
- File d'envoi (photos et documents) : un élément ajouté pendant un envoi en cours
  part dans la foulée (au lieu d'attendre le réveil suivant) ; stockage IndexedDB
  des Blobs avec leur type MIME (rétro-compatible beta.35).
- Rien sur les PDF de lettres ni dans les mails.

### Tests
- SQL : chauffeur A ≠ B, bureau refusé, admin lecture + suppression (pas de
  modification pour autrui), anon et non listé refusés, garde-fou du rôle admin,
  chemins, plafond, file de purge (remplacement, suppression, cascade), down.
- JS : scanner (détection des coins, homographie, redressement sur image de test,
  contraste), expiration, cache hors ligne, file, purge à la déconnexion.
- E2E WebKit iPhone + Chromium : permis recto / verso en mode scanner, pastilles,
  Montrer + zoom pincé, hors ligne (affichage, ajout PDF en file puis envoi),
  purge à la déconnexion, écran admin, accès hors ligne depuis la connexion.

## [0.1.0-beta.35] — 2026-11-27

### Ajouté
- **Photos « Avant » / « Après » par ligne de marchandise.** Petite icône appareil
  photo sur chaque ligne : choix Avant / Après puis appareil photo (ou galerie),
  jusqu'à 4 photos par type et par ligne. Filigrane incrusté sur l'image (date/heure
  locale, GPS ou « GPS indisponible », n° de lettre, Avant/Après) sur bandeau
  semi-opaque ; image ramenée à 1600 px (JPEG 0,8), métadonnées EXIF d'origine
  supprimées (date, GPS et précision conservés en base). Vignettes sous la ligne
  (URL signées courtes, miniature dédiée, chargement paresseux), compteur sur
  l'icône et dans le résumé du tour replié, visionneuse plein écran avec balayage,
  suppression par l'auteur. Hors ligne : la photo est gardée sur le téléphone
  (IndexedDB), affichée tout de suite avec un petit indicateur « en attente » et
  envoyée automatiquement au retour du réseau, sans bannière.
- Photos ajoutables même après signature (la lettre signée n'est pas modifiée).
  Jamais sur le PDF, dans le mail ni dans le récapitulatif de signature.

### Base de données
- Migration **0033** (additive, rejouable, down fourni) : table `bon.ligne_photos`
  + vue `api.ligne_photos` ; RLS alignée sur la lettre (propriétaire + bureau, jamais
  anon), suppression par l'auteur seulement et refusée sur lettre signée ; plafond
  4/type/ligne et cohérence ligne/tour/lettre/chemin par trigger ; bucket privé
  `photos-lignes` + policies storage ; file `bon.storage_purge` alimentée à chaque
  suppression (y compris en cascade : ligne, tour, lettre purgée de la corbeille) ;
  `bon.purge_photos_corbeille()` pour les tours en corbeille > 30 j.

### Worker
- Vidage de la file `bon.storage_purge` toutes les 15 min et après la purge de la
  corbeille (suppression des objets storage, image + miniature).

### Front / sécurité
- CSP : `img-src` autorise `blob:` et `https://api.kerlam.fr` (URL signées).

### Tests
- SQL : isolation chauffeur A / B, bureau, inconnu, anon ; ajout après signature ;
  suppression refusée sur lettre signée et hors auteur ; plafond ; cohérence ;
  cascade + file de purge ; purge corbeille ; down.
- JS : filigrane (texte, format, dimensions, suppression APP1/EXIF), file hors ligne
  (attente, envoi au retour, erreurs définitives, idempotence).
- Worker : purge storage (succès, échec conservé en file, sans clé).
- E2E WebKit iPhone + Chromium : prise simulée, filigrane, 1600 px, EXIF absent,
  vignettes, visionneuse (balayage), suppression, hors ligne puis envoi, compteur.

## [0.1.0-beta.34] — 2026-11-24

### Ajouté
- **Unité « benne »** à côté de t, m³, unité et big bag : disponible dans le
  sélecteur d'unité de chaque ligne de marchandise, dans le catalogue d'unités des
  articles (Réglages), et affichée au pluriel partout — « 1 benne » / « 2 bennes » —
  dans l'app (résumé de tour replié), le récapitulatif de signature et le PDF. Le
  poids d'une benne n'étant pas convertible, la jauge de charge la compte en « poids
  partiel » (aucun total faussé), comme les big bags.
- **Reprise des lignes au choix du lieu de chargement d'un tour.** Quand on choisit
  (ou change) le lieu de chargement d'un tour qui n'a encore **aucune ligne saisie à
  la main** (lignes vides ou lignes reprises automatiquement et non modifiées), les
  lignes (nature, quantité, unité) du **dernier tour partant de ce même lieu** sont
  pré-remplies. Exemple : au départ de Veolia, une ligne « benne gravats » apparaît
  d'office. Source : toutes les lettres visibles par l'utilisateur (RLS), hors
  corbeille, lettres signées incluses en lecture ; le plus récent par date de lettre
  puis création. Les lignes saisies à la main ne sont **jamais** écrasées ; les
  lignes reprises restent modifiables et supprimables. Indice discret « Repris du
  dernier chargement à <lieu> ». Requête légère (RPC indexée) ; hors ligne sans
  cache, rien ne se passe.

### Base de données
- Migration **0032** (additive, rejouable) : unité « benne » ajoutée au catalogue
  d'unités par défaut des articles (aucune contrainte CHECK/enum sur l'unité, texte
  libre) ; RPC `dernier_chargement_lignes(site|adresse, exclude_tour)` en
  `SECURITY INVOKER` (RLS appliquée) ; index partiels sur `bon.tours`
  (`site_chargement_id` et `lower(btrim(chargement_adresse))`).

### Tests
- SQL : sélection du dernier chargement par site et par adresse normalisée,
  exclusion de la corbeille et du tour courant, isolation RLS entre chauffeurs
  (lettre signée lisible par son propriétaire), `ligne_tonnes('benne')` = NULL.
- JS : non-écrasement des lignes saisies, reprise des lignes vides/reprises,
  normalisation des lignes RPC, pluriel des unités (« 1 benne » / « 2 bennes »).
- Worker : libellé PDF « benne » / « bennes ».

## [0.1.0-beta.33.6] — 2026-11-23

### Corrigé
- **Bouton « Signer » absent quand on ouvre une lettre depuis la liste** (« pas de
  lien pour signer en bas du bon »). En ouvrant une lettre « À signer » depuis
  « Mes lettres de voiture » (ou la liste bureau), `navigate("today")` relançait le
  chargeur de route `loadToday`, qui **écrasait la lettre ouverte par la « lettre du
  jour »** (ou un brouillon vide sans numéro). Sur un brouillon sans `id`, le bouton
  « Signer » était masqué → aucun bouton visible ; sinon la mauvaise lettre
  s'affichait. `openLvInToday` ne relance plus `loadToday` (nouveau garde-fou
  `navigate(route, { skipLoader })`) et charge désormais lui-même les projets de la
  lettre ouverte. Le bouton « Signer » (orange, texte anthracite) est de nouveau
  visible en bas de l'écran d'une lettre non signée, au-dessus de la barre d'onglets,
  pour le chauffeur comme pour le bureau ; masqué sur une lettre signée.

### Tests
- e2e WebKit (Safari iOS) **et** Chromium, iPhone 15 (393×852) : ouvrir une lettre
  « À signer » depuis la liste affiche bien CETTE lettre et un bouton « Signer »
  visible au-dessus de la barre d'onglets (chauffeur + bureau, clair + sombre) ;
  une lettre signée n'affiche aucun bouton « Signer ».
- Jeu de démo : ajout d'une lettre signée (KER-03040) pour couvrir le cas « signée ».

## [0.1.0-beta.33.1] — 2026-11-22

### Ajouté
- **Bouton « Signer » directement sur l'écran d'une lettre** (en bas, orange, texte
  anthracite). Ouvre le même choix (sur ce téléphone / par mail, signataire) que
  depuis la liste. Caché si la lettre est signée ; champs incomplets → bandeau
  « à compléter » (comme la liste) ; signature déjà en cours → feuille « Signature
  déjà en cours » (Annuler et recommencer / Renvoyer le lien).
- **Récapitulatif vérifiable par le client AVANT le cadre de signature** (sur place) :
  pour chaque lettre — numéro, date, client, destinataire, projets, heures,
  prestations, et chaque tour (chargement → livraison + marchandises et quantités).
  Plusieurs lettres → cartes repliables (la première ouverte). Bouton « Voir le PDF »
  par lettre (PDF de cache). Le cadre de signature vient en dessous (défilement
  naturel), avec « En signant, vous acceptez les lettres de voiture ci-dessus. »
  Fort contraste (lisible en plein soleil), clair et sombre. Rien n'est créé côté
  Documenso avant « Valider la signature » (inchangé).
- Worker : endpoint `GET /worker/lv/{id}/recap` (session utilisateur + contrôle
  d'accès) renvoyant les données du récap (mêmes que le PDF).

## [0.1.0-beta.33] — 2026-11-22

Signature SUR PLACE sans page Documenso, et anti-blocage.

### Changé
- **Signature sur place au doigt, DANS l'appli** : plus d'iframe embed Documenso.
  Feuille plein écran (récap des lettres, nom du signataire, grand cadre de signature
  au doigt haute résolution avec « Effacer », mention « En signant, vous acceptez les
  lettres de voiture listées »). **Ordre inversé** : rien n'est créé côté Documenso
  tant que le client n'a pas validé son dessin. À la validation, l'appli envoie le PNG
  au worker, reçoit « Signature enregistrée » et ferme la feuille ; la lettre affiche
  « Signée — enregistrement… ».
- **Worker en tâche de fond (file persistante, rejouable après redémarrage)** : crée le
  document Documenso (sans mail), pose la signature dessinée sur chaque champ via les
  endpoints tRPC `field.signFieldWithToken` / `recipient.completeDocumentWithToken`
  (token du destinataire + en-tête Origin), attend le scellement PAdES, archive,
  passe « signée » et envoie le mail KERLAM unique. **3 tentatives** ; en cas d'échec
  définitif, le document est supprimé (sans mail), la lettre revient « à signer » avec
  le bandeau **« Signature non enregistrée — à refaire »** (le PNG est conservé 30 j
  pour diagnostic).

### Ajouté
- **Anti-blocage** : ménage automatique (sur place non terminée > 15 min → document
  supprimé sans mail, lettre « à signer » ; mode mail expiré > 7 j → annulation sans
  mail). Mode mail : statut « En attente du client » avec actions **« Renvoyer le
  lien »** et **« Annuler la signature »**. Plus de blocage 409 : « Signer » sur une
  lettre déjà en signature propose **« Annuler et recommencer »**. Le trigger
  d'immuabilité des lettres SIGNÉES reste strictement inchangé.

### Base de données (migration `0031`)
- Table `bon.signature_jobs` (file persistante) + colonne
  `lettres_voiture.signature_job_state` (`recording` / `failed`) ; vue
  `api.lettres_voiture` recréée pour l'exposer.

## [0.1.0-beta.32] — 2026-11-19

Performance (signature, chargement) et déconnexion.

### Corrigé
- **Iframe de signature très longue à charger** : les assets statiques de l'app
  Documenso (`/assets/*`, noms de fichiers hashés) n'étaient pas exclus du
  rate-limit nginx (zone `documenso_all`) ; une page d'embed charge > 150 fichiers,
  certains repartaient en **429** → rechargements → lenteur. Les `/assets/` sont
  désormais servis **sans limite** et avec un **cache navigateur long** (immutable).
  Les routes dynamiques/API/auth restent limitées.
- **« Signer » n'attend plus un rendu PDF évitable** : les rendus WeasyPrint sont
  **sérialisés** (un seul à la fois, vCPU/RAM), **dé-dupliqués** (une lettre n'est
  jamais rendue deux fois en parallèle), et **priorisés** (signature/préparation
  devant le préchauffage et le re-rendu de fond). Le rendu de fond tourne en basse
  priorité OS (`nice`). Si seul le **gabarit** a changé (contenu identique), la
  signature utilise le PDF existant immédiatement et le re-rendu au nouveau gabarit
  se fait en arrière-plan (séparation `content_hash` / `template_version`).
- **Mémoire du worker** : limite relevée de 128 à **320 MiB** (128 était atteint
  pendant un rendu → swap → lenteur).

### Ajouté
- **Bouton « Se déconnecter »** : en bas de Réglages, en **rouge**, avec le nom et
  l'e-mail du compte au-dessus ; également dans le menu « Plus » / tiroir bureau.
  Feuille de confirmation (« Se déconnecter ? » Se déconnecter / Annuler).
  `auth.signOut` en **scope local** (les passkeys Face ID et les autres appareils
  restent connectés), purge de la session, de l'état et des données utilisateur en
  cache (pas le cache des assets du Service Worker), fermeture d'une signature en
  cours, retour à l'écran de connexion.

### Base de données (migration `0030`)
- Colonne `template_version` sur `bon.lv_pdf_cache` (nullable) : distingue « contenu
  modifié » de « seul le gabarit a changé » pour éviter un cache 100 % froid bloquant
  au déploiement.

## [0.1.0-beta.31.1] — 2026-11-18

### Retiré
- **Plus de rappel du projet sur les tours** (PDF) : même quand la lettre porte
  plusieurs projets, aucun nom de projet n'est imprimé sur les lignes de tour. Seul
  subsiste le récap « Projets : A, B » en en-tête (masqué si aucun projet). Le
  rattachement technique tour→projet (`projet_id`) reste en base (il alimente le récap
  d'en-tête) mais n'est plus lu ni affiché. L'écran de la lettre n'affichait déjà
  aucune étiquette projet par tour.

## [0.1.0-beta.31] — 2026-11-18

Performance et fraîcheur du PDF (worker + base). Aucun changement visible du PDF.

### Ajouté
- **PDF toujours prêt** : après la modification d'une lettre NON signée (en-tête,
  tours, lignes, prestations, projets), son PDF de cache est re-rendu en arrière-plan
  ~20 s après le dernier changement. Dé-bounce côté SQL (file `bon.lv_pdf_dirty`
  alimentée par triggers), traitement worker UNE lettre à la fois, basse priorité
  (ne gêne pas Documenso sur le vCPU unique). Le préchauffage au démarrage (beta.29)
  reste.

### Changé
- **Rendu WeasyPrint ~2,5x plus rapide** : les polices Inter (variables, ~1,7 Mo,
  ~2900 glyphes) sont désormais **sous-ensemblées** aux ~300 caractères latins/
  français + symboles réellement imprimables (~209 Ko). WeasyPrint instancie la
  graisse demandée exactement comme avant : **rendu strictement identique au pixel**
  (delta 0 sur 3 lettres types, accents / « m³ » / « × » inclus), mais ~2,5x plus
  vite (≈ 7 s → ≈ 2,8 s par lettre, cache froid). Génération reproductible via
  `worker/tools/build_fonts.py`.
- **Ménage du cache PDF** : l'entrée de cache d'une lettre est supprimée dès qu'elle
  est signée (le PDF signé est archivé à part) ; une tâche quotidienne retire aussi
  les entrées des lettres supprimées et non re-rendues depuis 30 jours. Le cache
  garde au plus **une entrée par lettre** (clé primaire `lv_id`).

### Base de données (migration `0029`)
- Table `bon.lv_pdf_dirty` (file de rafraîchissement) + triggers SECURITY DEFINER
  sur `lettres_voiture`, `tours`, `tour_lignes`, `lv_prestations`, `lv_projets`. Les
  lettres signées/supprimées ne sont jamais mises en file. Le trigger d'immuabilité
  des lettres signées (0027) reste inchangé.

## [0.1.0-beta.30.1] — 2026-11-18

Correctifs d'affichage iPhone à encoche / Dynamic Island (front uniquement).

### Corrigé
- **Feuilles plein écran (sélecteurs d'adresse beta.29.1 et feuille « Projets du
  bon » beta.30)** : la barre de recherche (flèche ‹ + champ) ne passe plus sous la
  barre d'état (heure/batterie). La barre de recherche réserve la `safe-area` haute
  et a un fond opaque. La liste réserve la `safe-area` basse (plus de bande grise
  sous la liste, dernier élément au-dessus de la barre d'accueil). Correctif appliqué
  aux DEUX feuilles (la règle de bas de liste était limitée au seul sélecteur
  d'adresse).
- **Logo KERLAM de l'en-tête** : passage de la barre d'état iOS de
  `black-translucent` à `default`. Le voile/vibrance système blanc qui délavait le
  haut du logo disparaît ; les glyphes de la barre d'état restent lisibles sur
  l'en-tête clair et l'en-tête peint toujours un fond uni sous la barre d'état.

## [0.1.0-beta.30] — 2026-11-18

Projets MULTIPLES par lettre. Les projets restent **facultatifs** (une lettre sans
projet est complète, aucun champ rouge, aucun blocage, aucune ligne « Projets » sur
le PDF).

### Ajouté
- **Plusieurs projets par lettre** : nouveau récap « Projets » en en-tête (puces). Un
  bouton « Projets du bon… » ouvre une feuille plein écran pour **sélectionner
  plusieurs projets** du client (multi-sélection) et **en créer** rapidement (nom
  et/ou adresse, saisie BAN/« Ici », même feuille plein écran qu'en beta.29.1). Le
  récap inclut automatiquement les projets choisis dans les tours.
- **Projet défini par un nom ET/OU une adresse** (au moins l'un des deux, jamais vide ;
  un projet « adresse seule » est possible). Écran Bureau : les projets ont désormais
  un champ **Adresse**.
- **Sélection d'un projet comme adresse de tour** : dans le sélecteur d'adresse d'un
  tour, une section « Projets de la lettre » apparaît en tête (puis Chantiers récents,
  Sites, Nouvelle adresse / « Ici »). Choisir un projet **remplit l'adresse** du tour,
  **rattache** le tour au projet et garantit sa présence dans le récap. Les projets du
  client ayant une adresse apparaissent aussi dans la complétion, juste après les
  projets de la lettre.
- **Projets « adresse seule »** : non listés dans la liste durable, mais visibles via
  « Chantiers récents » (30 j). L'étoile « Garder » permet de leur donner un nom pour
  en faire un projet durable.

### Changé
- **PDF** : ligne « Projet(s) : A, B » en en-tête (masquée si aucun projet). Quand une
  lettre porte **plusieurs** projets, chaque tour indique le sien.
- **Base de données** (migration `0028`) : table de liaison N-N `bon.lv_projets`,
  colonne facultative `projet_id` sur `bon.tours` (FK, `ON DELETE SET NULL`), colonnes
  `adresse`/`lat`/`lon` sur `bon.projets` avec `nom` rendu nullable et contrainte
  « nom OU adresse non nuls ». Reprise automatique de l'ancien `lettres_voiture.projet_id`
  vers la table de liaison. Aucune lettre réelle modifiée hors cette reprise. Le trigger
  d'immuabilité des lettres signées (beta.29) reste en place et n'est pas touché.

## [0.1.0-beta.29.1] — 2026-11-18

Adresses de chantier modifiables et sélecteur de lieu plein écran clavier-aware
(front uniquement).

### Changé
- **« Ici » met l'adresse dans le champ, modifiable** : le bouton « Ici » (GPS +
  reverse BAN) remplit désormais le champ de recherche avec l'adresse trouvée, curseur
  en fin, **sans valider** — on peut la corriger avant de choisir. Une adresse de
  chantier déjà posée sur un tour est **pré-remplie et modifiable** en rouvrant le
  sélecteur. Le GPS est conservé si l'édition reste le même lieu (même numéro + code
  postal ou texte identique), **effacé** si on vise une autre rue/ville.
- **Sélecteur de lieu plein écran, clavier-aware (mobile)** : feuille plein écran, barre
  de recherche épinglée en haut (liste qui défile dessous), hauteur calée sur
  `visualViewport` (suivi resize/scroll, au-dessus du clavier iOS), `overscroll-behavior:
  contain`, barres de navigation masquées. Commandes façon Google Maps : flèche ‹ à
  gauche = ferme feuille + clavier sans rien changer ; croix ⓧ dans le champ (visible
  seulement s'il y a du texte) = efface la recherche (liste + clavier restent) ; défiler
  la liste ou touche OK = ferme seulement le clavier ; choisir un élément = ferme tout.
- **Règle générale mobile** : au focus d'un champ de la lettre, il est amené au-dessus
  du clavier (`visualViewport`) ; `meta viewport interactive-widget=resizes-content`
  (Android Chrome). Jamais de champ caché derrière le clavier.

### Modules / tests
- `tour-address.js` : `coordsForText` (conservation/effacement du GPS après édition)
  + tests. Helper `attachViewportSheet` généralisé (partagé fiche rapide / sélecteur).

## [0.1.0-beta.29] — 2026-11-18

Fiabilité de la signature : rafraîchissement, archivage, anti-renvoi, nom imprimé,
vitesse.

### Corrigé
- **Archivage du PDF signé** : le worker postait sur `/storage/v1/object/...` alors
  que le service Storage expose ses routes sans le préfixe `/storage/v1` (ajouté par
  la passerelle) -> **404 silencieux**, `signed_pdf_path` restait NULL. Corrigé
  (`/object/...`) et les échecs d'archivage sont désormais **journalisés** (plus
  d'exception avalée). Les 5 lettres du document signé 57 ont été rattrapées sans
  renvoi de mail.
- **Statut non rafraîchi après signature** : la signature met quelques secondes à se
  propager côté Documenso. Désormais, après la signature intégrée : overlay
  « Signature enregistrée, finalisation… », le worker `/signature/sync` **attend
  (borné) que le document passe COMPLETED**, puis le front **repoll toutes les 2 s
  (max ~60 s)** jusqu'au statut « signée ». Liste rafraîchie au retour sur l'appli
  (visibilitychange/focus). Boucle de fond resserrée à **30 s** tant qu'il reste des
  signatures actives (sinon 180 s).
- **Renvoi d'une lettre déjà signée** : interdit à trois niveaux — front (« Signer »
  masqué / non sélectionnable pour une lettre signée ou en signature active), worker
  (**409**), et base (trigger : une lettre `signee` ne change plus de statut ni de
  référence Documenso). Le renvoi accidentel (document 58) a été annulé : lettres
  rétablies sur le document 57 d'origine, document 58 supprimé **sans mail**
  (`Send Document Deleted Emails` inchangé), aucun autre document touché.

### Changé
- **Nom du signataire imprimé EN DUR** dans le PDF (contact choisi), à la place de
  l'ancien champ NAME Documenso. Un **seul champ SIGNATURE** par lettre.
- **Vitesse** : (a) les champs Documenso sont posés en **un seul appel** (l'API 2.21
  accepte un tableau) au lieu de N appels ; (b) overlay de chargement propre pendant
  l'ouverture de l'iframe de signature (plus d'écran blanc) ; (c) **préchauffe du
  cache PDF** des lettres signables au démarrage du worker (une à la fois, basse
  priorité) pour éviter le cache froid après déploiement.

### Base de données
- **0027** : trigger `bon.trg_lv_signee_immuable` (immutabilité des lettres signées).
  Avec down + test SQL.

## [0.1.0-beta.28] — 2026-11-18

Adresses de chantier sur les tours (sans saturer la liste des sites), inversion
chargement/livraison, pré-remplissage.

### Ajouté
- **Adresse de chantier libre sur un tour** : le chargement/déchargement d'un tour
  peut être soit un site permanent, soit une **adresse de chantier saisie librement**
  (texte + GPS), **jamais ajoutée à la liste des sites**. Stockée sur le tour
  (`tours.chargement_adresse/_lat/_lon`, `dechargement_*`) et reprise telle quelle
  dans le PDF.
- **Sélecteur enrichi** (feuille de choix d'un lieu), dans l'ordre : **Chantiers
  récents du client** (adresses des tours du client sur 30 j, hors sites permanents,
  dédoublonnées, 5 max — rien à maintenir), puis **Sites** (groupés par société),
  puis **Nouvelle adresse / Ici**. Pendant la frappe : complétion locale instantanée
  et tolérante (accents, casse, numéro/rue/ville dans n'importe quel ordre), ordonnée
  (1) chantiers du même client, (2) autres clients, (3) sites, puis les suggestions
  **Base Adresse Nationale** (api-adresse.data.gouv.fr) ajoutées ensuite sans faire
  sauter la liste. Bouton **« Ici »** : position GPS → reverse géocodage BAN. Étoile
  **« Garder comme site »** : promeut une adresse de chantier en site permanent.
- **Bouton d'inversion ⇅** chargement/livraison sur chaque tour (comme Google Maps),
  avec enregistrement automatique.
- **Pré-remplissage d'un nouveau tour** (serveur, trigger) : chargement = livraison
  du tour précédent (site **ou** adresse de chantier) ; et si cette livraison était
  un site permanent, la nouvelle livraison reprend la dernière adresse de chantier du
  bon (le camion y retourne), sinon laissée vide. Entièrement modifiable, sans message.

### Base de données
- **0026** : colonnes d'adresse de chantier sur `bon.tours`, vue `api.tours`
  recréée, trigger `bon.trg_tour_prefill()` étendu, RPC `bon.adresses_chantier`
  (+ `api.adresses_chantier`). Additive, idempotente, avec down (`supabase/down/0026_down.sql`).

### Modules / tests
- `front/assets/tour-address.js` (logique pure : complétion ordonnée, chantiers
  récents, patches inversion/adresse/site) + `tour-address.test.mjs`.
- `supabase/tests/test_beta28_tour_adresses.py` (colonnes, pré-remplissage, RPC, down).

## [0.1.0-beta.27] — 2026-11-17

Connexion par passkey (Face ID / Touch ID / clé de sécurité).

### Ajouté
- **Passkeys (WebAuthn natif Supabase).** Serveur : bon-auth passé à
  `supabase/gotrue:v2.190.0` (plus petite version stable supportant les passkeys ;
  migration `add_passkeys` déjà appliquée par v2.189 → aucun changement de schéma),
  `GOTRUE_PASSKEY_ENABLED=true`, RP ID `bon.kerlam.fr` (définitif), display name
  « KERLAM », origine `https://bon.kerlam.fr`.
- Front : bundle `@supabase/supabase-js` passé de 2.97.0 à **2.119.0** (API passkey).
  - Écran de connexion : bouton **« Se connecter avec Face ID »** (si le navigateur
    gère WebAuthn), le code par e-mail reste disponible en secours.
  - Après une connexion par code réussie, si aucune passkey n'est enregistrée et que
    le navigateur gère WebAuthn : feuille **« Activer Face ID »** (Activer / Plus
    tard). « Plus tard » ne repropose pas avant 7 jours.
  - Réglages : section **« Face ID / clés de sécurité »** pour ajouter et supprimer
    ses passkeys. Libellés sans jargon.
- **Liste blanche inchangée** : une passkey ne peut être enregistrée que par un
  utilisateur DÉJÀ authentifié (donc déjà autorisé par la liste blanche) ; elle
  n'ouvre jamais un compte hors liste blanche.

### Vérifié en production
- Connexion par code e-mail toujours fonctionnelle (HTTP 200, audit event).
- `/settings` → `passkeys_enabled: true` ; `/passkeys/authentication/options` →
  `rpId: bon.kerlam.fr` (direct et via nginx).
- Nouveau bundle testé en local contre l'API prod : l'app démarre, l'écran de login
  et le bouton Face ID s'affichent, les API supabase-js existantes restent
  fonctionnelles.

## [0.1.0-beta.26] — 2026-11-17

Vue chauffeur restreinte au propriétaire + copie KERLAM du mail des lettres signées.

### Changé
- **Vue chauffeur : chacun ne voit que SES lettres.** En vue chauffeur, la liste
  « Mes lettres », les « Signées » et la corbeille n'affichent plus que les lettres
  dont l'utilisateur est propriétaire (`owner_email`, comparaison insensible à la
  casse) — y compris pour les comptes qui ont aussi le rôle bureau et qui ont
  basculé en vue chauffeur. La **vue bureau reste inchangée** (toutes les lettres,
  selon la RLS). La RLS serveur n'est pas modifiée (elle reste l'autorité) : c'est un
  filtrage d'affichage. Nouveau module pur `front/assets/lv-visibility.js`
  (`ownsLettre`, `filterLettresForView`) + tests `lv-visibility.test.mjs`. L'écran
  « today » était déjà restreint au chauffeur (par `chauffeur_id`).
- **Mail des lettres signées : copie KERLAM.** Le mail unique envoyé par le worker
  après signature complète met désormais `contact@kerlam.fr` en copie (Cc), adresse
  configurable via `KERLAM_CONTACT_EMAIL` (défaut `contact@kerlam.fr` ; vide =
  aucune copie). Toujours UN SEUL mail, aucun autre envoi automatique. Tests worker
  `test_mailer.py` (SMTP mocké, aucun envoi réel).

## [0.1.0-beta.25.1] — 2026-11-17

Filet de sécurité sur la mise à jour automatique de la PWA (front uniquement).

### Ajouté
- **Test e2e de la mise à jour automatique** (`front/assets/app-version.test.mjs`,
  exécuté en CI via `node --test`). Il charge `app-version.js` dans un bac à sable
  (DOM, `fetch`, service worker, `sessionStorage`, `location.reload` simulés) et
  vérifie le comportement observable : un changement de `/version.json` recharge
  l'onglet ouvert tout seul (sans fermeture) avec le toast « Appli mise à jour »
  armé ; aucun rechargement pendant une signature intégrée ouverte ou un champ en
  focus, puis rechargement dès le « moment calme » (fin de signature / focusout) ;
  anti-boucle (pas de second rechargement pour la même version) ; aucun
  rechargement si la version est inchangée.

### Note
- La mise à jour automatique elle-même (version.json no-store, SW network-first
  HTML + exclusion de version.json, vérifications au démarrage / visibilitychange /
  focus / pageshow / toutes les 5 min, `registration.update()`, rechargement au
  moment calme, toast, garde-fou inline anti page blanche 8 s) a été livrée en
  beta.25 et est en production. beta.25.1 ajoute sa couverture de test.

## [0.1.0-beta.25] — 2026-11-17

Mise à jour automatique de la PWA + signature quasi instantanée.

### Changé
- **Mise à jour automatique (PWA)** : fichier `/version.json` servi en `no-store`
  (jamais mis en cache, ni navigateur ni SW), vérifié au démarrage, au retour au
  premier plan (visibilitychange/focus/pageshow) et toutes les 5 min. Sur
  changement de version : `registration.update()`, le SW fait skipWaiting +
  clients.claim, et la page se recharge à un moment SÛR (jamais pendant une saisie
  ni une signature intégrée ouverte), puis toast « Appli mise à jour ». Le SW sert
  `index.html` en network-first. **Garde-fou anti page blanche** : si l'appli n'a pas
  démarré sous 8 s, un script inline désenregistre le SW, vide les caches et recharge
  UNE fois (anti-boucle). Corrige le blocage « page blanche » sur Safari Mac.
- **Signature quasi instantanée, SANS mail parasite** : le PDF rendu de chaque
  lettre et les positions de ses ancres sont désormais EN CACHE (table
  `bon.lv_pdf_cache`, clé = hash du contenu). Au moment de signer, on ne refait plus
  le rendu WeasyPrint (lent : sous-typage de police, ~8 s/lettre) — on fusionne les
  PDF en cache (quelques ms). Préparation ANTICIPÉE **purement LOCALE** : dès qu'un
  signataire est choisi dans la feuille « Signer » (présentiel), seul le cache PDF
  est préchauffé en arrière-plan — **aucun document Documenso n'est créé par
  anticipation**. Le document Documenso (combiné, UN par envoi : document +
  destinataire + champs posés en parallèle, connexion keep-alive) n'est créé qu'au
  toucher sur « Signer sur ce téléphone » / « Envoyer par mail ». Spinner seulement
  si l'attente dépasse 300 ms.
- **Plus aucun mail Documenso parasite** : sur chaque document, TOUS les réglages
  d'e-mail Documenso sont désactivés via l'API (`meta.emailSettings` : les 9 clés à
  `false`) et `distributionMethod = NONE`. En présentiel, le document est distribué
  SANS aucun mail. En mode « par mail », seule l'invitation à signer
  (`recipientSigningRequest`) est réactivée. Corrige les mails « Document annulé »
  reçus par le client à la suppression de documents de test.
- **Mail de lettres signées, au nom de KERLAM** : après signature complète, c'est
  NOTRE worker qui envoie UN SEUL mail au contact signataire (KERLAM en copie si
  `KERLAM_CONTACT_EMAIL` est défini) avec le PDF signé (scellé par Documenso) en
  pièce jointe. Objet : « Lettres de voiture signées : <numéros> ». Réutilise le
  SMTP de la pile (`GOTRUE_SMTP_*`), aucun secret en dur.
- Garde-fou : la feuille n'envoie QUE les lettres du signataire choisi.

### Base de données
- **0025** : table de cache `bon.lv_pdf_cache` (PDF + ancres par lettre). Purement
  du cache, reconstructible. Idempotente, avec down (`supabase/down/0025_down.sql`).

### nginx
- `sign.kerlam.fr` /embed/ : déjà ouvert à bon.kerlam.fr (beta.24).
- `bon.kerlam.fr` : `/version.json` servi en `no-store`.

## [0.1.0-beta.24] — 2026-11-17

Signature INTÉGRÉE (embedded) : un seul document par envoi, signature dans l'appli.

### Changé
- **Un seul document Documenso par envoi** (worker) : « sur place » et « par mail »
  créent UN document combiné (toutes les lettres du signataire), avec 1 SIGNATURE
  + 1 NAME par lettre aux positions mesurées (méthode 2). Toutes les lettres du lot
  portent le même documenso_id ; la synchronisation de fin passe TOUTES les lettres
  du lot à « signée ». (Avant : une enveloppe par lettre.)
- **Signature intégrée dans la PWA** (front), mode « sur place » : un écran plein
  écran KERLAM (logo + numéros + ✕) ouvre une iframe vers `/embed/sign/{token}`,
  sans navigation hors de l'appli ni compte Documenso visible. Options passées dans
  le fragment (base64) : name + lockName, e-mail verrouillé, language 'fr',
  allowDocumentRejection false, darkModeDisabled = inverse du thème de l'appli
  (l'embed reprend le mode sombre/clair de l'appli), cssVars KERLAM (orange). Écoute
  des `postMessage` (document-completed / all-documents-completed / document-error).
  Indicateur « Préparation du document… » pendant la création ; messages d'erreur
  clairs ; toast « Lettres signées » et rafraîchissement en fin de signature.
- **nginx sign.kerlam.fr** : sur les routes `/embed/` uniquement, X-Frame-Options
  retiré et `frame-ancestors` restreint à `https://bon.kerlam.fr` (les autres routes
  gardent SAMEORIGIN). Aucune modification de Documenso ni de sa base.
- Feuille « Signer » : titre sans le compteur.

## [0.1.0-beta.23.2] — 2026-11-17

Signature : zone en flux + placement Documenso fiable (worker) ; envoi groupé
multi-signataires (front).

### Changé
- **Zone « Signature »** placée EN FLUX juste après le dernier transport
  (`break-inside: avoid` : passe entière à la page suivante si elle ne tient pas),
  au lieu d'être épinglée en bas de page.
- **Placement Documenso (méthode retenue : mesure worker)** : le worker lit la
  position réelle des ancres `#doc-signature` / `#doc-nom` dans le rendu WeasyPrint
  (`page.anchors`) et crée les champs SIGNATURE + NAME en % de page, sur la bonne
  page de chaque lettre du PDF combiné. La méthode « balises texte `{{signature}}` »
  n'est PAS détectée par notre Documenso lors d'une création par l'API (0 champ
  auto-créé) — écartée. Test réel : brouillon des 5 lettres, 10 champs relus aux
  bonnes pages, brouillon supprimé, aucun envoi.
- **Envoi groupé multi-signataires (front)** : « Signer » n'est plus bloqué quand
  la sélection mêle des signataires différents. Une feuille regroupe les lettres
  PAR SIGNATAIRE (nom, e-mail, nombre de lettres). Mode « en présentiel » = un seul
  signataire (radio) ; mode « par mail » = plusieurs signataires, un lot par
  signataire. Une lettre sans contact, ou dont le contact n'a pas d'e-mail, est
  signalée et ne part pas. Fonctions pures testées (groupBySignataire, signatureBatches).

## [0.1.0-beta.23.1] — 2026-11-17

Deux retouches du gabarit PDF (worker uniquement).

### Corrigé
- **Titre de section** : « État récapitulatif des tours » devient « État
  récapitulatif des transports ».
- **Gouttière des parties** : la colonne « Expéditeur et destinataire » touchait
  « Transporteur » (« …Noisy-le- KERLAM » sur KER-03006). La gouttière (10 mm) est
  désormais posée par une marge entre colonnes — et non par flex `gap`, ignoré par
  la version de WeasyPrint du worker (63.1) ; `min-width: 0` + `overflow-wrap`
  forcent le retour à la ligne au lieu de chevaucher la colonne suivante, y compris
  à 3 colonnes avec des noms et adresses longs.

## [0.1.0-beta.23] — 2026-11-17

Refonte du PDF (worker) : gabarit « Filet épurée » validé par le patron. Plus
aucun tableau. Signature. Aucune migration de schéma.

### Changé
- **Mise en page de la lettre de voiture** : parties sans bordure ; prestations et
  marchandises en listes à points de conduite (quantité + unité alignées à droite) ;
  tours sans tableau ni titre « Tour N ». Police Inter embarquée, logo KERLAM
  (Sarpanch). Gris choisis pour rester lisibles en impression laser N&B.
- **Parties** : si l'expéditeur et le destinataire sont la même société
  (destinataire « Identique au client », ou mêmes nom et adresse), une seule
  colonne « Expéditeur et destinataire » ; sinon trois colonnes.
- **Tours** : chaque extrémité affiche d'abord le NOM du site (« Société ·
  adresse », ex. « Cemex · Ivry béton ») puis l'adresse complète en petit gris ;
  flèche « → » entre chargement et déchargement ; ordre chronologique 1 → N.
- **Signature** : libellé « Signature », zone vide sans cadre ni lignes, épinglée
  en bas de la dernière page de CHAQUE lettre, aux ancres Documenso stables
  (SIGNATURE 17/245 mm 66×15 ; NOM 17/262 mm 66×5 ; label à x≈15 / y≈239 mm).
- **En-tête** : « Date : JJ/MM/AAAA » sous le numéro (plus de triptyque, de cas
  « rattrapage » ni de « quantité estimée de la journée »). Plus aucune mention
  légale en pied de page ; seule la pagination « Page X / Y » est conservée.
- **Quantités** au format français sans zéros inutiles (« 12 t », « 3,5 t »,
  « 1 jour »), jamais « 12.000 ». Projet et heures affichés seulement s'ils sont
  renseignés ; section Prestations masquée si vide.
- **Documenso** : PDF combiné (un par envoi, une lettre par page de départ) avec
  placement des champs SIGNATURE et NAME en % de page, sur la dernière page de
  CHAQUE lettre.
- **Correctif de rendu** : champs Véhicule / Chauffeur / Projet / Heures en
  inline-block (et non en flex imbriqué) — le flex imbriqué provoquait un
  chevauchement avec la version de WeasyPrint du worker (63.1).

## [0.1.0-beta.22.6] — 2026-11-16

Correctif clavier (front uniquement), signalé sur un vrai iPhone en PWA.

### Corrigé
- **Fermeture du clavier** : trois gestes iOS standards, qui coexistent, pour
  sortir d'un champ (auparavant aucun moyen évident) :
  1. **Tap hors du champ** (fond de page, titre de section, espace) ferme le
     clavier, sans déclencher d'autre action ni casser les listes et boutons.
  2. **Défilement tactile volontaire** (> ~10 px au doigt) ferme le clavier,
     comme dans Messages ou Réglages ; le recentrage automatique d'iOS (scroll
     programmatique) et le défilement d'une liste de combobox ouverte sont ignorés.
  3. **Touche « Terminé »** : `enterkeyhint="done"` et, sur Entrée, sortie du
     champ ; dans la recherche d'une feuille (« Choisir un site »…), Entrée
     sélectionne l'unique résultat s'il n'y en a qu'un, sinon ferme le clavier.
  La barre d'onglets réapparaît à la fermeture, et l'enregistrement automatique
  se déclenche bien au blur (aucune saisie perdue). Les formulaires à bouton de
  soumission (connexion par code) conservent leur comportement natif.

## [0.1.0-beta.22.5] — 2026-11-16

Correctif d'affichage (front uniquement), signalé sur un vrai iPhone en PWA.

### Corrigé
- **Libellé court d'une adresse de site** : après avoir retiré le préfixe du nom
  de société, on retire aussi le **séparateur restant** (`– — - · : , /`) et les
  espaces autour. « Veolia – Noisy » s'affiche désormais « Noisy » (au lieu de
  « – Noisy »), « Veolia – Usine des Terres » devient « Usine des Terres ».
  La recherche et le champ une fois l'adresse choisie lisent « Veolia · Noisy »
  (plus jamais « Veolia · – Noisy »). Fonction pure `stripSocietePrefix`
  couverte par des tests unitaires.

## [0.1.0-beta.22.4] — 2026-11-16

Correctifs d'affichage (front uniquement), signalés sur un vrai iPhone en PWA.

### Corrigé
- **Texte long fondu sous la flèche** : un texte trop long se **fond** vers la
  couleur de fond du champ juste avant la flèche (plus d'ellipse), en clair comme
  en sombre ; la flèche reste nette au-dessus et le texte ne la touche jamais.
  S'applique aux comboboxes (Client, Camion, Projet, Contact, Destinataire,
  articles), à leurs placeholders, et aux sites de chargement/déchargement des tours.
- **Adresse** : même format que les autres champs — c'est un **sélecteur**
  (combobox) avec flèche, fondu, ⓘ et même hauteur, en ligne.
- **Tour vide ouvert** : le tour vide affiché à l'ouverture est **ouvert** (prêt à
  remplir) ; le repli reste manuel, et le résumé n'apparaît que si l'utilisateur a
  replié le tour lui-même.
- **Barre d'onglets** : le contenu en fin de page a un `padding-bottom` =
  hauteur de la barre + `safe-area`, pour que la barre ne le recouvre jamais.

## [0.1.0-beta.22.3] — 2026-11-16

Front + migration de données (noms de groupe). Correctifs signalés sur un vrai
iPhone en PWA.

### Corrigé
- **Régression de disposition (beta.22.2)** : TOUS les champs d'en-tête (Date,
  Camion, Client, Adresse, Projet, Contact, Destinataire) sont de nouveau EN LIGNE
  avec une colonne de libellés commune ; la valeur prend tout le reste et se tronque
  à l'ellipse (chevron visible), sans jamais repasser en pile. L'infobulle est
  flottante (ne décale rien). Sous 340 px seulement, TOUS les champs passent en pile
  ensemble. Vérifié uniforme à 320/360/375/390/393/430 px (test e2e).
- **Contact** : même hauteur et même taille de texte que les autres champs (testé).
- **Heures** : les deux cases (début/fin) ont la même largeur et tiennent avec le
  ✕, sans débordement.

### Ajouté / modifié — Tours
- Affichés du plus RÉCENT en haut (Tour n°3, n°2, n°1). Le « + » crée le tour en
  haut et donne le focus à son premier champ.
- **Repli manuel** par un chevron dans le titre ; tous ouverts par défaut, aucun
  repli automatique. Un tour replié montre une ligne de résumé (sites + quantité).
- La numérotation reste chronologique (n°1 = premier créé) ; le PDF ordonne 1 → N.

### Base de données (migration de données)
- **0024** : la raison sociale des clients **Veolia** (524334943) et **Syneos**
  (708202833 / 340730787) devient « Veolia » / « Syneos » ; anciens noms et alias
  supprimés (base de test). SIREN et adresses conservés ; aucune lettre touchée. Le
  PDF affiche « Veolia » / « Syneos ». Idempotente, sauvegarde (bon.beta223_noms_backup)
  et down (`supabase/down/0024_down.sql`).

## [0.1.0-beta.22.2] — 2026-11-16

Correctifs front (aucune migration) signalés sur un vrai iPhone en PWA installée.

### Corrigé
- **Nom de groupe Veolia** : une société fusionnée (plusieurs adresses) s'affiche
  avec son **nom de groupe** (alias, « Veolia ») au lieu du nom d'un établissement
  (« Veolia Eau Épinay »), côté chauffeur ET Bureau. La **raison sociale légale**
  reste en base, sur la fiche et sur le PDF (inchangée) ; les anciens noms restent
  des alias cherchables. Pas de champ « nom affiché » distinct en base : le nom de
  groupe est l'alias, affiché quand le client a plus d'une adresse (`nb_adresses`).
- **Débordement horizontal (iPhone)** : corrigé à la racine — `minmax(0, 1fr)` sur
  les grilles (`lv-header-form`, créneaux), `min-width: 0` sur les enfants,
  troncature à l'ellipse dans le cadre. Filet de sécurité `overflow-x: clip` sur
  html/body. Vérifié sans aucun débordement à 320/360/375/390/393/430 px (test e2e).
- **Infobulle ⓘ** : s'affiche désormais **sous le champ** (nouvelle ligne pleine
  largeur) et ne le masque plus (ex. Contact).
- **ⓘ « Adresse »** ajouté : « Établissement du client pour cette lettre. »

### À signaler
- **Syneos** présentait le même schéma (garde « Syneos Gournay », alias de groupe
  « Syneos »). Le correctif étant à la racine (toute société à plusieurs adresses
  affiche son nom de groupe), Syneos s'affiche désormais aussi « Syneos » — ce qui
  correspond au regroupement décidé en beta.22. À confirmer avec Manu s'il veut un
  comportement différent pour Syneos.

## [0.1.0-beta.22.1] — 2026-11-16

Correctif (front uniquement, aucune migration) : le sélecteur de site de tour
regroupe enfin par société.

### Corrigé
- **Sélecteur de site hiérarchique** (« Site de chargement » / « Site de
  déchargement ») : la liste montre les **sociétés** (Cemex, RFM, YPREMA…), pas
  les adresses à plat. Une société à plusieurs adresses affiche « Nom — N
  adresses › » et se déplie (bouton retour « ‹ Sociétés ») ; une société à une
  seule adresse se choisit directement. Les adresses sont libellées sans le
  préfixe société (« Ivry béton »), triées « Près de moi » (ou alphabétique), la
  dernière utilisée en tête. La recherche porte sur sociétés ET adresses
  (« ivry » → « Cemex · Ivry béton »). Le champ affiche « Société · adresse ».
- **Démo** : ajout de sociétés de sites à plusieurs adresses (Cemex ×4, RFM ×2) et
  d'un client à 2 adresses, pour exercer le cas en démo et en test e2e.

## [0.1.0-beta.22] — 2026-11-16

Modèle « société → adresses » pour les clients et les sites de chargement, fusion
réversible des doublons, insertion des 32 sites, et correctifs d'interface de
l'écran lettre.

### Ajouté
- **Société → adresses (clients)** : une société (raison sociale + SIREN) porte 1
  à N adresses (`bon.client_adresses`). Le chauffeur choisit la société puis
  l'adresse ; s'il n'y a qu'une adresse, elle est prise d'office. La raison sociale
  exacte reste imprimée sur la lettre ; le PDF utilise l'adresse choisie.
- **Société → adresses (sites)** : `bon.site_societes` + `bon.sites.societe_id`.
  8 sociétés de sites (YPREMA, KERLAM, Veolia, Cemex, RFM, Asten, SPME, Sofrat).
- **32 nouveaux sites de chargement** (Cemex ×20, RFM ×7, Asten, SPME ×2, Sofrat
  ×2) avec coordonnées GPS ; 2 sites Veolia nommés exactement (« Veolia - Usine des
  Terres », « Veolia - Noisy »).
- **Fusion de doublons réversible** depuis le Bureau (Clients et Sites) :
  sélection de 2+ fiches, choix de la gardée ; les autres deviennent des alias
  cherchables, lettres et tours réaffectés. Journalisée et annulable (toast
  « Annuler »). **Bandeau « Doublons possibles »** (même SIREN / nom proche / GPS
  proche) ; jamais de fusion automatique.
- **Regroupements** : clients Veolia (Épinay + Noisy) et Syneos (Gournay +
  Neuilly) ; site Yterres Émerainville fusionné dans YPREMA Émerainville (alias).
- **« Près de moi »** : tri des sites par distance via la géolocalisation, avec
  permission ; sans permission, l'appli fonctionne normalement.

### Correctifs d'interface (écran lettre)
- **Signer** : la barre de sélection affiche « Signer » sans compteur.
- **Survol desktop** : la ligne ne glisse plus au survol (pointeur fin) ; la case
  reste visible et trois petites icônes (Signer, PDF, Corbeille en rouge)
  apparaissent à droite. Le glissement reste réservé au tactile.
- **Heures** affichées en HH:MM partout (plus de secondes).
- **« + » de section** : Heures, Prestations et Tours ont un « + » orange (zone
  tactile ≥ 44 px) dans leur titre, à la place des boutons « + Ajouter … ».
- **Tour vide** affiché dès l'ouverture d'une nouvelle lettre, non enregistré tant
  qu'il est vide, absent du PDF, sans blocage ni rappel.
- **Champs en ligne** (Date, Camion, Client, Projet, Contact, Destinataire) façon
  Réglages iOS : libellé + ⓘ à gauche, valeur à droite.
- **« Contact »** (au lieu de « Contact signataire »), infobulle « Signe les
  lettres de voiture. » ; e-mail toujours obligatoire.

### Retiré
- **Quantité estimée de la journée** : retirée de l'interface et du PDF. La colonne
  en base est **conservée** (aucune migration destructive).

### Base de données
- Migrations **0022** (schéma : tables `client_adresses`, `site_societes`,
  `aliases`, `fusions` ; colonnes `merged_into_id`, `societe_id`,
  `client_adresse_id`, `dest_adresse_id` ; fonctions de fusion/annulation ; vues
  `api.doublons_*`) et **0023** (données : sociétés, 32 sites, regroupements,
  suppression de la fiche vide « Nouveau site » si non référencée). Additives,
  idempotentes, réversibles (`supabase/down/0022_down.sql`, `0023_down.sql`).

## [0.1.0-beta.21.1] — 2026-11-16

Correctifs ciblés sur la saisie mobile : tours facultatifs, barre d'onglets qui
s'efface au clavier, et capture CI du swipe corrigée.

### Correctifs
- **Tours facultatifs** : les tours (chargement / déchargement / marchandise) ne
  **bloquent plus jamais** l'envoi en signature. La règle « Aucun tour » et toute
  vérification liée au nombre ou au contenu des tours sont retirées du contrôle de
  complétude (`lvCompleteness`) et donc du bandeau « N éléments à compléter avant
  signature ». Le serveur n'imposait déjà aucune condition sur les tours. Une
  lettre complète **sans aucun tour** affiche désormais **0 élément manquant**.
- **Barre d'onglets du bas & clavier** (norme iOS/Android) : la barre d'onglets
  (et la barre de sélection « Signer (N) ») se **masque quand le clavier logiciel
  s'ouvre** — focus sur un champ éditable (input/textarea/select) ou `visualViewport`
  réduit — et **réapparaît à la fermeture**, sans saut de mise en page. Signal
  **principal** : `focusin`/`focusout` (fiable en PWA standalone, où `visualViewport`
  est bogué, cf. WebKit #218983) ; `visualViewport` en complément.
- **Capture CI du swipe** : l'image `webkit-iphone-swipe-actions-*` montrait en
  réalité la **visionneuse PDF restée ouverte** (le geste souris partait sur le
  bouton PDF de la ligne). Le script **réinitialise l'état** (ferme la visionneuse,
  referme tout swipe) **avant** la capture, ouvre le swipe de façon déterministe et
  **vérifie l'image** (ligne décalée laissant voir Signer / PDF / Corbeille, rouge
  en dernier). Nouvelle capture « barre d'onglets masquée au clavier ».

## [0.1.0-beta.21] — 2026-11-16

Liste « Mes lettres de voiture » : actions à la iOS, visionneuse PDF intégrée,
correction du badge « Clôturée », purge automatique de la corbeille.

### Liste — sélection & actions
- **Barre de sélection tout en bas** (modèle iOS Photos/Mail) : dès qu'une lettre
  est cochée, une barre **remplace la barre d'onglets** (plus de bouton flottant
  au-dessus d'un vide), **safe-area du bas** respectée. Elle contient un grand
  **« Signer (N) »**, une **petite corbeille**, et une **petite icône PDF** quand
  une seule lettre est cochée. Plus rien de coché → la barre d'onglets revient.
- **Corbeille groupée** : applique à chaque lettre cochée la règle existante
  (brouillon sans numéro → corbeille 30 j ; numérotée non signée → « Annulée »
  avec un motif commun ; **signée → ignorée**) via le RPC `lv_supprimer_lot`, avec
  un **récapitulatif** avant confirmation.
- **Swipe vers la gauche** sur une ligne (geste tactile) : révèle à droite
  **« Signer » / « PDF » / « Corbeille »** (corbeille en rouge, en dernier ;
  Signer absent si déjà signée/non signable ; Corbeille absente si signée). Pas
  d'action automatique en fin de course, retour élastique, une seule ligne ouverte
  à la fois, sans gêner le défilement ni la case à cocher. Sur ordinateur : mêmes
  actions révélées **au survol**.

### Visionneuse PDF intégrée
- Le PDF s'ouvre **dans l'app**, en plein écran (pdf.js embarqué **localement**),
  avec **« Télécharger »** en bas et une croix pour fermer — pour éviter les
  blocages iOS (nouvel onglet, téléchargement). Utilisée par l'icône PDF de la
  liste, le swipe et l'icône PDF de la lettre.

### Correctifs
- **Badge « Clôturée » erroné** : cause = la clôture automatique de minuit du
  worker passait en `cloturee` **les brouillons ET les lettres numérotées** de la
  veille. L'auto-clôture est **neutralisée** (plus aucune lettre ne devient
  « Clôturée » toute seule ; rien n'en dépendait), et le badge d'un brouillon (sans
  numéro) affiche désormais **« Brouillon »**.
- **Purge de la corbeille** : suppression **physique** automatique des brouillons
  supprimés depuis plus de **30 jours** (tâche worker quotidienne idempotente et
  journalisée ; jamais une lettre numérotée ou signée).
- **Contraste** : onglets **Chauffeur / Bureau** actifs en **anthracite sur
  orange** (plus de texte blanc), vérifié par un test.

## [0.1.0-beta.17] — 2026-11-12

Saisie rendue utilisable : champs de recherche (combobox façon Odoo) et création
rapide, à la place des listes déroulantes natives. « On simplifie tout au max. »

### Comboboxes (champ de recherche)
- Les `<select>` Client, Projet, Contact, Camion, destinataire, sites de
  chargement/déchargement, articles, prestations et matériel deviennent des
  **champs de recherche** : on tape, la liste s'ouvre **juste sous le champ** et
  filtre en direct, **insensible à la casse ET aux accents**, sur le **nom** ET un
  **alias** éventuel (« jean » trouve **EJL (Jean Lefebvre)**, « svtp » trouve
  **Société Voirie de Travaux Publics (SVTP)**). Portion trouvée **surlignée**.
- **Champ vide au focus** : **récents d'abord** (derniers utilisés par ce
  chauffeur, mémorisés sur l'appareil), puis le reste **par ordre alphabétique**.
- Dernière ligne **« + Créer "texte" »** (comme Odoo) → ouvre la **fiche rapide**.
- **Croix** pour vider, **crayon** pour modifier la fiche choisie.
- **Projet et Contact filtrés par le client** ; changer de client purge une
  valeur devenue incohérente. Projet désormais **facultatif**.
- iOS : **font-size 16 px** (pas de zoom), liste scrollable, fermeture au tap à
  l'extérieur, **ARIA** combobox/listbox, placeholder gris « Choisir ou taper… ».
- Le `<select>` natif reste la source de vérité (value + autosave inchangés) :
  le combobox ne fait que le piloter. Fonctions pures testées (`combobox.test.mjs`).

### Fiche rapide (bottom sheet)
- Création / modification express **par-dessus le formulaire** : Client (raison
  sociale, **adresse imprimée sur la lettre**, SIREN), Projet (nom, client),
  Contact (nom, e-mail, téléphone, client), Site (nom, adresse), Article (nom).
  Après enregistrement, l'élément est **sélectionné automatiquement**.

### Client référencé directement sur la lettre
- La lettre porte désormais une colonne **`client_id`** (le client n'est plus
  déduit du projet). Migration **0018** additive : reprise des lettres existantes
  depuis le client de leur projet. PDF : ligne **Projet** masquée si vide.

### Droits (RLS) + tests
- **Chauffeur** : peut **créer** client / projet / contact / chantier, et modifier
  **les fiches qu'il a créées** (`created_by`). **Bureau** : tout. Un chauffeur ne
  modifie pas la fiche d'un autre. **Alias** de recherche sur les clients (jamais
  affiché comme raison sociale), **sans renommer** les clients. Tests SQL
  (`test_rls.py`, `test_client_direct.py`) et unitaires (filtrage accents/alias,
  récents, surbrillance).

## [0.1.0-beta.16] — 2026-11-12

Correctif iPhone (retour de Manu sur Safari iOS, formulaire en prod beta.15).

### Champs Date / Heures natifs (Safari iOS)
- **Alignement corrigé** : avec `-webkit-appearance:none`, iOS laissait le texte
  des champs **Date** et **Heures** **collé en haut** de la case, et la case Date
  **plus haute** que les autres champs. Les champs date/heure ont désormais la
  **même hauteur** (56 px, comme les selects Camion/Client…), le **même padding**,
  le **texte centré verticalement** et **aligné à gauche** (`display:flex;
  align-items:center`, `::-webkit-date-and-time-value { margin:0; text-align:left }`,
  `::-webkit-datetime-edit { padding:0 }`).
- **Icône Lucide** (calendrier / horloge) reposée à droite des champs, l'indicateur
  natif disparaissant avec `appearance:none`. Décorative : le picker natif s'ouvre
  toujours en touchant le champ.

### Listes déroulantes
- Les listes vides (**Client, Projet, Contact**, Camion, destinataire) affichent
  désormais l'invite grise **« Choisir… »** au lieu de **« — »**.

### Heures par défaut
- Un chauffeur **sans historique** (aucune lettre précédente) voit un créneau
  **07:00–16:00** pré-rempli. Sinon, la **mémoire de la dernière lettre** est
  conservée (inchangé).

### Tests
- Nouvelle vérification **Playwright WebKit** (moteur Safari, UA iPhone iOS 26,
  393×852, fr-FR / Europe-Paris) : `getBoundingClientRect` contrôle que la hauteur
  des champs Date/Heures == celle d'un select (écart < 2 px) et que le centrage
  vertical est en place. Captures WebKit clair + sombre du bloc Date + Heures.

## [0.1.0-beta.15] — 2026-11-12

Simplification du formulaire (décisions de Manu : « on simplifie tout au max »).

### Heures en créneaux (remplace « Heures régie »)
- Le champ texte libre **« Heures régie »** devient **« Heures »** : une liste de
  **créneaux** (heure de début + heure de fin, sélecteur d'heure natif 24 h, pas
  de 15 min). Boutons **« + Ajouter un créneau »** et croix pour supprimer.
  Exemple : `8h00–17h00` ou `8h00–12h00 · 13h00–17h00`.
- **Astreinte** : si la fin est antérieure au début, c'est un passage au
  lendemain, accepté **sans message ni mention**.
- **Mémoire** : une nouvelle lettre **reprend les créneaux de la dernière lettre
  du même chauffeur** (RPC `dernieres_heures`).
- **Stockage** : colonne `heures` **jsonb** (migration **0017** additive et
  idempotente). L'ancien texte `heures_regie` est **migré au mieux** (créneau
  unique quand le format est reconnu), sinon **conservé en lecture**.
- **PDF** : une ligne **« Heures 8h00–12h00 · 13h00–17h00 »**, uniquement si au
  moins un créneau.

### Date unique
- Un seul champ **« Date »** (le jour du transport). Suppression de la **« Date
  d'établissement »** séparée et de l'**« Heure de départ » par tour**. Date
  librement modifiable (passé compris) par tous. `created_at` / `updated_at`
  conservés en base, jamais affichés.
- **PDF** : une seule ligne **« Établie et prise en charge le JJ/MM/AAAA »**.

### Suppression / annulation des lettres NON signées
- **Brouillon sans numéro** → **corbeille** (restaurable **30 jours**).
- **Lettre numérotée non signée** → statut **« Annulée »** + **motif court**
  (Doublon / Erreur / Autre + précision), **numéro conservé**, masquée des listes.
- **Lettre signée** → **jamais supprimable** (bouton caché, refus serveur).
- **Chauffeur** : ses propres lettres non signées ; **bureau** : toutes.
  **Journal qui / quand** via l'audit générique. RPC `lv_supprimer` /
  `lv_restaurer`, vue `lv_corbeille`. **RLS + tests SQL** (`test_suppression.py`).

### Catalogue (démo alignée sur le vrai catalogue)
- Démo : article **« Grave »** unique (plus de « Grave 0/31,5 ») ; la
  granulométrie reste en **commentaire interne** uniquement. Le seed serveur
  (0007) avait déjà une seule « Grave ».

### Saisie des quantités
- **Virgule décimale française** **affichée** (`3,5`) **et acceptée** (tours et
  prestations).

### Divers
- Version `0.1.0-beta.15` (VERSION, service worker, cache `?v=15`, smoke CI).
- Captures Playwright : **formulaire (Date + Heures 2 créneaux)** et **menu de
  suppression / annulation** (iPhone, clair + sombre).

## [0.1.0-beta.14] — 2026-11-12

Correctif (retours iPhone de Manu).

### Logo
- **Régression corrigée** : sur iPhone, le logo KERLAM de l'en-tête retombait en
  police système (Arial) au lieu de **Sarpanch**. La police (réservée au logo
  depuis beta.11) est désormais **préchargée** (`<link rel="preload">`),
  **précachée par le service worker** et servie **immuable** (`?v=`), et déclarée
  en **`font-display: block`** (plus de flash). Sarpanch utilisée pour le logo
  partout — **en-tête, écran de connexion, PDF** — et toujours interdite ailleurs
  (`scripts/check-sarpanch.py`).
- **Test Playwright** : vérifie via `document.fonts` + `getComputedStyle` que le
  logo est bien rendu en Sarpanch (police chargée) et capture un gros plan du logo
  (clair + sombre).

### Formulaire
- **Lignes de chargement** : le nom d'article occupe toute la largeur (sur sa
  propre ligne) ; quantité + unité + suppression en dessous. Nom complet lisible
  sur 393 px (plus de « Grave 0/… » tronqué).

### Libellés
- **« Projet / régie » → « Projet »** partout (front, PDF, tests).

### Catalogue / parc
- **Article commun ajouté** : « DIB (déchets industriels banals) »
  (migration 0016 additive et idempotente).
- **Matériel « 20 t 8×4 bi-benne »** (SANS grue) **désactivé** (`actif=false`,
  jamais supprimé) ; les 4 autres restent actifs.

### Captures CI
- Playwright force la locale **fr-FR** et le fuseau **Europe/Paris** (dates en
  JJ/MM/AAAA, heures en 24 h).

## [0.1.0-beta.13] — 2026-11-12

Item **H** du lot reporté : bloc **« Prestations »**, à part, placé **AVANT les
tours** dans le formulaire de la lettre de voiture **et** sur le PDF. **C**
(création rapide) reste à faire.

### (H) Prestations
- **Bloc « Prestations » distinct**, au-dessus des tours. Une ligne =
  **prestation + quantité + unité + matériel**. Le **matériel** (type de
  véhicule) est **déduit du camion** de la lettre (`bon.camions.materiel_id`) et
  reste **modifiable** sur la ligne. Choisir une prestation applique son **unité
  par défaut** (catalogue).
- **Report automatique** : à chaque **nouvelle lettre**, la **première prestation
  de la dernière lettre du chauffeur** est reprise (modifiable / supprimable),
  via l'RPC `api.derniere_prestation`. Persistée dès que la lettre existe.
- **Catalogue commun `bon.prestations`** (libellé, unité par défaut, commentaire
  interne **jamais imprimé**, actif) — **écran bureau « Prestations »** (liste +
  Nouveau + édition + désactivation), comme Articles. Seed : *Jour de régie avec
  chauffeur* (jour) · *Heure supplémentaire jour* · *… nuit* · *… week-end*
  (heure) · *Astreinte* (unité).
- **`bon.materiels`** seed : *15 t 6×4 bi-benne grue* · *20 t 8×4 bi-benne* ·
  *20 t 8×4 bi-benne grue* · *20 t 8×4 ampliroll grue* · *Mini-pelle sur
  chenilles 2–2,8 t*.
- **PDF** : tableau **« Prestations » sobre** (Prestation | Quantité | Unité |
  Matériel) **avant** l'état récapitulatif des tours. **Pluriels FR** corrects
  (1 jour / 2 jours, 1 heure / 3 heures).
- **Migration 0015** additive et idempotente : tables `bon.materiels`,
  `bon.prestations`, `bon.lv_prestations` (rattachée à la lettre), colonne
  `bon.camions.materiel_id`, vues `api.*`, RPC de report. **RLS** identique aux
  articles (lecture tous rôles, écriture bureau ; lignes de prestation écrites
  par le chauffeur de la lettre, comme les lignes de chargement). **Tests** RLS +
  seed + report, tests worker (rendu + pluriels).

## [0.1.0-beta.12] — 2026-11-11

Item **D** du lot reporté + retouches. H (prestations) et C (création rapide)
restent à faire (budget).

### (D) Un seul « Client », plus d'« expéditeur » dans l'appli
- **Suppression du champ « Expéditeur »** et de la case « destinataire identique
  à l'expéditeur ». Le mot **« expéditeur » n'apparaît plus dans le front** —
  **test CI** `scripts/check-no-expediteur.py`. L'expéditeur figure uniquement sur
  le **PDF**, **dérivé du client** (raison sociale + adresse).
- **« Destinataire » = sélecteur** : **Identique (client)** par défaut, **un autre
  client**, ou **Autre…** (saisie libre).
- **Migration 0014** : sauvegarde (table `bon.lv_expediteur_backup` = liste des
  lettres touchées) puis neutralisation de l'ancien expéditeur « KERLAM ».

### Retouches (demandes de Manu)
- **PDF** : plus aucun **badge/filigrane de statut** (« Non signée » retiré).
- **Accord singulier/pluriel** partout (« 1 lettre de voiture » / « 2 lettres de
  voiture »…), plus de « lettre(s) ».

## [0.1.0-beta.11] — 2026-11-11

Lot correctif (retours iPhone de Manu). Items A, B, E, F, G, I livrés ; C, D, H
reportés (budget) au lot suivant.

- **(A)** En-tête du formulaire : plus de « — ». Tant qu'aucun numéro n'est
  attribué, un discret **« Brouillon »** ; dès l'attribution, **« KER-xxxxx » en
  police système** (plus de Sarpanch).
- **(B)** Champs **date / heure / nombre** qui débordaient sur iPhone : largeur
  100 %, `appearance:none`, `min-width:0`, `box-sizing`, alignés comme les autres
  champs. Le test « pas de scroll horizontal » couvre les formulaires ouverts.
- **(E)** **Suppression totale de la charge estimée / alerte de surcharge / %
  PTAC** (formulaire, PDF, hors-ligne). Le PTAC et le poids à vide restent sur la
  **fiche camion** uniquement.
- **(F)** Police **Sarpanch réservée au logo KERLAM** (front + PDF) — **test CI**
  `scripts/check-sarpanch.py`.
- **(G)** **Adresse KERLAM = « 2 rue des Plantes, 77410 Villevaudé »** partout :
  PDF (config `KERLAM_ADRESSE`), e-mails `otp_fr.html` / `action_fr.html`, pages
  légales du front, SPEC. Plus aucune occurrence « Victor Drouet » / « Marguerites ».
- **(I)** Unité de chargement **« big bag »** ajoutée (tonne, m³, unité, big bag) ;
  **pluriel sur le PDF (« 3 big bags »)**, mémoire de dernière unité par
  chauffeur/article conservée. `unite_label()` worker testé.

## [0.1.0-beta.10] — 2026-11-11

Lot 2 — (f) accueil chauffeur + signature électronique Documenso.

### Accueil chauffeur = lettres non signées
- L'**accueil du chauffeur** est désormais la **liste de ses lettres de voiture
  non signées** (la plus récente en haut) : numéro / brouillon, date, statut
  (brouillon / à signer / en attente de signature).
- **Gros bouton « Nouvelle lettre de voiture »** (Lucide plus) en haut.
- **Case à cocher par ligne** + **« Tout sélectionner »**. Toucher une ligne
  ouvre la lettre. Filtre **« Signées »** (les signées sortent de la liste).
- **Groupage** limité aux lettres d'un **même contact signataire** (message clair
  sinon). Logique pure testée (`assets/signature-group.js`).
- **Barre « Signer (N) »** collée en bas dès qu'une case est cochée → choix
  **« Sur place (sur ce téléphone) »** / **« Par mail »** (Lucide pen-line / mail).

### Signature Documenso (sign.kerlam.fr)
- **Sur place** : une enveloppe Documenso par lettre (sans e-mail) ; le front
  enchaîne les liens de signature sur le téléphone.
- **Par mail** : **une seule enveloppe groupée** (PDF des N lettres fusionné)
  envoyée au contact signataire ; les lettres passent **« en attente de
  signature »** jusqu'au retour, détecté par **polling worker** (toutes les 3 min),
  puis le **PDF signé est archivé** (bucket privé) et les lettres **marquées
  signées**.
- **Clé API Documenso UNIQUEMENT côté worker** (`DOCUMENSO_API_KEY`, `.env` VPS
  chmod 600) : jamais exposée au front, ni en base, ni committée. Client v1
  (`worker/app/documenso.py`), orchestration (`worker/app/signature.py`),
  endpoints `POST /worker/signature/{sur-place,par-mail,poll}` authentifiés par le
  jeton de session Supabase, contrôle d'accès bureau/chauffeur. Migration 0013
  (suivi `documenso_document_id`, `signature_mode`, `signed_pdf_path`). Tests
  (client mocké, groupage, états).

## [0.1.0-beta.9] — 2026-11-11

Lot 1b (finitions des retours beta.8). CI verte, images publiées, déployé.

- **Statuts en français + pastilles de couleur** : plus aucun code brut affiché
  (« preparee » → **Préparée**, « a_signer » → **À signer**, « en_cours » →
  **En cours**, « envoyee » → **En attente de signature**, « signee » →
  **Signée**, etc.). Libellés centralisés (`assets/status-labels.js`, testé) ; la
  classe CSS de la pastille garde le code brut (couleur). **Test CI** : la passe
  captures (Playwright) **échoue si un code de statut brut s'affiche** à l'écran.
- **Dates au format français JJ/MM/AAAA** partout : listes (fin de l'ISO
  2026-11-12) **et PDF** (« Établie le 11/11/2026 »).
- **PDF — identité KERLAM** : **SIREN 838 377 331** (du Kbis) renseigné, mis en
  **paramètre de configuration du worker** (`KERLAM_SIREN`) ; adresse du **siège**
  (13 allée des Marguerites, 77410 Claye-Souilly) également configurable
  (`KERLAM_ADRESSE`). **Logo du PDF en police Sarpanch 900** (même woff2 que
  l'appli), KER #808080 / LAM #FD8008.
- **Brouillon sans numéro** : affiché **« Brouillon du JJ/MM — client »** (date +
  client si connu) au lieu de « (brouillon) ».

## [0.1.0-beta.8] — 2026-11-11

Lot 1 des gros chantiers (retours Manu). CI verte, image publiée, déployée.

### (e) Fin de l'abréviation « LV » dans l'interface
- **« lettre(s) de voiture » en toutes lettres partout** : titres, cartes,
  « Lettres de voiture aujourd'hui », boutons, menus latéral/« Plus », messages,
  aides, et le PDF. Onglet de la barre du bas : **« Lettres »**. Inchangés : le
  `short_name` du manifest (**« LV KERLAM »**) et les numéros **KER-xxxxx**.
- **Test CI anti-« LV »** (`scripts/check-no-lv.py`) : échoue si un libellé
  VISIBLE (texte HTML, attributs `aria-label`/`title`/`placeholder`, chaînes JS
  affichées) contient le mot « LV » isolé ; commentaires et code ignorés.

### (d) Vue chauffeur par défaut + sélecteur Chauffeur | Bureau
- **Vue chauffeur par défaut pour TOUS les utilisateurs** au premier lancement.
- **Sélecteur segmenté Chauffeur | Bureau** (icônes Lucide truck / briefcase),
  visible **uniquement pour les rôles bureau** : dans l'en-tête à droite du logo
  sur ordinateur, **en haut du menu « Plus »** sur mobile (l'en-tête mobile reste
  logo seul). Dernier mode **mémorisé sur l'appareil** (localStorage, try/catch).
- Le sélecteur ne donne **aucun droit** (RLS inchangée). **Pile d'annulation
  remise à zéro** au changement de mode. Navigation et contenu cohérents (un
  utilisateur bureau qui ouvre une section bureau bascule en vue bureau).

### (g) Fin du mode « Contrôle » → bouton PDF par lettre
- **Suppression complète** du mode/écran/carte/route « Contrôle ».
- **Bouton icône PDF** (Lucide file-down, `aria-label`/`title` « Exporter en
  PDF », aucun texte) dans chaque lettre ouverte **et** en action de ligne des
  listes. Génère le **PDF officiel** via le worker (WeasyPrint, mentions art. 4
  de l'arrêté du 9/11/1999 + état récapitulatif des tours, **bandeau « Non
  signée »** si la lettre n'est pas signée) et le partage via
  `navigator.share({files})` si disponible, sinon téléchargement.
- **Hors ligne** : le PDF de chaque lettre **non signée du chauffeur connecté**
  est régénéré (debounce) après chaque modification et mis en **cache local**
  (IndexedDB) ; sans réseau, le bouton affiche le PDF en cache avec
  **« généré le JJ/MM à HH:MM »**. **Cache purgé à la déconnexion.**
- Worker : nouveau point d'accès **`POST /worker/lv/{id}/pdf`** authentifié par
  le **jeton de session Supabase** (HS256, `JWT_SECRET`), contrôle d'accès
  explicite (bureau = tout ; chauffeur = ses lettres). Tests (génération, cache,
  purge, décodage de session, bandeau).

## [0.1.0-beta.7] — 2026-11-11

### En-tête épuré (retour Manu « point 0 »)
- L'en-tête ne contient plus que le **logo KERLAM**, le bouton **Annuler** (dans
  les formulaires) et l'**état de synchro affiché UNIQUEMENT en cas de problème**
  (envoi en cours = spinner discret ; hors ligne = nuage barré orange + « Hors
  ligne – N en attente » ; rien quand tout est enregistré). Supprimés de la barre :
  avatar/nom/rôles, **thème** (→ Réglages) et pastille « Enregistré ». Idem sur
  ordinateur. Déconnexion accessible depuis **Réglages** (menu Plus).

### Divers retours
- **(a)** Pied de l'écran de connexion : suppression du doublon « Installer
  l'appli » (on garde le bouton « Comment installer » + Confidentialité + Conditions).
- **(b)** **Liste blanche GoTrue réactivée** (hook `before_user_created`) : une
  adresse non autorisée reçoit « Accès non autorisé » (**403**) et **aucun mail**
  n'est envoyé ni aucun compte créé ; les utilisateurs listés (Google ou code
  e-mail) se connectent normalement. Testé (`intrus@example.invalid` → 403, 0 mail ;
  `manu@kervizic.fr` inchangé).
- **(c)** **Aucun émoji** comme icône dans le front : tout en **icônes Lucide**
  (boutons Fermer = X, etc.), sauf logo Google et logo texte KERLAM. **Test CI
  anti-émoji** (`scripts/check-no-emoji.py`).

### Reste à faire (gros chantiers, lots suivants)
- **(e)** « lettre(s) de voiture » en toutes lettres partout (abandon de « LV »).
- **(d)** vue chauffeur par défaut + sélecteur **Chauffeur | Bureau** (mémorisé).
- **(f)** accueil chauffeur = liste des lettres non signées + sélection/groupage +
  signature Documenso (sur place / par mail).
- **(g)** suppression du mode « Contrôle » → bouton **PDF** (icône) par lettre,
  hors ligne, via le worker WeasyPrint.
- **(h)** Profil > **Mes documents** chauffeur (permis, carte conducteur, FCO,
  CACES) depuis le bucket privé `chauffeur-docs`.

## [0.1.0-beta.6] — 2026-11-11

### Retours iPhone de Manu
- **Annulation** : un seul bouton **« Annuler »** (icône Lucide rotate-ccw), plus
  de bouton « Refaire » (ni `Ctrl+Maj+Z`/`Ctrl+Y`). Le bouton n'apparaît QUE dans
  un formulaire et SEULEMENT après une modification, et se masque quand la pile
  est vide. La pile est **remise à zéro à chaque sortie de formulaire** (changement
  d'écran/onglet). Logique extraite dans `assets/undo-stack.js` (**testée**, 7 cas).
- **En-tête mobile** : pastille « Enregistré » remplacée par une **icône d'état
  compacte** (coche verte / spinner bleu / nuage barré orange, `aria-label`), texte
  complet seulement sur ordinateur. Nom « … · bureau » remplacé par un **avatar
  rond** (initiale) qui ouvre les Réglages. Bouton thème **déplacé dans Réglages**
  sur mobile.
- **Barre d'onglets** : émojis remplacés par des **icônes Lucide** (trait 2) —
  Tableau=layout-dashboard, LV=clipboard-list, Planning=calendar-days, Plus=ellipsis,
  Aujourd'hui=truck, Mes LV=list, Contrôle=check-circle, Réglages=settings. Gris
  **#595959** inactif, orange **#FD8008** actif. Plus aucun émoji comme icône
  (corbeille, liste de sites, navigation, position → Lucide).
- Job CI captures exécuté dans l'image **Playwright officielle** (fiabilise le test
  « pas de scroll horizontal », supprime la dépendance apt).

## [0.1.0-beta.5] — 2026-11-11

### Mobile — interface repensée (bug : illisible sur iPhone)
- Sous **900 px** : fini le menu latéral fixe qui mangeait l'écran → **barre
  d'onglets en bas** adaptée au rôle (chauffeur : Aujourd'hui · Mes LV · Contrôle ·
  Réglages ; bureau : Tableau · LV · Planning · **Plus**) + **tiroir « Plus »**
  plein écran (toutes les sections). Ordinateur (≥ 900 px) : menu latéral conservé.
- En-tête **collé en haut** et respectant l'encoche (`env(safe-area-inset-top)`),
  barre d'onglets avec `env(safe-area-inset-bottom)`, `viewport-fit=cover`.
- Titres mobiles ~23 px (plus de « Tableau de bord » géant), cartes de synthèse en
  **2 colonnes** pleine largeur, zones tactiles ≥ 44 px, **aucun débordement
  horizontal** (test automatique en CI sur chaque écran).
- **Chiffres des cartes** en police système (la **Sarpanch est réservée au logo**).

### Nom de l'application (installation)
- `name` = **« Lettre de Voiture KERLAM »**, `short_name` = **« LV KERLAM »**,
  meta `apple-mobile-web-app-title` et `application-name` alignés.

### Installation PWA — refonte « comme les pros »
- Nouveau moteur de détection **OS + navigateur + version** (`assets/install-detect.js`,
  pur et **testé**, 25 cas d'UA réels). N'affiche QUE les étapes de l'appareil courant,
  avec un dépliant **« autres appareils »** (liste complète). Pictos SVG inline proches
  de l'interface réelle, libellés FR **exacts**.
- Cas couverts : iOS 26 Safari (barre compacte « ••• » → Partager), iOS 16.4–18 Safari,
  iOS Chrome/Edge/Firefox, navigateur intégré iOS (Gmail/Facebook/Instagram… → « Ouvrir
  dans Safari » + copier le lien), Android Chrome/Edge/Samsung/Firefox/Opera (invite
  native `beforeinstallprompt` sinon étapes), Mac Safari 17+ (Fichier → Ajouter au Dock),
  Chrome/Edge ordinateur (barre d'adresse / menu), Firefox & Safari anciens (honnête :
  pas d'installation → Chrome/Edge ou mise à jour).
- Bouton adaptatif : **« Installer l'appli »** si invite native dispo, sinon
  **« Comment installer »**. Masqué si déjà installée. Page `/installer/` refondue
  (appareil courant en tête + tous les appareils).

### Robustesse
- `config.js` **versionné** (`?v=`) et servi **no-cache** : plus aucun téléphone ne
  garde l'ancien `config.js` (localhost) en cache. Cache du service worker bumpé (beta.5).
- Job CI **tests JS** (`node --test`) pour la détection d'installation.

## [0.1.0-beta.4] — 2026-11-11

### Charte finale (validée Manu)
- Palette **définitive** : orange **#FD8008**, gris de marque **#808080**,
  gris texte **#595959** (dérivé AA ~7:1 pour le texte secondaire sur blanc),
  anthracite #2B2B2B, orange foncé #D46B06 (hover). Remplace #4C4C4C/#5E5E5E.
  `#808080` **jamais** utilisé pour du texte courant (contraste insuffisant),
  réservé logo/filets/accents non textuels. Mode sombre inchangé (suit le
  réglage du téléphone). Appliquée partout : front, **PDF** (worker/lv.html),
  **e-mail OTP**, `theme_color` du manifest.
- **Logo** : « KER » exactement **#808080**, « LAM » exactement **#FD8008**,
  identiques en clair et en sombre. Police **Sarpanch 900 (Black)** auto-hébergée
  (woff2 + OFL), remplace la graisse 800.

### Icônes (validées Manu)
- Jeu d'icônes définitif : `favicon.svg` (+ png 16/32), `apple-touch-icon.png`,
  `icon-192/512.png` et `icon-maskable-512.png`. `<link rel="icon"
  type="image/svg+xml">` + png + apple-touch ; manifest 192/512 « any » + 512
  « maskable ». **Fin de la génération au build** (Dockerfile + CI nettoyés ;
  `scripts/gen-icons.py` et `build-assets/Sarpanch.ttf` supprimés). Cache du
  service worker bumpé. Licence **ISC** (Lucide `clipboard-list`) + **OFL**
  (Sarpanch) dans `front/LICENSES-THIRD-PARTY.txt`.

### Installation de la PWA
- Bouton **« Installer l'appli »** sur l'écran de connexion (pied de page) et
  dans l'app (Réglages) ; **masqué si déjà installée** (`display-mode:
  standalone` / `navigator.standalone`).
  - Android/Chrome/Edge : capture de `beforeinstallprompt` → invite native ;
    sinon instructions manuelles (menu ⋮).
  - iOS/iPadOS : fiche d'aide FR (Safari → Partager → Sur l'écran d'accueil →
    Ajouter) avec pictos **SVG inline** ; message dédié si navigateur intégré
    (Gmail, Chrome iOS, Facebook, Instagram…) → « ouvrir dans Safari ».
- Page autonome **`/installer/`** (iOS + Android + ordinateur), liée en pied de
  page.

### Pages légales
- **`/confidentialite/`** et **`/conditions/`** intégrées au front (mêmes
  adresses), liens en pied de page.

### Connexion
- Google **OU** code e-mail à 6 chiffres (liste blanche) : documenté de bout en
  bout dans `deploy/README.md` (client OAuth générique « KERLAM web », redirect
  `https://api.kerlam.fr/auth/v1/callback`, secrets Bitwarden, SMTP Documenso,
  expéditeur `bon@kerlam.fr`).

### Correctifs / technique
- `worker` : alias **`/worker/health`** (= `/worker/healthz`).
- CSP stricte respectée : suppression des derniers `style=`/`onclick=` inline
  (Planning, sélecteur de site, documents chauffeur) → classes CSS + listeners.

## [0.1.0-beta.3] — 2026-11-11

### Charte & logo
- Nouvelle charte : orange **#FD8008**, gris **#4C4C4C** (remplacent #FF9300 /
  #5E5E5E partout : front, PDF, e-mails). Orange foncé recalculé **#D46B06**.
  Contrastes WCAG AA vérifiés : texte **anthracite** sur orange (5.57) ; l'orange
  n'est pas utilisé comme texte sur fond clair (réservé surfaces/logo/icônes).
- Logo = texte « KERLAM » en police **Sarpanch** (SIL OFL, graisse 800
  auto-hébergée en woff2 + `OFL.txt`) ; « KER » gris, « LAM » orange ; « KER »
  gris clair en mode sombre. Plus d'Arial Black.
- Icônes PWA générées **au build** (`scripts/gen-icons.py`, Pillow) : « KL » en
  Sarpanch sur fond anthracite (192, 512, maskable 192/512, apple-touch 180,
  favicon).

### Métier
- **Rôles cumulables** : un utilisateur peut être chauffeur ET bureau. RLS et
  helpers adaptés (`roles[]`).
- **Pré-remplissage des tours** : un nouveau tour reprend le lieu de déchargement
  du tour précédent comme lieu de chargement ; le premier tour reste vierge.
- **Documents chauffeur** (bureau seulement, RLS) : permis + catégories datées,
  FCO/code 95, carte conducteur chrono (+ dernier téléchargement), CACES (n par
  chauffeur). Scans recto/verso dans un bucket Storage **privé** `chauffeur-docs`
  (politique bureau, URL signées courtes). **Alertes 60 j**, document expiré en
  rouge, retard de téléchargement carte conducteur (> 28 j). **Purge** des scans
  au départ (`date_sortie`). Un chauffeur ne voit pas ces documents, même les siens.
- **Réglages** (table + écran bureau) : envoi en signature **manuel seulement**
  (jamais automatique), copie des mails finaux Documenso à `contact@kerlam.fr`,
  seuils d'alerte. **Envoi groupé en signature** déclenché uniquement par bouton
  (`/worker/signature/envoi-groupe`) — Documenso hors périmètre.

### Front
- Écrans bureau réels (fin des « À venir ») : Projets, Clients + Contacts, Sites,
  Camions, Chauffeurs (+ documents), Articles, Utilisateurs, Planning, Réglages,
  Tableau de bord. Autocomplétion d'adresse api-adresse.data.gouv.fr + géocodage
  inverse. Redo (↷) fonctionnel. Mode démo (`?demo=1`) pour les captures.

### CI / déploiement
- Job **captures Playwright** (mobile clair/sombre + bureau) publié en artefact.
- Procédure Google Cloud mise à jour : **client OAuth web générique « KERLAM web »**
  partagé (origines bon/sign, redirections GoTrue + Documenso), secrets Bitwarden.

## [0.1.0-beta.2] — 2026-11-11

### Connexion — Google OU code e-mail (OTP)
- Deux méthodes de connexion : **« Continuer avec Google »** ou **« Recevoir un
  code par mail »** (code à usage unique à 6 chiffres, sans mot de passe, OTP
  e-mail GoTrue). Écran de connexion aux couleurs KERLAM, mode sombre auto,
  saisie e-mail puis code, renvoi du code après 60 s.
- **Session persistante** sur le téléphone (refresh token tournant : pas de
  reconnexion quotidienne).
- La **liste blanche** du bureau (e-mail + rôle chauffeur | bureau | désactivé)
  s'applique aux DEUX méthodes, par RLS **et** par un hook SQL optionnel
  « before user created » (`bon.gotrue_before_user_created`, migration 0009) qui
  refuse un e-mail non listé si GoTrue l'active. Une adresse non listée (Google
  ou e-mail) ne voit RIEN et obtient « Accès non autorisé, contactez le bureau ».
- **SMTP** : réutilise la connexion SMTP de Documenso du VPS (variables
  `GOTRUE_SMTP_*` uniquement dans le dépôt). Script
  `deploy/scripts/import-smtp-from-documenso.sh` qui recopie les valeurs depuis
  `/opt/documenso/.env` sans les afficher. Expéditeur : « KERLAM
  <bon@kerlam.fr> ». Modèle d'e-mail du code en français (`deploy/email/otp_fr.html`).
- Tests : liste blanche pour un e-mail Google et un e-mail OTP autorisés, et
  pour une adresse non autorisée (aucune donnée) ; hook de refus.

## [0.1.0-beta.1] — 2026-11-11

Première beta : socle complet, testé, avec CI et fichiers de déploiement.
**Aucun déploiement** n'est effectué par ce dépôt.

### Base de données (Supabase allégé)
- Schéma métier `bon` : utilisateurs (liste blanche), camions, chauffeurs,
  clients, contacts, projets, sites, articles, lettres de voiture, tours,
  lignes, compteur, mémoire d'unité, journal d'audit.
- Schéma exposé `api` : vues security_invoker + RPC (`lv_poids`, `prefill`,
  `sites_pour`, `site_doublon`, `lv_undo`, `set_derniere_unite`, `profil`).
- Schéma `svc` : jetons IA hachés (sha256), portée lecture/écriture, révocables.
- Règles métier en SQL : **numérotation KER-##### atomique** (continue, sans
  trou, attribuée au premier tour) ; **estimation de poids** vs PTAC (seuils
  100 %/105 %, « poids partiel ») ; **anti-doublon de site à 100 m** ;
  **liste de sites** ordonnée ; **pré-remplissage** avec priorité à la LV
  préparée ; **mémoire de la dernière unité** par chauffeur/article.
- **RLS** partout : chauffeur (ses LV), bureau (tout), non listé (rien).
- **Audit par triggers** + **undo** limité aux actions de son auteur et bloqué
  après signature ; suppressions douces.
- Migrations SQL numérotées (`0000`→`0008`) + **runner idempotent**
  (`supabase/apply.py`, table `meta.schema_migrations`, sauvegarde pg_dump).
- **Seed public** : 9 articles (nom + commentaire interne) et 9 sites communs
  YPREMA (géocodés via la BAN au premier démarrage).

### Worker (FastAPI)
- `/worker/version` (`{version, sha, schema_version}`), `/worker/healthz`.
- Lecture protégée par jeton IA : `/worker/lv`, `/worker/lv/{id}`,
  `/worker/alertes`, `/worker/referentiel/{kind}`.
- **PDF WeasyPrint** (gabarit A4 sobre, logo, **commentaire interne jamais
  imprimé**, destinataire identique recopié en entier, zone de signature
  réservée 44 × 22 mm pour Documenso).
- Clôture de minuit, géocodage du seed, OpenAPI `/worker/docs`. Rôle Postgres
  dédié `bon_worker` aux droits minimaux.

### Front (PWA vanilla ES)
- Coquille responsive (smartphone + bureau), charte KERLAM, **mode sombre
  automatique**, `supabase-js` vendorisé, service worker et **mise à jour
  automatique sûre** (`app-version.js`). Écrans « Aujourd'hui » et « Contrôle »
  les plus aboutis ; autres écrans présents en ébauche.

### MCP
- Serveur **lecture seule** : `lv_rechercher`, `lv_lire`, `alertes`,
  `referentiel_lister` (via l'API du worker, jeton haché).

### Déploiement & CI
- `deploy/` : `docker-compose.yml` (pile allégée réglée mémoire minimale, ports
  `127.0.0.1`, healthchecks), nginx `api.kerlam.fr` et `bon.kerlam.fr`, scripts
  de clés JWT et de sauvegarde S3 (rétention 30 j), `.env.example`, README
  (installation, contrôle mémoire, rollback, procédure Google OAuth).
- CI : ruff + tests worker + **tests SQL** (fonctions, RLS, rejouabilité) +
  **smoke compose** (seed, `/worker/version`, mémoire par service). Sur tag `v*`,
  publication des images `ghcr.io/kervizic/bon-kerlam-{worker,front}`.

### Hors périmètre (points d'extension prévus)
- Signature Documenso, envoi groupé, fin de mois / facturation, outils MCP en
  écriture.

[0.1.0-beta.8]: https://github.com/kervizic/bon-kerlam/releases/tag/v0.1.0-beta.8
[0.1.0-beta.3]: https://github.com/kervizic/bon-kerlam/releases/tag/v0.1.0-beta.3
[0.1.0-beta.2]: https://github.com/kervizic/bon-kerlam/releases/tag/v0.1.0-beta.2
[0.1.0-beta.1]: https://github.com/kervizic/bon-kerlam/releases/tag/v0.1.0-beta.1
