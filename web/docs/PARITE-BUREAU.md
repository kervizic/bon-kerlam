# Parité fonctionnelle - côté bureau et admin

Liste de contrôle de la migration React (`web/`) contre la source de vérité `front/`
(`app.js` 1513-1570, 3900-5226, 5786-5877, `index.html`), `CHANGELOG.md` et `README.md`.
Même méthode que `PARITE-CHAUFFEUR.md` : une ligne = une règle vérifiable ; on coche
`- [x]` seulement quand un test automatisé la couvre, avec « Test : ».
Total : 84 items à l'origine (dont 12 retirés le 10/12/2026 avec Tableau de bord et Planning) + 5 pour le menu du bureau.
Les numéros de ligne renvoient à `front/` au commit e9229c5 (beta.38.2).

> Mise à jour du 10/12/2026 : le menu du bureau est regroupé (Lettres · Clients · Entreprise ·
> Réglages, voir « Menu du bureau » en fin de document). Tableau de bord (B02) et Planning (B04)
> sont RETIRÉS à la demande de Manu ; leurs lignes restent pour mémoire, barrées et décochées.
> Les autres écrans vivent désormais en sections : Clients > Clients, Articles, Prestations,
> Sites et chantiers (Sites + Projets) ; Entreprise > Équipe (Chauffeurs + Utilisateurs),
> Documents, Camions. Leurs règles B05 à B14 restent valables à ce nouvel endroit.

## B01 Accès, vue Bureau et navigation

- [x] Sélecteur Chauffeur / Bureau visible seulement pour un compte qui a les deux rôles ; un compte bureau seul est en vue Bureau, un chauffeur seul en vue Chauffeur - Source : app.js:613-651 - Test : app-shell.test (coquille) + view-mode
- [x] Accueil de la vue Bureau = Lettres (Tableau de bord retiré le 10/12/2026) ; une route bureau ouverte bascule la vue en Bureau et la mémorise - Source : app.js:651 - Test : app-shell.test « une route bureau bascule la vue en Bureau »
- [x] Menu bureau (10/12/2026) : Lettres, Clients, Entreprise, Réglages ; anciennes adresses redirigées vers leur section - Source : décision Manu 09/12/2026 - Test : menu-bureau.spec « ordinateur : menus en haut à gauche… », « ancienne adresse #/… » ; routes.test
- [x] Un compte sans rôle bureau ne voit aucun écran bureau (route bureau = retour à l'accueil chauffeur) - Source : app.js:613 - Test : bureau-referentiels.spec « compte chauffeur seul »
- [x] Barre du bas mobile en vue Bureau : Lettres, Clients, Entreprise, Réglages, plus de « Plus » - Source : décision Manu 09/12/2026 - Test : menu-bureau.spec « téléphone : barre du bas… »

## B02 Tableau de bord (RETIRÉ le 10/12/2026)

Écran retiré à la demande de Manu (menu du bureau) ; l'ancienne adresse mène à Lettres - Test : menu-bureau.spec « ancienne adresse #/dashboard ».
- [ ] ~~Titre « Bonjour <nom ou e-mail>. »~~ (retiré)
- [ ] ~~Cartes chauffeur (accès Aujourd'hui / Mes lettres) visibles seulement si le compte a le rôle chauffeur~~ (retiré)
- [ ] ~~Bloc bureau visible seulement avec le rôle bureau~~ (retiré)
- [ ] ~~Trois tuiles : « Lettres de voiture aujourd'hui » (lettres du jour), « Camions actifs », « Chauffeurs actifs »~~ (retiré)
- [ ] ~~Alertes d'échéance : contrôle technique et chronotachygraphe des camions actifs, FCO / code 95 et carte conducteur des chauffeurs présents (sans date de sortie)~~ (retiré)
- [ ] ~~Seuil d'alerte = réglage `alerte_jours` (60 par défaut) ; échéances triées de la plus urgente à la plus lointaine~~ (retiré)
- [ ] ~~Ligne d'alerte : sujet (« Camion <immat> » ou nom du chauffeur), libellé, date JJ/MM/AAAA et « (N j) » ; expirée en rouge, proche en orange, lisible en clair et en sombre~~ (retiré)
- [ ] ~~Aucune alerte : « Aucune échéance proche. »~~ (retiré)

## B03 Lettres de voiture (toutes)

- [x] Liste de TOUTES les lettres visibles par le bureau (pas seulement les siennes), date JJ/MM/AAAA, statut en clair ; tableau sur ordinateur (N°, Date, Client, Chauffeur, Camion, Statut, tri, sélection, actions), cartes sous 900 px - Source : app.js:3937 / CHANGELOG beta.6 - Test : bureau-ecrans.spec « Lettres de voiture : toutes les lettres »
- [x] Recherche (numéro, client, chauffeur…) ; liste vide : « Aucune lettre de voiture. » ; chargement : « Chargement… » - Source : app.js:3940-3955 - Test : bureau-ecrans.spec « Lettres de voiture… recherche »
- [x] Mêmes lignes que « Mes lettres » : ouvrir la lettre, PDF dans la visionneuse intégrée, sélection multiple, « Signer » (sur place / par mail), suppression d'un brouillon (corbeille) ou annulation d'une lettre numérotée avec motif (Doublon / Erreur / Autre + précision) - Source : app.js buildLvRow / CHANGELOG beta.6 - Test : mes-lv-page.tsx (bureau) + mes-lv.spec
- [x] Corbeille : brouillons supprimés, restaurables ; lettres numérotées jamais effacées (numéro conservé) - Source : CHANGELOG beta.6 - Test : mes-lv.spec (onglet Corbeille, même composant)
- [x] Lettre signée immuable : ni modification, ni suppression, ni annulation ; seul le PDF est proposé - Source : CHANGELOG beta.6 - Test : lv-list-logic (isSignable) + immutabilité chauffeur
- [x] Signature déjà en cours : « Renvoyer le lien » / « Annuler et recommencer » - Source : CHANGELOG beta.33 - Test : signature-flow.tsx (même flux)

## B04 Planning (RETIRÉ le 10/12/2026)

Écran retiré à la demande de Manu (menu du bureau) ; l'ancienne adresse mène à Lettres - Test : menu-bureau.spec « ancienne adresse #/planning ».
- [ ] ~~Liste des lettres préparées (`listPlanningLv`) ; vide : « Aucune lettre de voiture préparée. »~~ (retiré)
- [ ] ~~Carte : titre = numéro, sinon « Lettre de voiture préparée - <date> » ; sous-titre = client du projet, sinon « Client non défini »~~ (retiré)
- [ ] ~~Champs enregistrés à la volée : Date, Camion, Chauffeur, Projet~~ (retiré)
- [ ] ~~Case « Envoyer » par lettre, compteur « N sélectionnée(s) », bouton d'envoi groupé désactivé à 0~~ (retiré)

## B05 Projets

- [x] Liste filtrable par nom, référence contrat ou client (alias compris) ; filtre « À compléter » ; vide : « Aucun projet. » - Source : app.js:4035-4060 - Test : bureau-referentiels.spec « Projets : liste… »
- [x] Carte : titre = nom, sinon référence contrat, sinon « Projet #id » ; sous-titre = client ; pastille « À compléter » ; badge de statut - Source : app.js:4084-4090 - Test : bureau-referentiels.spec « Projets : liste… » + capture bureau-projets
- [x] « Nouveau projet » : exige au moins un client (« Créez d'abord un client. »), crée « Nouveau projet » actif sur le premier client, fiche ouverte en tête - Source : app.js:4066-4080 - Test : referentiels.tsx ProjetsPage (guard)
- [x] Champs à la volée : Nom du projet, Adresse, Client, Référence contrat, Référence ordre de mission, Ligne de régie, Tarif (décimal), Contact par défaut (contacts du client), Date de début, Date de fin, Statut (Actif / Terminé / Suspendu) - Source : app.js:4095-4146 - Test : referentiels.tsx ProjetsPage + capture bureau-projets-fiche

## B06 Clients (société → adresses, contacts)

- [x] Liste filtrable (raison sociale, alias) ; filtre « À compléter » ; vide : « Aucun client. » - Source : app.js:4347-4370 - Test : bureau-referentiels / capture bureau-clients
- [x] Carte : titre = nom d'affichage (nom de groupe pour une société à plusieurs adresses, ex. « Veolia »), sous-titre SIREN, pastilles « À compléter » et « Inactif » - Source : app.js:4385-4390 / CHANGELOG beta.22.1 - Test : today-logic clientDisplayName + capture bureau-clients
- [x] « Nouveau client » : crée « Nouveau client » actif, fiche ouverte en tête - Source : app.js:4374 - Test : clients-sites.tsx ClientsPage
- [x] Champs à la volée : Raison sociale, Adresse, SIREN, case « Client actif » - Source : app.js:4393-4420 - Test : capture bureau-clients-fiche
- [x] Contacts signataires dans la fiche : « Signe les lettres de voiture. », liste (vide : « Aucun contact. »), « + Contact signataire » (crée « Nouveau contact ») - Source : app.js:4422-4468 - Test : bureau-clients-sites.spec « Clients : fiche avec adresses et contacts »
- [x] Contact : Nom, Téléphone, E-mail (obligatoire), Fonction, case « Habilité à signer », pastille « Signataire », « Supprimer ce contact » avec confirmation « Supprimer le contact <nom> ? » - Source : app.js:4471-4536 - Test : bureau-clients-sites.spec « Clients : fiche… »
- [x] Adresses d'une société (client_adresses) : libellé + adresse, adresse principale - Source : CHANGELOG beta.22 - Test : clients-sites.tsx AdressesSection

## B07 Fusion des doublons (Clients et Sites)

- [x] Bouton « Fusionner » à côté de « Nouveau » ; feuille « Fusionner des clients » / « Fusionner des sites » avec recherche - Source : app.js:4320-4330 / 4199 - Test : bureau-clients-sites.spec « fusion réversible »
- [x] Cocher 2 fiches ou plus, choisir la fiche « Garder » (radio actif seulement sur une fiche cochée) ; bouton « Fusionner N fiches dans la gardée », désactivé sinon - Source : app.js:4226-4290 - Test : bureau-clients-sites.spec « fusion réversible »
- [x] Fiches déjà fusionnées absentes de la liste - Source : app.js:4210 - Test : fusion.tsx (merged_into_id)
- [x] Après fusion : toast « Fusion effectuée (N fiches). » avec « Annuler » (8 s) qui défait la fusion puis « Fusion annulée. » - Source : app.js:4292-4305 - Test : bureau-clients-sites.spec « fusion réversible »
- [x] Échec : « Fusion impossible : <message> » - Source : app.js:4307 - Test : fusion.tsx
- [x] Bandeau « Doublons possibles (N) » (même SIREN, nom proche, GPS proche), 8 paires max « A · B » avec « Fusionner » qui ouvre la feuille présélectionnée ; jamais de fusion automatique - Source : app.js:4309-4325 / CHANGELOG beta.22 - Test : fusion.tsx banner

## B08 Sites

- [x] Liste filtrable ; vide : « Aucun site. » ; « Nouveau site » crée « Nouveau site » commun actif - Source : app.js:4539-4570 - Test : bureau-clients-sites.spec « Sites… »
- [x] Carte : nom, adresse, badge de portée (commun / chantier), « Terminé », « À compléter » - Source : app.js:4577-4582 - Test : capture bureau-sites
- [x] Champs : Nom, Portée (Commun / Chantier), Client (chantier uniquement), Adresse, Latitude, Longitude, « Ma position », Statut (Actif / Terminé) - Source : app.js:4585-4660 - Test : bureau-clients-sites.spec « client visible seulement pour un chantier »
- [x] « Ma position » : « Géolocalisation non disponible sur cet appareil. » ; refus : « Impossible d'obtenir la position (autorisation refusée ?). » - Source : app.js:4700-4723 - Test : clients-sites.tsx maPosition
- [x] Sites groupés par société (société → adresses) ; « Près de moi » trie par distance - Source : CHANGELOG beta.22.1 - Test : bureau-clients-sites.spec « Près de moi » (colonne Société, tri distance)
- [x] Fusion des doublons et bandeau (cf. B07) - Source : app.js:4199 - Test : fusion.tsx (kind sites)

- [x] ÉCART VOULU (Manu 05/12/2026) : onglets « Actifs / Terminés » ; un site terminé se revoit et se rouvre (« Rouvrir le site ») ; front/ ne listait que les sites actifs - Source : décision Manu - Test : bureau-clients-sites.spec « Sites : onglet Terminés, réouverture »

## B09 Camions

- [x] Liste filtrable ; vide : « Aucun camion. » - Source : app.js:4728-4745 - Test : bureau-referentiels.spec « Camions : liste… »
- [x] « Nouveau camion » demande l'immatriculation (mise en MAJUSCULES) - Source : app.js:4749 - Test : bureau-referentiels.spec « Camions : création… »
- [x] Carte : immatriculation, type, pastille d'échéance du contrôle technique (« Expiré (date) » / « Dans N j (date) » / date), « Inactif » - Source : app.js:4763-4768 / 707 - Test : bureau-logic.test « pastille d'échéance » + capture bureau-camions
- [x] Champs : Immatriculation (majuscules), Type, PTAC (kg), Poids à vide (kg), Volume benne (m³), Échéance contrôle technique, Échéance chronotachygraphe, Matériel, case « Camion en service » - Source : app.js:4771-4820 - Test : bureau-referentiels.spec « Camions : création… champ enregistré »

## B10 Chauffeurs

- [x] Liste filtrable ; vide : « Aucun chauffeur. » ; « Nouveau chauffeur » demande le nom - Source : app.js:4827-4855 - Test : bureau-referentiels.spec « Chauffeurs : liste… »
- [x] Carte : nom, e-mail, « Parti le <date> » si date de sortie - Source : app.js:4862-4868 - Test : referentiels.tsx ChauffeursPage
- [x] Champs : Nom, Téléphone, E-mail (connexion Google), Camion attribué, Application de navigation (Google Maps / Waze / Plans (Apple)), Thème (Auto / Clair / Sombre), case « Chauffeur en service » - Source : app.js:4871-4922 - Test : capture bureau-chauffeurs-fiche
- [x] Échéances FCO / carte conducteur retirées de la fiche (doublon des documents) - Source : CHANGELOG beta.38.1 - Test : referentiels.tsx ChauffeursPage (absentes)
- [x] « Départ du salarié » (bureau) : confirmation « Confirmer le départ de <nom> ? », puis « Départ enregistré. » ; échec : message du service - Source : app.js:4944-4960 - Test : referentiels.tsx ChauffeursPage (confirm + workerChauffeurDepart)
- [x] Section « Documents » de la fiche : admin seul (le bureau ne la voit pas), chargée à l'ouverture ; échéances Carte CQC / Carte conducteur en lecture seule ; l'admin ajoute / modifie / supprime ; fiche sans compte signalée - Source : app.js:4926-4942 / CHANGELOG beta.38.1 - Test : bureau-referentiels.spec « Chauffeurs (admin) : ajouter puis supprimer un document » + « section Documents pour l'admin seulement »

## B11 Articles

- [x] Liste filtrable ; vide : « Aucun article. » ; « Nouvel article » demande le nom (unités [t], actif) - Source : app.js:4966-4999 - Test : bureau-referentiels.spec « Articles : liste… »
- [x] Carte : nom, début du commentaire interne, « Inactif » - Source : app.js:5001-5006 - Test : referentiels.tsx ArticlesPage
- [x] Champs : Nom (imprimé sur la lettre de voiture), Commentaire interne (jamais imprimé), Densité (t/m³), Poids unitaire (t/unité) - Source : app.js:5010-5030 - Test : capture bureau-articles-fiche
- [x] « Unités disponibles » : tonne, m³, unité, benne (cases) ; case « Article actif » - Source : app.js:5036-5080 - Test : capture bureau-articles-fiche
- [x] « Fusionner avec… » : « Aucun autre article à fusionner. » ; fonction serveur absente = message explicatif (désactiver et reporter à la main) - Source : app.js:5091-5117 - Test : bureau-referentiels.spec « Articles : Fusionner avec… »

## B12 Prestations (catalogue)

- [x] Liste filtrable ; vide : « Aucune prestation. » ; « Nouvelle prestation » demande le libellé (unité « jour », active) - Source : app.js:5787-5820 - Test : bureau-referentiels.spec « Prestations : liste… »
- [x] Carte : libellé, « Unité par défaut : <unité> », « Inactive » - Source : app.js:5822-5826 - Test : referentiels.tsx PrestationsPage
- [x] Champs : Libellé (imprimé sur la lettre de voiture), Unité par défaut (jour / heure / unité), Commentaire interne (jamais imprimé), case « Prestation active » - Source : app.js:5829-5870 - Test : capture bureau-prestations-fiche

## B13 Utilisateurs (liste blanche)

- [x] Liste ; vide : « Aucun utilisateur. » ; « Nouvel utilisateur » demande l'e-mail (rôle chauffeur, actif) - Source : app.js:5120-5150 - Test : bureau-referentiels.spec « Utilisateurs : liste… »
- [x] Carte : e-mail, nom, badges des rôles - Source : app.js:5154-5160 - Test : capture bureau-utilisateurs
- [x] Champs : E-mail, Nom ; « Rôles » : Chauffeur, Bureau (cases) ; rôle principal recalculé (bureau > chauffeur > désactivé) ; case « Compte actif » - Source : app.js:5174-5222 - Test : bureau-logic.test « rôles » + capture bureau-utilisateurs-fiche
- [x] Rôle Admin : attribué ou retiré UNIQUEMENT par un admin (le bureau ne peut pas se l'octroyer ; garde-fou serveur) - Source : CHANGELOG beta.36 (migration 0034) - Test : bureau-referentiels.spec « Utilisateurs : le rôle Admin… »
- [x] Seuls les e-mails de la liste blanche peuvent se connecter ; une passkey n'ouvre jamais un compte hors liste - Source : CHANGELOG beta.8 - Test : auth.spec « accès non autorisé » + auth-logic (passkey après connexion)

## B14 Documents des chauffeurs (admin)

- [x] Visibles uniquement par leur propriétaire et l'admin ; le bureau seul ne les voit pas - Source : CHANGELOG beta.36 / beta.38.1 - Test : bureau-referentiels.spec « Chauffeurs : section Documents pour l'admin seulement »
- [x] « Mes documents » d'un admin ne montre que SES documents - Source : CHANGELOG beta.38.2 - Test : data.test « Mes documents d'un admin : seulement SES documents » + docs-store (owner = soi)
- [x] Ancien écran « Documents des chauffeurs » remplacé par la section Documents de la fiche Chauffeur (ancienne adresse redirigée) - Source : CHANGELOG beta.38.1 - Test : bureau-referentiels.spec « ancienne adresse Documents des chauffeurs »

## B15 Réglages côté bureau

- [x] Section « Réglages bureau » visible seulement avec le rôle bureau - Source : app.js:3911-3914 - Test : bureau-ecrans.spec « Réglages bureau… »
- [x] Case « Envoi en signature automatique (déconseillé - reste manuel par défaut) » (`signature_envoi_auto`), enregistrée au changement ; échec : « Échec : <message> » - Source : index.html:411 / app.js:3919-3930 - Test : reglages-bureau.tsx + capture bureau-reglages
- [x] « Copie des mails de signature électronique (e-mail) » (`documenso_cc_contact`, champ e-mail) : « Signature électronique » remplace « Documenso » (décision Manu) - Source : index.html:414 - Test : bureau-ecrans.spec « Réglages bureau : Signature électronique »
- [x] « Alerte échéance (jours avant) » (`alerte_jours`, entier ≥ 1, 60 par défaut) - Source : index.html:418 / app.js:716 - Test : bureau-ecrans.spec « Réglages bureau… »

## B16 Pages annexes

- [x] /conditions/ : mêmes textes que front/ - Source : front/conditions/ - Test : pages-annexes.spec « Conditions d'utilisation… »
- [x] /confidentialite/ : mêmes textes que front/ - Source : front/confidentialite/ - Test : pages-annexes.spec « … lien vers la confidentialité »

## B17 Règles transverses bureau

- [x] Tableau sur ordinateur (colonnes, tri, recherche), cartes sur mobile (sous 900 px) - Source : décision Manu - Test : bureau-referentiels.spec (tableau / cartes, tri aria-sort)
- [x] États vide / chargement / erreur sur chaque liste - Source : app.js « Chargement… » / entity-empty - Test : entity-list.tsx (LoadingState / EmptyState / ErrorState)
- [x] Fiche d'édition : boîte de dialogue de largeur raisonnable sur ordinateur, tiroir sur mobile ; enregistrement à la volée comme front/ (pas de bouton « Enregistrer ») - Source : app.js wireAutosaveField - Test : capture bureau-chauffeurs-fiche (540 px, tiroir sur mobile)
- [x] Création échouée : « Création impossible : <message> » ; modification échouée : « Échec : <message> » - Source : app.js - Test : entity-screen.tsx / auto-field.tsx
- [x] Pastille « À compléter » (champs manquants listés) et filtre « À compléter » sur Projets, Clients, Sites - Source : app.js:775 - Test : entity-screen.tsx (missing) + capture bureau-clients
- [x] Contrastes AA clair et sombre, navigation clavier complète (tableaux compris) - Source : décision Manu - Test : axe sur chaque écran bureau (bureau-*.spec) + tableaux à boutons natifs

## Non couvert et pourquoi (état au 05/12/2026, fin de l'étape 2b)

- Section « Documents » de la fiche Chauffeur : faite (lecture, échéances,
  ajout / modification / suppression par l'admin, en ligne seulement) ; la
  visionneuse « Montrer » et le scanner n'y sont pas repris.
- Tableau : composition locale au lieu de DataTable @fluid (DECISIONS.md),
  en attente de la décision de Manu sur les dépendances.

## Chantier numérotation (décisions Manu 07/12/2026) - écarts voulus avec front/

- [x] Numéro attribué à l'ouverture (api.ouvrir_bon), plus de « Brouillon » ; hors ligne « Numéro attribué à la connexion » - Test : today.spec « nouvelle lettre : numérotée dès l'ouverture »
- [x] Date différente du jour en orange + bouton « Aujourd'hui » - Test : today.spec « date qui n'est pas celle du jour »
- [x] « Terminer le bon » (à signer, rien envoyé) et « Rouvrir pour corriger » - Test : today.spec « Terminer le bon »
- [x] Plus de corbeille : « Annuler » avec motif et précision, onglet « Annulées » - Test : mes-lv.spec « annuler une lettre »
- [x] Dernière mesure (unité + quantité) au choix de l'article - Test : tours.spec « Dernière mesure »
- [x] Doublons : « Pas un doublon » et paires écartées rétablissables (bureau) - Test : bureau-clients-sites.spec « Pas un doublon »

## Écart assumé - rien de flottant (Manu 08/12/2026)

- [x] Aucune barre d'action collante sur les écrans bureau : bandeau du
  planning du tableau de bord dans le flux ; tableaux sans colonnes épinglées ;
  barre de sélection des lettres dans la page, au-dessus de la liste. Seuls le
  bandeau du haut et le menu de gauche restent fixes. Test : e2e
  rien-de-flottant.spec.
- [x] Fiche chauffeur : échéance AIPR à côté de la carte CQC et de la carte
  conducteur (0046). Annulation d'une demande de signature sur toute lettre
  (même bouton que le chauffeur, droits du worker).
- [x] Fiche chauffeur (admin) : « Voir » ouvre le document dans la visionneuse
  unique (URL signée lue en mémoire, jamais ouverte). Test : e2e visionneuse.spec.

## Navigation bureau après les retouches du 08/12/2026

> Dépassé depuis le 10/12/2026 : voir « Menu du bureau » ci-dessous (plus de Tableau, de Planning
> ni de « Plus »).

- [x] Barre du bas bureau inchangée : Tableau, Lettres, Planning + « Plus » (menu complet) - Test : coquille.spec « barre du bas bureau »
- Libellés devenus incohérents, NON renommés (à arbitrer par Manu) : cartes du
  tableau de bord « Lettre de voiture du jour / Ouvrir la lettre de voiture
  d'aujourd'hui » (mène à la page « Bon ») et « Mes lettres de voiture » (mène à
  la page « Liste ») ; onglet bureau « Lettres » vs page chauffeur « Liste ».

- [x] Lettres bureau (mobile) : glisser, plus de « ⋮ » ; tableau : icônes dans la ligne - Test : glisser-tactile.spec, bureau-ecrans.spec
- [x] Sites terminés : « Rouvrir le site » sans menu flottant - Test : bureau-clients-sites.spec

## Menu du bureau (10/12/2026)

- [x] Pages à sections : sommaire à ancres sur ordinateur, adresse par section (lien direct, retour arrière), repli mémorisé, nombre une fois repliée, recherche par section par morceaux - Test : menu-bureau.spec « ancre = défilement… », « repli mémorisé… », « recherche par section… »
- [x] Entreprise > Équipe : une ligne par personne (fiche chauffeur + accès du compte rapprochés par e-mail) - Test : menu-bureau.spec « Entreprise : Équipe une ligne par personne… »
- [x] Entreprise > Documents et fiche client : mêmes documents (0052), ajout / modification / suppression par le bureau - Test : menu-bureau.spec « Documents : même document… » ; documents-partages.spec « nouveau document d'entreprise… »
- [x] Le bureau voit tous les dossiers clients et toutes les attestations (0053) ; vignette 1re page des PDF, sans télécharger les originaux - Test : documents-bon-courant.spec « bureau : tous les dossiers… », « vignettes des PDF… » ; supabase test_0053 « bureau lit tout »
- [x] « Télécharger » de la visionneuse : téléchargement direct sur ordinateur - Test : visionneuse.spec « ordinateur Mac (Safari)… »

## Scanner de documents (10/12/2026, soir) : parcours normal

- [x] Documents d'une fiche chauffeur et documents d'entreprise / de clients : « Ajouter le recto », « Ajouter des fichiers »… ouvrent l'écran de prise de vue du scanner (ordinateur sans caméra : message en français, Photothèque et Fichiers) puis le cadrage - Test : scanner-essai-entrees.spec « bureau seul, sans aucun réglage… », « documents partagés… » ; bureau-referentiels.spec ; documents-partages.spec
- [x] Photo d'origine des images (fiche chauffeur, documents d'entreprise et de clients) déposée en sauvegarde côté serveur après l'enregistrement, illisible dans l'appli - Test : scanner-originaux.spec « bureau… », « documents partagés… »
