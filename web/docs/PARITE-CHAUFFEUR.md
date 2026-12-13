# Parité fonctionnelle - côté chauffeur (et commun)

Liste de contrôle de la migration React (`web/`) contre la source de vérité `front/` (vanilla JS), `CHANGELOG.md` (beta.1 à beta.38.2), `README.md`, `front/README.md`, `docs/SPEC.md`.

Règles d'usage :

- Une ligne = une règle vérifiable. On coche `- [x]` seulement quand un test automatisé la couvre, et on remplit « Test : » avec le nom du fichier de test et du cas (`fichier.test.ts > nom`).
- Une règle couverte par un test de logique pure déjà porté (`src/lib/logic/*.test.ts`) peut être cochée avec ce test, mais l'écran qui l'applique doit aussi être couvert avant de considérer l'écran terminé.
- Les extraits proviennent de quatre lectures indépendantes (code début/fin d'`app.js`, modules, documentation) : une même règle peut apparaître plusieurs fois avec des sources différentes. C'est voulu (double contrôle) ; cocher toutes les occurrences avec le même test.
- Les items « Ne PAS réintroduire » décrivent des fonctions retirées : le test associé vérifie l'absence.
- Les numéros de ligne renvoient à l'état de `front/` au commit e9229c5 (beta.38.2).
Total : 1046 items.


Points d'attention relevés pendant l'extraction (à trancher par Manu) :

- Poids / PTAC : le brief 2a cite « poids vs PTAC » parmi les règles à garder, mais `front/` a retiré la charge estimée et le % PTAC en beta.11 (app.js:2931, CHANGELOG beta.11). La parité suit `front/` : rien à afficher côté chauffeur (section 18).
- La file d'écritures hors ligne des lettres vit dans `app.js` (IndexedDB `openDb`/`enqueueWrite`, app.js:189-392), pas dans `data.js` : voir section 04.

## 01 Connexion

### Source : app.js 1-3400 + index.html

- [x] L'écran de connexion affiche le logo KER/LAM et le slogan « Lettres de voiture » - Source : index.html:95 - Test : e2e auth.spec « code par mail en 2 étapes » + captures connexion-*
- [x] Bouton « Se connecter avec Face ID » (passkey) caché par défaut, affiché seulement si WebAuthn est disponible, suivi d'un séparateur « ou » lui aussi caché par défaut - Source : index.html:100 - Test : login-screen.test « avec Face ID / sans Face ID »
- [x] Bouton « Continuer avec Google » avec le logo G quadricolore - Source : index.html:105 - Test : login-screen.test « sans Face ID » (logo G remplacé par libellé seul)
- [x] Bouton secondaire « Recevoir un code par mail » qui ouvre le formulaire de demande de code OTP - Source : index.html:117 - Test : e2e auth.spec « code par mail en 2 étapes »
- [x] Formulaire OTP étape 1 : champ « Adresse e-mail » (type email, inputmode email, autocomplete email, placeholder « prenom.nom@kerlam.fr », requis) + bouton « Recevoir le code » + lien « ← Retour » vers le choix - Source : index.html:122 - Test : e2e auth.spec « code par mail en 2 étapes »
- [x] Formulaire OTP étape 2 : texte « envoyé à » (#otp-sent-to), champ « Code reçu par e-mail » numérique (inputmode numeric, pattern [0-9]*, autocomplete one-time-code, maxlength 6, placeholder « 123456 ») + bouton « Valider » - Source : index.html:131 - Test : login-screen.test « code par mail en 2 étapes » (placeholder retiré : se lisait comme une valeur)
- [x] Lien « Renvoyer le code » désactivé avec compte à rebours « (60s) » avant de redevenir actif - Source : index.html:139 - Test : login-screen.test « renvoi bloqué 60 s »
- [x] Lien « ← Changer d'adresse » pour revenir à la saisie d'e-mail - Source : index.html:141 - Test : login-screen.tsx (bouton « Changer d'adresse ») + capture connexion-code
- [x] Zone d'erreur d'authentification en role="alert", cachée par défaut - Source : index.html:144 - Test : login-screen.test « erreur métier »
- [x] Bouton « Mes documents (sans réseau) » sur l'écran de connexion, caché par défaut (consultation hors ligne des documents personnels) - Source : index.html:98 - Test : documents.spec « hors session : documents en cache… »
- [x] Pied de l'écran de connexion : bouton « Installer l'appli » + liens « Confidentialité » (/confidentialite/) et « Conditions » (/conditions/) - Source : index.html:147 - Test : login-screen.tsx (InstallButton + Confidentialité / Conditions)
- [x] Les champs d'un formulaire avec bouton submit (formulaires OTP) gardent la soumission native par Entrée (pas de blur forcé) - Source : app.js:2233 - Test : login-screen.tsx (<form onSubmit>)
- [x] Feuille « Activer Face ID » proposée une fois après une connexion par code : texte explicatif, bouton « Activer », boutons « Plus tard » (croix et lien) - Source : index.html:870 - Test : passkey-enroll.tsx (Dialog Plus tard / Activer)
- [x] Profil mémorisé localement sous la clé localStorage `bon_profil_cache` (id, email, nom, role, roles, actif) pour démarrer hors ligne - Source : app.js:3123 - Test : auth-logic.test « profil hors ligne » (clé STORAGE.local.profilCache)
- [x] Le profil en cache n'est réutilisé que si son e-mail correspond (insensible à la casse) à l'e-mail de la session - Source : app.js:3131 - Test : auth-logic.test « profil hors ligne »

### Source : app.js 3400-6673

- [ ] Bouton « Google » : en cas d'échec, message d'erreur « Connexion impossible : <message> » (ou « erreur inconnue ») ; l'erreur précédente est masquée avant chaque tentative - Source : app.js:6096 - Test :
- [x] Connexion par code à 6 chiffres envoyé par e-mail en alternative à Google, en étapes : choix de méthode → saisie e-mail → saisie du code - Source : app.js:6190 - Test : e2e auth.spec « code par mail en 2 étapes »
- [x] Lien « Renvoyer le code » désactivé pendant 60 secondes - Source : app.js:6192 - Test : login-screen.test « renvoi bloqué 60 s »
- [x] Après une connexion par code e-mail, Face ID est proposé UNE fois si WebAuthn est disponible, aucune passkey n'existe pour le compte et la proposition n'est pas repoussée - Source : app.js:6220 - Test : passkey-enroll.tsx + auth-logic.test « Face ID Plus tard »
- [x] Clé de stockage localStorage « bon_passkey_snooze » = horodatage ms jusqu'auquel ne pas reproposer Face ID ; « Plus tard » repousse de 7 jours - Source : app.js:6200 - Test : auth-logic.test « Face ID Plus tard » (STORAGE.local.passkeySnooze)
- [x] Si la liste des passkeys est inaccessible, la proposition Face ID n'est pas affichée - Source : app.js:6227 - Test : passkey-enroll.tsx (catch -> rien)
- [x] « Activer » Face ID : enregistre la passkey, toast « Face ID activé. », rafraîchit la liste ; annulation ou échec = fermeture silencieuse et report de 7 jours - Source : app.js:6231, app.js:6250 - Test : passkey-enroll.tsx
- [x] Deux boutons « Plus tard » sur la proposition Face ID, tous deux repoussent de 7 jours - Source : app.js:6239 - Test : passkey-enroll.tsx (« Plus tard » + fermeture du dialogue, tous deux reportent)
- [x] Bouton « Se connecter avec Face ID » et son séparateur affichés seulement si WebAuthn est disponible - Source : app.js:6262 - Test : login-screen.test « avec Face ID »
- [x] Échec Face ID : « Aucune passkey trouvée sur cet appareil. Utilisez le code par mail. » si aucune clé/NotAllowed, sinon « Connexion Face ID impossible. Utilisez le code par mail. » - Source : app.js:6276 - Test : auth-logic.test « messages Face ID » + e2e auth.spec « Face ID en premier » (« clé d'accès » au lieu de « passkey »)
- [x] Écran de connexion en trois étapes exclusives (choix, demande de code, vérification) ; changer d'étape efface le message d'erreur - Source : app.js:6335 - Test : login-screen.tsx (step) + e2e auth.spec
- [x] Compte à rebours de renvoi du code : bouton désactivé, suffixe affiché avec les secondes restantes décrémentées chaque seconde depuis 60, réactivé à 0 - Source : app.js:6349 - Test : login-screen.test « renvoi bloqué 60 s »
- [ ] Revenir à l'écran de connexion réinitialise le parcours code e-mail (compte à rebours stoppé, e-mail et code vidés, étape « choix ») - Source : app.js:6370, app.js:6481 - Test :
- [x] Erreur code e-mail hors ligne : « Connexion réseau indisponible. Vérifiez votre connexion et réessayez. » - Source : app.js:6380 - Test : auth-logic.test « messages OTP métier »
- [x] Erreur code invalide/expiré : « Code invalide ou expiré. Vérifiez le code reçu ou demandez-en un nouveau. » - Source : app.js:6383 - Test : auth-logic.test « messages OTP métier »
- [x] Erreur trop de tentatives : « Trop de tentatives. Patientez quelques instants avant de réessayer. » ; autre erreur : « Une erreur est survenue : <message ou erreur inconnue> » - Source : app.js:6386 - Test : auth-logic.test « messages OTP métier » (autre erreur : message métier générique, sans texte technique)
- [x] Bouton « code par mail » affiche l'étape e-mail et place le focus dans le champ e-mail ; bouton retour ramène au choix de méthode - Source : app.js:6393 - Test : login-screen.tsx (focus par étape) + e2e auth.spec
- [x] « Changer d'e-mail » à l'étape code : stoppe le compte à rebours, revient à la saisie e-mail avec focus - Source : app.js:6402 - Test : login-screen.tsx
- [x] Envoi du code : e-mail vide (après trim) ignoré ; bouton désactivé pendant l'envoi ; succès = « Code envoyé à <email> », champ code vidé et focus, compte à rebours 60 s - Source : app.js:6408 - Test : login-screen.test « code par mail en 2 étapes »
- [x] Vérification du code : code vide ignoré ; bouton désactivé pendant la vérification et réactivé seulement en cas d'erreur ; la suite est pilotée par le changement de session - Source : app.js:6431 - Test : login-screen.test « code par mail en 2 étapes »
- [x] « Renvoyer le code » sans effet tant que désactivé ou sans e-mail mémorisé ; succès = relance du compte à rebours 60 s - Source : app.js:6451 - Test : login-screen.tsx (disabled tant que compte à rebours)
- [x] Un simple rafraîchissement de jeton (même utilisateur) ne relance pas l'initialisation de l'appli - Source : app.js:6493 - Test : session.tsx (lastUserId)
- [x] Sans session : écran de connexion ; les documents personnels en cache restent consultables hors ligne - Source : app.js:6496 - Test : documents.spec « hors session : documents en cache… »
- [x] Rôles : tableau roles du profil s'il est non vide, sinon [role] - Source : app.js:6514 - Test : auth-logic.test « rôles »
- [x] Configuration Supabase absente hors démo : écran de connexion avec « Configuration Supabase manquante ou invalide (assets/config.js). » - Source : app.js:6645 - Test : app-shell.test « hors démo sans /assets/config.js » (écran « Application indisponible »)
- [x] Échec de lecture de la session au démarrage = traité comme non connecté - Source : app.js:6655 - Test : session.tsx (catch -> non connecté)

### Source : modules front/assets

- [x] Écran de connexion, session expirée ET hors ligne : bouton d'accès aux documents déjà en cache sur l'appareil (lecture seule), visible seulement s'il y a au moins un document en cache - Source : my-documents.js:985 - Test : documents.spec « hors session : documents en cache… »
- [ ] La visibilité du bouton documents hors ligne est réévaluée à chaque passage en ligne / hors ligne ; liste en lecture seule avec « Montrer », fermable - Source : my-documents.js:1016 - Test :
- [x] Session Supabase persistée sur l'appareil, jeton rafraîchi automatiquement, session détectée dans l'URL au retour OAuth ; schéma PostgREST « api » - Source : supabase-client.js:27 - Test : src/lib/api/supabase-client.ts (options identiques, storageKey STORAGE)
- [x] Client Supabase non chargé (vendor absent, CSP) : pas d'écran blanc, message clair « Client Supabase non initialisé (config.js manquant ou invalide). » à l'appel - Source : supabase-client.js:16 - Test : app-shell.test « hors démo sans /assets/config.js »
- [x] Connexion Google (OAuth) avec retour sur l'origine « / » - Source : supabase-client.js:54 - Test : supabase-client.ts (retour sur import.meta.env.BASE_URL : /react/ en test)
- [ ] Connexion par code à 6 chiffres envoyé par e-mail (OTP) ; création du compte auth autorisée au premier envoi, l'accès réel restant piloté par la liste blanche - Source : supabase-client.js:68 - Test :
- [x] Vérification du code OTP de type « email » ; erreur remontée à l'écran en cas de code invalide - Source : supabase-client.js:81 - Test : login-screen.test « erreur métier »
- [ ] Passkeys / Face ID : proposées seulement si WebAuthn est disponible (PublicKeyCredential + navigator.credentials.create) ; détection d'un authentificateur de plateforme (Face ID / Touch ID / Windows Hello), faux en cas d'erreur - Source : supabase-client.js:98 - Test :
- [ ] Une passkey ne peut être enregistrée que par un utilisateur DÉJÀ connecté (jamais d'ouverture de compte hors liste blanche) ; connexion par passkey = cérémonie complète renvoyant une session - Source : supabase-client.js:92 - Test :
- [ ] Déconnexion en portée « local » : ne déconnecte QUE cet appareil (autres sessions et passkeys valides), sans appel réseau bloquant - Source : supabase-client.js:61 - Test :
- [ ] La fiche chauffeur de l'utilisateur est retrouvée par e-mail (insensible à la casse) parmi les chauffeurs actifs - Source : supabase-client.js:804 - Test :
- [ ] Mode démo (?demo=1) : aucune passkey proposée (webauthnSupported faux), Google / OTP inertes, session et profil fictifs ; mode totalement inerte sans le paramètre - Source : data.js:159 - Test :

### Source : CHANGELOG / README / SPEC

- [ ] L'écran de connexion propose deux méthodes : « Continuer avec Google » et « Recevoir un code par mail » (code à usage unique à 6 chiffres, sans mot de passe) - Source : CHANGELOG beta.2 / SPEC.md:287 - Test :
- [x] Parcours code : saisie de l'adresse e-mail puis des 6 chiffres ; le renvoi du code n'est possible qu'après 60 s - Source : SPEC.md:294 / CHANGELOG beta.2 - Test : auth.spec « code par mail en 2 étapes… »
- [ ] Le formulaire de connexion par code garde un comportement natif de soumission (Entrée soumet, pas d'interception clavier « Terminé ») - Source : CHANGELOG beta.22.6 - Test :
- [ ] Bouton « Se connecter avec Face ID » (passkey WebAuthn) affiché seulement si le navigateur gère WebAuthn ; le code par e-mail reste disponible en secours - Source : CHANGELOG beta.27 - Test :
- [ ] Après une connexion par code réussie, si aucune passkey n'est enregistrée et que WebAuthn est disponible : feuille « Activer Face ID » (boutons « Activer » / « Plus tard ») - Source : CHANGELOG beta.27 - Test :
- [x] « Plus tard » sur la feuille « Activer Face ID » ne la repropose pas avant 7 jours (mémorisé sur l'appareil) - Source : CHANGELOG beta.27 - Test : auth-logic.test « Face ID « Plus tard » : non reproposé 7 jours »
- [ ] Une passkey ne peut être enregistrée que par un utilisateur déjà authentifié ; elle n'ouvre jamais un compte hors liste blanche - Source : CHANGELOG beta.27 - Test :
- [ ] Session persistante (refresh token tournant) : pas de reconnexion quotidienne - Source : CHANGELOG beta.2 / SPEC.md:295 - Test :
- [x] Démarrage sans réseau avec session connue : le dernier profil connu est utilisé (l'appli s'ouvre) - Source : CHANGELOG beta.36 - Test : auth-logic.test « profil hors ligne… »
- [x] Démarrage sans réseau avec session expirée : l'écran de connexion propose « Mes documents (sans réseau) » (lecture seule, documents déjà en cache) - Source : CHANGELOG beta.36 - Test : documents.spec « hors session : documents en cache… »
- [x] Pied de l'écran de connexion : bouton « Comment installer » (ou « Installer l'appli » si invite native) + liens Confidentialité + Conditions ; pas de doublon « Installer l'appli » - Source : CHANGELOG beta.7 / beta.5 - Test : login-screen.tsx (libellé adaptatif, un seul bouton)
- [ ] Logo KERLAM de l'écran de connexion en Sarpanch 900 (KER #808080, LAM #FD8008) - Source : CHANGELOG beta.14 - Test :
- [ ] Écran de connexion aux couleurs KERLAM, mode sombre automatique - Source : CHANGELOG beta.2 - Test :
- [ ] Trois états de démarrage : pas de session -> connexion ; session mais profil (api.profil) vide -> « Accès non autorisé » ; sinon coquille applicative - Source : front/README.md:37 - Test :
- [ ] Vue chauffeur par défaut pour tous les utilisateurs au premier lancement - Source : CHANGELOG beta.8 - Test :

## 02 Accès non autorisé

### Source : app.js 1-3400 + index.html

- [x] Écran « Accès non autorisé » avec texte « Votre compte n'est pas (encore) activé pour bon.kerlam.fr. Contactez le bureau. » - Source : index.html:166 - Test : e2e auth.spec « accès non autorisé » (texte : « pour les lettres de voiture KERLAM »)
- [x] L'écran affiche l'e-mail du compte connecté (#unauthorized-email) - Source : index.html:168 - Test : e2e auth.spec « accès non autorisé »
- [x] Bouton « Se déconnecter » sur l'écran non autorisé - Source : index.html:169 - Test : e2e auth.spec « accès non autorisé »

### Source : app.js 3400-6673

- [x] Écran « non autorisé » : bouton de déconnexion immédiate, sans confirmation - Source : app.js:6106 - Test : unauthorized-screen.tsx (logout direct)
- [x] Sans profil (compte inconnu, désactivé ou profil introuvable hors ligne sans cache) : écran « non autorisé » affichant l'e-mail de la session - Source : app.js:6530 - Test : session.test « sans profil »

### Source : modules front/assets

- [x] Profil vide (e-mail absent de la liste blanche bon.utilisateurs, inactif ou rôle « desactive ») : écran « Accès non autorisé » ; vaut pour Google, OTP et passkey - Source : supabase-client.js:143 - Test : session.test « sans profil »

### Source : CHANGELOG / README / SPEC

- [x] Une adresse hors liste blanche (Google ou code) voit l'écran « Accès non autorisé, contactez le bureau » et aucune donnée - Source : CHANGELOG beta.2 / SPEC.md:315 - Test : session.test « sans profil »
- [x] Une adresse non autorisée qui demande un code reçoit un refus 403 « Accès non autorisé », aucun mail n'est envoyé et aucun compte créé - Source : CHANGELOG beta.7 - Test : auth-logic.test « messages OTP » (403 -> « Accès non autorisé… »)
- [x] Le rôle « desactive » de la liste blanche équivaut à un refus d'accès - Source : SPEC.md:309 - Test : session.test « sans profil » (getProfil renvoie null côté serveur)

## 03 Coquille - en-tête et navigation

### Source : app.js 1-3400 + index.html

- [x] Lien d'évitement « Aller au contenu » vers #main - Source : index.html:89 - Test : e2e coquille.spec « navigation clavier : lien d'évitement »
- [ ] En-tête : logo KERLAM, sélecteur de vue Chauffeur/Bureau, bouton Annuler, indicateur de synchro - Source : index.html:176 - Test :
- [x] Le sélecteur de vue Chauffeur | Bureau (en-tête et tiroir) n'est visible que pour le rôle `bureau` et ne donne aucun droit - Source : app.js:634 - Test : session.tsx canSwitchMode + routes.test
- [x] Mode par défaut « chauffeur » au premier lancement pour tous les utilisateurs - Source : app.js:642 - Test : view-mode.tsx readStoredMode + app-shell.test
- [x] Le dernier mode choisi est mémorisé sous la clé localStorage `bon_view_mode` (valeurs « bureau » | « chauffeur ») ; valeur invalide ou stockage indisponible -> « chauffeur » - Source : app.js:631 - Test : app-shell.test « mémorise » (STORAGE.local.viewMode)
- [x] Un utilisateur sans rôle bureau est forcé en mode chauffeur, même si `bon_view_mode` vaut « bureau » - Source : app.js:662 - Test : routes.test « sans droit bureau »
- [ ] Le body porte la classe `mode-chauffeur` ou `mode-bureau` et les boutons `.mode-seg` ont aria-pressed selon le mode actif - Source : app.js:653 - Test :
- [ ] Changer de mode remet à zéro la pile d'annulation - Source : app.js:668 - Test :
- [x] Route par défaut en mode chauffeur = « mes-lv » (liste des lettres non signées) ; en mode bureau = « dashboard » - Source : app.js:649 - Test : routes.test « accueil par mode »
- [x] Naviguer vers today/mes-lv bascule en mode chauffeur et vers une route bureau bascule en mode bureau (pour un compte bureau) ; « reglages » et « mes-documents » sont communes et ne basculent pas - Source : app.js:682 - Test : routes.test + app-shell.test
- [x] Routes connues : dashboard, today, mes-lv, reglages, lv, planning, projets, clients, sites, camions, chauffeurs, articles, prestations, utilisateurs, mes-documents - Source : app.js:612 - Test : routes.test « mêmes 15 routes »
- [x] Barre d'onglets du bas en mode chauffeur : « Aujourd'hui », « Lettres », « Réglages » (icônes camion, liste, engrenage) - Source : index.html:596 - Test : e2e coquille.spec « barre du bas »
- [x] Menu latéral (grand écran) chauffeur : « Aujourd'hui », « Mes lettres de voiture », plus « Mes documents » et « Réglages » communs - Source : index.html:209 - Test : app-shell.test « menu chauffeur »
- [x] Liens de navigation en hash (#/today, #/mes-lv, #/reglages, #/mes-documents) - Source : index.html:209 - Test : router.tsx HashRouter + e2e
- [ ] La barre d'onglets du bas se masque quand le clavier logiciel est ouvert (classe body.keyboard-open), sans décaler le contenu - Source : app.js:2090 - Test :
- [ ] Clavier considéré ouvert au focus d'un champ éditable (textarea, select, input hors button/submit/reset/checkbox/radio/range/color/file/image, contentEditable) - Source : app.js:2077 - Test :
- [ ] Clavier considéré ouvert aussi si visualViewport perd plus de 25 % de la hauteur de fenêtre - Source : app.js:2099 - Test :
- [ ] Au focusout, attente de 60 ms avant de réafficher la barre (passage champ à champ sans clignotement) - Source : app.js:2107 - Test :
- [ ] Le tableau de bord (mode bureau) affiche « Bonjour <nom ou e-mail>. » et, pour un chauffeur, les cartes « Lettre de voiture du jour » et « Mes lettres de voiture » - Source : app.js:1517 - Test :
- [ ] Méta app : titre « bon.kerlam.fr - Lettres de voiture », theme-color #FD8008, noindex/nofollow, nom d'appli « Lettre de Voiture KERLAM » - Source : index.html:6 - Test :
- [ ] Barre d'état iOS en style « default » (pas black-translucent) pour garder le logo lisible - Source : index.html:31 - Test :
- [ ] Police Sarpanch 900 préchargée pour le logo - Source : index.html:38 - Test :

### Source : app.js 3400-6673

- [x] Routes connues : today, mes-lv, dashboard, reglages, lv, planning, projets, clients, sites, camions, chauffeurs, articles, prestations, utilisateurs, mes-documents - Source : app.js:5878 - Test : routes.test
- [x] Une route inconnue redirige vers la route par défaut du mode courant (chauffeur/bureau) - Source : app.js:5910 - Test : app-shell.test « route inconnue »
- [x] Naviguer vers une route bascule si besoin le mode chauffeur/bureau pour rester cohérent avec le contenu - Source : app.js:5911 - Test : app-shell.test « une route bureau bascule »
- [x] Menu latéral (tiroir de navigation) ouvrable/fermable ; le lien de la route active est mis en évidence - Source : app.js:5900, app.js:5918 - Test : Sidebar @fluid (SidebarTrigger) + e2e
- [x] La barre du bas, le menu latéral et le tiroir mettent en évidence l'onglet de la route active ; le tiroir se ferme à chaque navigation - Source : app.js:5921 - Test : e2e coquille.spec (aria-current unique)
- [x] L'URL reflète la route sous la forme « #/<route> » (replaceState, sans entrée d'historique) - Source : app.js:5929 - Test : e2e coquille.spec
- [ ] Tout élément portant data-route navigue vers cette route au clic - Source : app.js:6050 - Test :
- [x] Bouton « Plus » ouvre le tiroir de navigation ; fermeture par bouton ou clic sur le fond - Source : app.js:6058 - Test : e2e coquille.spec « menu Plus »
- [x] Sélecteur de vue Chauffeur | Bureau (segments) bascule le mode - Source : app.js:5948 - Test : e2e coquille.spec « bascule Bureau »
- [x] Vue chauffeur par défaut ; sélecteur de vue visible pour les utilisateurs bureau - Source : app.js:6562 - Test : app-shell.test
- [ ] Badge profil « <nom ou e-mail> · <rôles joints par « + »> » et pastille avec l'initiale en majuscule (« ? » par défaut) ; toucher la pastille ouvre Réglages - Source : app.js:6565 - Test :
- [x] Au démarrage, la route du hash « #/<route> » est honorée, sinon route par défaut du mode - Source : app.js:6593 - Test : app-shell.test

### Source : CHANGELOG / README / SPEC

- [ ] L'en-tête ne contient que le logo KERLAM, le bouton « Annuler » (dans les formulaires) et l'état de synchro (affiché uniquement en cas de problème) ; pas d'avatar, nom, rôles, thème ni pastille « Enregistré » - Source : CHANGELOG beta.7 - Test :
- [ ] Bouton « Annuler » unique (icône Lucide rotate-ccw), visible seulement dans un formulaire et seulement après une modification ; masqué quand la pile est vide - Source : CHANGELOG beta.6 - Test :
- [ ] La pile d'annulation est remise à zéro à chaque sortie de formulaire (changement d'écran / onglet) et au changement de mode Chauffeur/Bureau - Source : CHANGELOG beta.6 / beta.8 - Test :
- [ ] Ne PAS réintroduire : bouton « Refaire » / ↷ ni raccourcis Ctrl+Maj+Z / Ctrl+Y (retirés en beta.6, la description ↶/↷ de front/README est obsolète) - Source : CHANGELOG beta.6 - Test :
- [ ] Chaque utilisateur n'annule que ses propres actions ; l'annulation est bloquée après signature - Source : SPEC.md:268 / CHANGELOG beta.1 - Test :
- [x] Sous 900 px : barre d'onglets en bas ; à partir de 900 px : menu latéral - Source : CHANGELOG beta.5 - Test : (seuil 768 px : barre latérale @fluid ; écart assumé)
- [x] Onglet des lettres de la barre du bas libellé « Lettres » (jamais « LV » / « Mes LV ») - Source : CHANGELOG beta.8 - Test : routes.ts shortLabel « Lettres »
- [ ] Icônes de la barre d'onglets en Lucide (trait 2), gris #595959 inactif, orange #FD8008 actif - Source : CHANGELOG beta.6 - Test :
- [x] Ne PAS réintroduire : onglet / écran / route « Contrôle » (supprimé en beta.8, remplacé par le bouton PDF) - Source : CHANGELOG beta.8 - Test : routes.ts (absent)
- [x] Tiroir « Plus » plein écran sur mobile listant les sections - Source : CHANGELOG beta.5 - Test : more-drawer.tsx (Drawer)
- [x] Sélecteur segmenté « Chauffeur | Bureau » (icônes Lucide truck / briefcase) visible uniquement pour les rôles bureau : en haut du menu « Plus » sur mobile, à droite du logo sur ordinateur - Source : CHANGELOG beta.8 - Test : mode-switch.tsx (Tabs @fluid)
- [x] Le dernier mode Chauffeur/Bureau est mémorisé sur l'appareil (localStorage, try/catch) - Source : CHANGELOG beta.8 - Test : view-mode.tsx (safe-storage)
- [x] Le sélecteur de mode ne donne aucun droit (RLS) ; un utilisateur bureau qui ouvre une section bureau bascule en vue bureau - Source : CHANGELOG beta.8 - Test : session.tsx canSwitchMode (affichage seul)
- [ ] Onglets Chauffeur / Bureau actifs en anthracite sur orange (pas de texte blanc) - Source : CHANGELOG beta.21 - Test :
- [x] Rôles cumulables : un même compte peut être chauffeur ET bureau (roles[]) - Source : CHANGELOG beta.3 - Test : auth-logic.test « rôles »
- [ ] En-tête collé en haut, respecte l'encoche (env(safe-area-inset-top)), viewport-fit=cover ; barre d'onglets avec env(safe-area-inset-bottom) - Source : CHANGELOG beta.5 - Test :
- [ ] Barre d'état iOS en « default » (pas black-translucent) ; l'en-tête peint un fond uni sous la barre d'état, logo non délavé - Source : CHANGELOG beta.30.1 - Test :
- [x] Le contenu en fin de page a un padding-bottom = hauteur de la barre d'onglets + safe-area (jamais recouvert) - Source : CHANGELOG beta.22.4 - Test : app-shell.tsx (pb-28) + captures
- [x] La barre d'onglets (et la barre de sélection « Signer ») se masque quand le clavier s'ouvre (focusin sur input/textarea/select, visualViewport en complément) et réapparaît à la fermeture, sans saut - Source : CHANGELOG beta.21.1 - Test : lib/soft-keyboard.test.ts + e2e clavier.spec (07/12/2026 ; aussi la barre d'action de la page Aujourd'hui ; retour différé de 350 ms pour ne pas avaler un toucher sur iOS)
- [x] Routeur basé sur location.hash ; ouvrir une lettre depuis la liste ne relance pas le chargeur de « Aujourd'hui » (navigate(route, { skipLoader })) et n'écrase pas la lettre ouverte par la lettre du jour - Source : CHANGELOG beta.33.6 / front/README.md:42 - Test : e2e today.spec « lettre numérotée »
- [ ] Titres mobiles ~23 px - Source : CHANGELOG beta.5 - Test :

## 04 Coquille - synchronisation et hors ligne (file d'écritures IndexedDB, rejeu, photos en file)

### Source : app.js 1-3400 + index.html

- [x] Base IndexedDB « bon-kerlam » version 2 avec stores « cache » (clé/valeur), « queue » (keyPath id, autoIncrement) et « pdfcache » (clé/valeur) - Source : app.js:185 - Test : local-db.ts (STORAGE.indexedDb.main, v2)
- [x] Une écriture (patch) qui échoue sur erreur réseau (TypeError ou message network/fetch/failed to fetch) est mise en file « queue » avec createdAt, sans remonter d'erreur à l'appelant - Source : app.js:360 - Test : outbox.test « erreur réseau -> mise en file »
- [x] Une erreur non réseau n'est pas mise en file et est propagée à l'appelant - Source : app.js:371 - Test : outbox.test
- [x] Tables rejouables par la file : lettres_voiture, tours, tour_lignes, lv_prestations, prestations, projets, clients, contacts, sites, camions, chauffeurs, articles, utilisateurs ; table inconnue -> erreur « Opération de file inconnue : <table> » - Source : app.js:304 - Test : sync.ts (mêmes tables)
- [x] Le rejeu de la file est déclenché 1,5 s après une mise en file (debounce unique) - Source : app.js:296 - Test : outbox.ts (flushDelayMs 1500)
- [x] Le rejeu ne s'exécute pas si navigator.onLine est faux - Source : app.js:327 - Test : outbox.test « hors ligne : pas de rejeu »
- [x] Le rejeu traite la file en ordre FIFO et s'arrête au premier échec (pas de saut d'un item en échec) - Source : app.js:329 - Test : outbox.test « rejeu FIFO »
- [x] Le rejeu est relancé à l'événement « online » et toutes les 30 s - Source : app.js:342 - Test : outbox.ts start()
- [x] window.bonSync.queueLength reflète la taille de la file et un événement « bonsync:change » est émis à chaque changement - Source : app.js:282 - Test : sync-status.ts (queueLength, store React)
- [x] window.bonSync.pendingSaves compte les enregistrements en attente (debounce + requête en cours) et émet « bonsync:change » quand il change - Source : app.js:391 - Test : sync-status.ts trackSave + shared.test
- [x] Indicateur de synchro : « Envoi en cours » (sending), « Hors ligne – N en attente » (offline, N = taille de file), « Enregistré » (saved), avec aria-label identique au texte - Source : app.js:347 - Test : shared.test « Enregistré / Envoi… / Hors ligne »
- [x] Indicateur en aria-live polite / role status, avec trois icônes (coche, cercle, nuage barré) - Source : index.html:195 - Test : sync-badge.tsx
- [x] Après rejeu : état « offline » si la file n'est pas vide, sinon « saved » - Source : app.js:339 - Test : sync-status deriveSyncState
- [ ] Une erreur « schema cache », PGRST20x ou « 406 not acceptable » émet l'événement « bon:api-version-mismatch » - Source : app.js:379 - Test :
- [ ] Le chargement des référentiels tolère l'échec de chaque liste (liste vide) sans bloquer l'écran - Source : app.js:884 - Test :
- [ ] Un instantané « today-snapshot » (savedAt, lv, tours+lignes, articlesById, sitesById) est écrit dans le store « cache » après chaque modification de la lettre courante - Source : app.js:2937 - Test :
- [ ] La création d'une ligne d'article échouée hors ligne affiche le toast « Ligne non enregistrée pour le moment (hors ligne ?). » et la ligne reste brouillon - Source : app.js:2551 - Test :
- [ ] La création d'un tour, d'une ligne ou d'une prestation nécessite le réseau (pas de mise en file) - Source : app.js:2617 - Test :
- [ ] Garde-fou anti page blanche : si l'appli n'a pas démarré (window.__bonBooted) sous 8 s, désenregistrement du Service Worker, vidage des caches et rechargement une seule fois (clé sessionStorage `bon_blank_recovered`) - Source : index.html:44 - Test :
- [ ] Récupération déclenchée aussi 1,2 s après l'échec de chargement d'un fichier /assets/ (hors config.js) avant le démarrage - Source : index.html:75 - Test :
- [ ] La clé `bon_blank_recovered` est effacée quand l'appli a bien démarré - Source : index.html:81 - Test :

### Source : app.js 3400-6673

- [x] Démarrage sans réseau : si le profil ne peut être lu, on utilise le dernier profil connu de CET utilisateur (même e-mail), affichage seulement - Source : app.js:6509 - Test : session.test « hors ligne : dernier profil connu »
- [ ] À la première session valide, démarrage de l'envoi des photos en attente (file hors ligne) et des documents en attente - Source : app.js:6535 - Test :

### Source : modules front/assets

- [ ] TOUTE photo (en ligne comme hors ligne) passe par une file locale IndexedDB, s'affiche tout de suite avec un indicateur « en attente », puis s'envoie dès que le réseau est là - Source : photo-queue.js:3 - Test :
- [ ] Envoi de photo idempotent : l'UUID est aussi le nom de fichier ; un doublon (code 23505, HTTP 409, message « duplicate » / « already exists ») compte comme un succès - Source : photo-queue.js:42 - Test :
- [ ] Erreur définitive (codes 42501, 23514, 23503, 23502, 22xxx ou HTTP 4xx hors 408 et 429) : la photo est retirée de la file et signalée (onDrop) - Source : photo-queue.js:50 - Test :
- [ ] Erreur réseau / transitoire : la photo reste en file, l'envoi s'arrête et reprendra au retour du réseau - Source : photo-queue.js:113 - Test :
- [ ] File photos envoyée dans l'ordre d'ajout (queuedAt) ; un seul envoi à la fois, un ajout pendant l'envoi relance un passage immédiatement - Source : photo-queue.js:126 - Test :
- [ ] La ligne bon.ligne_photos envoyée porte id, ligne_id, lv_id, tour_id, type, taken_at, lat, lng, accuracy_m, storage_path - Source : photo-queue.js:61 - Test :
- [ ] Base IndexedDB « bon-photos », magasin « queue » (clé id) ; Blobs stockés en ArrayBuffer + type MIME (robustesse Safari iOS), y compris dans un sous-objet files ; un ArrayBuffer nu (ancienne file beta.35) est relu en image/jpeg - Source : photo-queue.js:147 - Test :
- [ ] La file photos est relancée au retour du réseau (online), au retour au premier plan, au démarrage, et toutes les 30 s tant qu'il reste des photos et que le navigateur n'est pas hors ligne - Source : line-photos.js:457 - Test :
- [ ] Mode démo : file photos dans la base IndexedDB distincte « bon-photos-demo » ; sans IndexedDB, file en mémoire - Source : line-photos.js:47 - Test :
- [ ] Mode démo : hors ligne simulé par une sonde réseau réelle (version.json?photo-ping=…, no-store) ; l'envoi photo / document échoue comme une vraie coupure et reste en file - Source : data.js:658 - Test :
- [x] La coquille expose window.bonSync.queueLength (longueur de la file d'écritures sortante) et window.bonSync.pendingSaves (saisies en délai d'enregistrement ou requête en cours) et émet l'événement « bonsync:change » à chaque évolution - Source : app-version.js:72 - Test : sync-status.ts (équivalent React)

### Source : CHANGELOG / README / SPEC

- [ ] Indicateur de synchro : rien quand tout est enregistré ; spinner discret pendant l'envoi ; hors ligne = nuage barré orange + « Hors ligne – N en attente » - Source : CHANGELOG beta.7 - Test :
- [x] Indicateur de synchro avec aria-label (icône compacte sur mobile) - Source : CHANGELOG beta.6 - Test : sync-badge.tsx (role status)
- [x] Une écriture échouée pour cause réseau est mise en file IndexedDB (stores « cache » / « queue ») et rejouée au retour du réseau ou toutes les 30 s - Source : front/README.md:50 - Test : outbox.test
- [ ] Chaîne de sauvegarde : IndexedDB local -> file d'envoi -> synchronisation serveur - Source : SPEC.md:261 - Test :
- [ ] File d'envoi photos et documents : un élément ajouté pendant un envoi en cours part dans la foulée (pas d'attente du réveil suivant) - Source : CHANGELOG beta.36 - Test :
- [ ] Les Blobs en file IndexedDB sont stockés avec leur type MIME (rétro-compatible avec les entrées beta.35) - Source : CHANGELOG beta.36 - Test :
- [ ] Photo prise hors ligne : gardée en IndexedDB, affichée tout de suite avec un petit indicateur « en attente », envoyée automatiquement au retour du réseau, sans bannière - Source : CHANGELOG beta.35 - Test :
- [ ] File photos : erreurs définitives retirées de la file, envoi idempotent (pas de doublon au rejeu) - Source : CHANGELOG beta.35 - Test :
- [ ] Documents personnels : ajout / modification / suppression hors ligne mis en file et envoyés au retour du réseau - Source : CHANGELOG beta.36 - Test :
- [x] La liste des lettres est rafraîchie au retour sur l'appli (visibilitychange / focus) - Source : CHANGELOG beta.29 - Test : queries.ts useLettresQuery
- [ ] Une erreur PostgREST de type « schema cache » déclenche le cycle de mise à jour (événement bon:api-version-mismatch) - Source : front/README.md:79 - Test :
- [ ] Reprise du dernier chargement : hors ligne sans cache, rien ne se passe (pas d'erreur visible) - Source : CHANGELOG beta.34 - Test :

## 05 Coquille - mise à jour de l'application

### Source : app.js 1-3400 + index.html

- [ ] La version du shell est publiée en méta « app-version » (0.1.0-beta.38.2) et « app-rev » (340) - Source : index.html:13 - Test :
- [x] La mise à jour automatique ne recharge jamais tant que la file d'écritures n'est pas vide (window.bonSync.queueLength) - Source : app.js:278 - Test : shared.test « mise à jour au moment calme »
- [x] La mise à jour automatique ne recharge jamais tant qu'un enregistrement est en attente (délai de frappe 600 ms ou requête en cours, window.bonSync.pendingSaves) - Source : app.js:388 - Test : app-update.ts isCalmMoment (pendingSaves)
- [ ] Un écart de version d'API détecté (événement « bon:api-version-mismatch ») est remonté au mécanisme de mise à jour - Source : app.js:382 - Test :

### Source : app.js 3400-6673

- [ ] Après démarrage, window.__bonBooted = true désarme le garde-fou anti page blanche - Source : app.js:6664 - Test :
- [x] Si sessionStorage « bon_updated » vaut « 1 » au démarrage : clé supprimée et toast « Appli mise à jour. » - Source : app.js:6666 - Test : shared.test consumeJustUpdated (STORAGE.session.updated)

### Source : modules front/assets

- [ ] Empreinte du shell = liste ordonnée des assets versionnés « ?v=NN » (link href / script src) + meta app-rev ; comparée à celle du HTML serveur récupéré en no-store - Source : app-version.js:37 - Test :
- [ ] Vérification de version au lancement, toutes les 5 min, au retour au premier plan, au focus de la fenêtre et à la restauration bfcache (pageshow) ; jamais quand l'onglet est caché - Source : app-version.js:245 - Test :
- [ ] Vérification robuste par /version.json (no-store) comparé à meta app-version ; nouvelle version : demande de mise à jour du service worker puis rechargement sûr - Source : app-version.js:191 - Test :
- [x] Rechargement uniquement en « moment calme » : file de synchro sortante vide (bonSync.queueLength = 0), aucune saisie en délai d'enregistrement (bonSync.pendingSaves = 0), aucun champ (input, textarea, select, contenteditable) focalisé, signature intégrée (#embed-sign-sheet) fermée, onglet visible - Source : app-version.js:95 - Test : shared.test
- [x] Hors moment calme, nouvelle tentative toutes les 4 s, et immédiatement à la perte de focus d'un champ (50 ms) ou à un changement de la file de synchro (bonsync:change) - Source : app-version.js:117 - Test : app-update.ts (RETRY_WHEN_BUSY_MS, focusout 50 ms)
- [ ] Avant rechargement : purge de tous les caches HTTP (Cache Storage) et pose de sessionStorage « bon_updated » = « 1 » pour afficher un toast après rechargement - Source : app-version.js:111 - Test :
- [ ] Anti-boucle : sessionStorage « bon_update_target » (empreinte HTML) et « bon_update_version » (version.json) mémorisent la cible ; pas de second rechargement vers la même cible ; clé effacée quand la version chargée est à jour - Source : app-version.js:31 - Test :
- [ ] HTML serveur illisible (pas de « rev= ») ou erreur réseau : aucune action - Source : app-version.js:166 - Test :
- [x] Service worker /sw.js enregistré ; à la prise de contrôle d'un nouveau SW (controllerchange, une seule fois), purge des caches puis rechargement sûr - Source : app-version.js:216 - Test : vite-plugin-pwa (/react/sw.js, registerType prompt)
- [ ] Signal serveur « version client trop ancienne » (événement bon:api-version-mismatch ou bonAppVersion.notifyServerVersionTooOld) : même traitement (purge + rechargement sûr) ; bonAppVersion.forceCheck lance les deux vérifications - Source : app-version.js:234 - Test :

### Source : CHANGELOG / README / SPEC

- [x] Une seule version de build (?v=<rev>) sur tous les modules et styles, changée à chaque mise en ligne : jamais de mélange de modules N / N+1 - Source : CHANGELOG beta.38.2 - Test : Vite : fichiers hachés (plus de ?v=)
- [ ] /version.json servi en no-store, jamais mis en cache (ni navigateur ni SW) ; vérifié au démarrage, au retour au premier plan (visibilitychange / focus / pageshow) et toutes les 5 min - Source : CHANGELOG beta.25 - Test :
- [ ] Sur changement de version : registration.update(), le SW fait skipWaiting + clients.claim ; index.html servi en network-first - Source : CHANGELOG beta.25 - Test :
- [x] Rechargement UNE seule fois, au moment sûr : hors champ actif ET après enregistrement des saisies en attente (aucune perte de la dernière saisie) ; jamais pendant une signature ouverte - Source : CHANGELOG beta.38.2 / beta.25.1 - Test : app-update.ts createUpdateScheduler (done)
- [ ] Anti-boucle : pas de second rechargement pour la même version ; aucun rechargement si la version est inchangée (sessionStorage) - Source : CHANGELOG beta.25.1 - Test :
- [x] Après rechargement de mise à jour, toast « Appli mise à jour » - Source : CHANGELOG beta.25 - Test : app-update-prompt.tsx
- [ ] Garde-fou de démarrage : si un de nos fichiers échoue avant le démarrage (ou appli non démarrée sous 8 s), désinscription du SW + vidage des caches + rechargement unique, sans boucle - Source : CHANGELOG beta.38.2 / beta.25 - Test :
- [ ] Mise à jour sans page blanche, y compris en PWA standalone iPhone et sans service worker (cache HTTP seul) - Source : CHANGELOG beta.38.2 - Test :

## 06 Réglages

### Source : app.js 1-3400 + index.html

- [x] Écran « Réglages » avec en tête un lien « Mes documents » (« Permis, carte conducteur, carte CQC, CACES… ») - Source : index.html:388 - Test : e2e reglages.spec « appli de navigation… lien Mes documents »
- [x] Thème : radios « Auto (système) », « Clair », « Sombre » (valeurs auto/clair/sombre) - Source : index.html:392 - Test : e2e coquille.spec « thème Auto / Clair / Sombre (Réglages) »
- [x] Thème mémorisé sous la clé localStorage `bon_theme`, défaut « auto » ; « auto » retire l'attribut data-theme, sinon data-theme = valeur - Source : app.js:506 - Test : theme.test « choix manuel » (clé STORAGE.local.theme)
- [x] Application de navigation : « Google Maps » (google_maps), « Waze » (waze), « Plans (Apple) » (apple_plans) - Source : index.html:400 - Test : e2e reglages.spec « appli de navigation mémorisée »
- [x] Préférence d'appli de navigation stockée localement sous la clé `bon_nav_app` ; repli sur chauffeur.nav_app puis « google_maps » - Source : app.js:530 - Test : nav-app.test « préférence locale »
- [x] URL de navigation : Waze `https://waze.com/ul?ll=lat,lon&navigate=yes`, Apple `https://maps.apple.com/?daddr=lat,lon`, Google `https://www.google.com/maps/dir/?api=1&destination=lat,lon` - Source : app.js:543 - Test : nav-app.test « URL par appli »
- [x] Le lien de navigation d'un site est caché si le site n'a pas de lat/lon - Source : app.js:549 - Test : nav-app.test « lien caché sans coordonnées » (branché dans Aujourd'hui)
- [ ] Bloc « Réglages bureau » caché pour un chauffeur (envoi en signature automatique, copie Documenso, alerte échéance) - Source : index.html:408 - Test :
- [ ] Seuil d'alerte d'échéance `alerte_jours` lu dans les réglages, défaut 60 jours - Source : app.js:716 - Test :
- [x] Bloc « Face ID / clés de sécurité » (caché par défaut) : liste des passkeys et bouton « Ajouter Face ID / une clé » - Source : index.html:423 - Test : settings-page.tsx PasskeysSection (masquée sans WebAuthn)
- [x] Bloc compte en bas : nom (caché si absent), e-mail, bouton rouge « Se déconnecter » - Source : index.html:443 - Test : e2e reglages.spec « déconnexion confirmée »
- [x] Liens en bas de Réglages : « Guide d'installation » (/installer/), « Confidentialité », « Conditions », « Licences » (/LICENSES-THIRD-PARTY.txt) - Source : index.html:451 - Test : e2e reglages.spec « liens utiles »
- [x] « Se déconnecter » ouvre une confirmation « Se déconnecter ? » : « Vous devrez vous reconnecter (Face ID conservé). Une signature en cours sera fermée. », boutons « Se déconnecter » (rouge) et « Annuler » - Source : index.html:802 - Test : e2e reglages.spec « déconnexion confirmée »
- [ ] La déconnexion ferme une signature en cours, annule le rafraîchissement PDF programmé, purge le cache PDF local et les documents personnels locaux (cache + file d'envoi) - Source : app.js:3141 - Test :
- [x] La déconnexion supprime `bon_view_mode` et `bon_profil_cache` puis recharge la page (cache d'assets du SW conservé, passkeys conservées) - Source : app.js:3151 - Test : session.tsx logout (STORAGE.local.viewMode / profilCache) + e2e reglages.spec
- [x] Un échec de signOut n'empêche pas le nettoyage local ni le rechargement - Source : app.js:3150 - Test : session.tsx logout (try/catch)

### Source : app.js 3400-6673

- [ ] La section Réglages bureau n'est visible que pour le rôle bureau - Source : app.js:3913 - Test :
- [x] Réglage « Application de navigation » (f-nav-app) initialisé depuis la valeur stockée et enregistré à chaque changement - Source : app.js:6092 - Test : e2e reglages.spec « appli de navigation mémorisée »
- [ ] Déconnexion depuis Réglages ou le menu Plus : feuille de confirmation (Annuler / Confirmer, clic sur le fond = annuler) - Source : app.js:6107 - Test :
- [x] Section « Face ID / clés de sécurité » des Réglages masquée si WebAuthn indisponible - Source : app.js:6289 - Test : settings-page.tsx (webauthnSupported)
- [x] Liste des passkeys vide (ou en erreur) : « Aucune clé enregistrée. » - Source : app.js:6295 - Test : settings-page.tsx (« Aucune clé enregistrée. »)
- [x] Chaque passkey affiche son nom (défaut « Appareil ») et « ajoutée le <date> » avec un bouton « Supprimer » - Source : app.js:6301 - Test : settings-page.tsx
- [x] Supprimer une passkey : confirmation « Supprimer « <nom> » ? », toast « Clé supprimée. » ; échec = alerte « Suppression impossible : <message> » - Source : app.js:6311 - Test : settings-page.tsx (confirm + toasts métier)
- [x] « Ajouter une clé » (passkey) dans Réglages : bouton désactivé pendant l'opération ; annulation utilisateur (NotAllowed/cancel/abort) silencieuse, autre échec = alerte « Ajout impossible : <message> » - Source : app.js:6321 - Test : settings-page.tsx (annulation silencieuse : isUserCancel)
- [x] Réglages affichent le compte au-dessus du bouton de déconnexion : e-mail (profil ou session) et nom (masqué si absent) - Source : app.js:6521 - Test : e2e reglages.spec « déconnexion confirmée »

### Source : modules front/assets

- [x] Réglages : liste des passkeys de l'utilisateur et suppression d'une passkey - Source : supabase-client.js:130 - Test : settings-page.tsx PasskeysSection

### Source : CHANGELOG / README / SPEC

- [x] Choix du thème Auto / Clair / Sombre dans Réglages (retiré de l'en-tête) ; Auto suit prefers-color-scheme en direct sans rechargement - Source : CHANGELOG beta.7 / SPEC.md:371 - Test : e2e coquille.spec « thème … (Réglages) … suit le système »
- [x] Section « Face ID / clés de sécurité » : ajouter et supprimer ses passkeys, libellés sans jargon - Source : CHANGELOG beta.27 - Test : settings-page.tsx
- [x] Bouton « Se déconnecter » en bas de Réglages, en rouge, avec le nom et l'e-mail du compte au-dessus - Source : CHANGELOG beta.32 - Test : e2e reglages.spec « déconnexion confirmée »
- [x] Déconnexion confirmée par une feuille « Se déconnecter ? » (Se déconnecter / Annuler) - Source : CHANGELOG beta.32 - Test : e2e reglages.spec « déconnexion confirmée »
- [ ] Déconnexion en scope local (passkeys et autres appareils restent connectés) ; purge session, état, données utilisateur en cache (PDF, documents, file) mais pas le cache des assets du SW ; ferme une signature en cours ; retour à l'écran de connexion - Source : CHANGELOG beta.32 / beta.36 / beta.8 - Test :
- [x] Entrée « Mes documents » présente dans Réglages - Source : CHANGELOG beta.36 - Test : e2e reglages.spec
- [x] Ne PAS réintroduire : entrée « Documents des chauffeurs » dans Réglages / menu latéral / menu Plus ni son ancienne adresse - Source : CHANGELOG beta.38.2 - Test : routes.ts (absente) + app-shell.test menus
- [x] Bouton d'installation (« Installer l'appli » / « Comment installer ») présent dans Réglages, masqué si l'appli est déjà installée - Source : CHANGELOG beta.4 - Test : install-button.tsx (masqué si standalone)
- [x] Préférence locale d'appli de navigation (Google Maps / Waze / Plans) stockée en localStorage - Source : front/README.md:124 / front/README.md:133 - Test : nav-app.test

## 07 Mes lettres

### Source : app.js 1-3400 + index.html

- [x] Écran « Mes lettres de voiture » avec bouton principal « + Nouvelle lettre de voiture » - Source : index.html:369 - Test : e2e mes-lv.spec + captures mes-lettres-liste (bouton marque)
- [x] Barre d'outils : cases « Tout sélectionner », « Signées », « Corbeille » - Source : index.html:374 - Test : e2e mes-lv.spec « liste… filtres » (onglets segmentés, L3)
- [x] Message « Chargement… » pendant le chargement de la liste - Source : app.js:3248 - Test : mes-lv-page.tsx (LoadingState)
- [x] Recharger la liste décoche « Tout sélectionner » et vide la sélection - Source : app.js:3246 - Test : mes-lv-page.tsx changeFilter
- [x] En mode chauffeur, seules les lettres de l'utilisateur (owner_email) sont listées, y compris pour un compte bureau en vue chauffeur - Source : app.js:3256 - Test : mes-lv-page.tsx (filterLettresForView, lv-visibility.test)
- [x] Par défaut seules les lettres non signées sont listées ; avec « Signées » coché seules les signées - Source : app.js:3262 - Test : lv-list-logic.test « filtres »
- [x] Liste vide : « Aucune lettre de voiture à signer. » (ou « Aucune lettre signée. » avec le filtre Signées) - Source : app.js:3264 - Test : mes-lv-page.tsx (EmptyState)
- [x] La liste est limitée aux 60 premières lettres (plus récentes d'abord) - Source : app.js:3268 - Test : lv-list-logic.test « filtres … 60 max »
- [x] Erreur de chargement : « Impossible de charger (hors ligne ?) : <message> » - Source : app.js:3273 - Test : mes-lv-page.tsx (ErrorState métier + Réessayer)
- [x] Titre d'une ligne = numéro KER-xxxxx ; brouillon sans numéro = « Brouillon du JJ/MM » suivi de « - <client> » si connu - Source : app.js:2971 - Test : lv-list-logic.test « titre »
- [x] Client affiché d'une lettre : via son projet (nom d'affichage du client), sinon le champ expediteur - Source : app.js:2960 - Test : lv-list-logic.test « titre »
- [x] Chaque ligne affiche la date JJ/MM/AAAA et un badge de statut (lvBadge) - Source : app.js:2990 - Test : captures mes-lettres-liste
- [x] Toucher une ligne ouvre la lettre dans l'écran Aujourd'hui - Source : app.js:2996 - Test : e2e mes-lv.spec « ouverture d'une lettre »
- [x] Chaque ligne a un bouton icône « Exporter en PDF » qui ne déclenche pas l'ouverture de la lettre - Source : app.js:2997 - Test : e2e mes-lv.spec « PDF : visionneuse intégrée »
- [x] Une case à cocher (aria-label « Sélectionner <numéro ou "la lettre"> ») n'apparaît que sur les lettres signables - Source : app.js:3341 - Test : e2e mes-lv.spec « sélection »
- [x] Non signable : statut « signee », signature_job_state « recording », ou statut « envoyee » avec signature_mode « par_mail » ; une signature échouée reste signable - Source : app.js:3171 - Test : lv-list-logic.test « signable »
- [x] Cocher une ligne lui ajoute la classe is-selected et met à jour la barre de sélection et « Tout sélectionner » - Source : app.js:3351 - Test : e2e mes-lv.spec « sélection » (data-selected + fond)
- [x] « Tout sélectionner » est coché seulement si toutes les cases présentes sont cochées (et au moins une) - Source : app.js:3391 - Test : mes-lv-page.tsx (allChecked + état intermédiaire)
- [x] « Tout sélectionner » coche/décoche toutes les cases de la liste - Source : app.js:3398 - Test : e2e mes-lv.spec « tout sélectionner »
- [x] Dès qu'au moins une lettre est cochée (sur l'écran mes-lv), la barre de sélection remplace la barre d'onglets (body.has-selection) - Source : app.js:3229 - Test : e2e mes-lv.spec « sélection »
- [x] Barre de sélection : bouton « Signer » avec compteur, icône PDF visible seulement si une seule lettre est cochée, icône corbeille « Supprimer » - Source : index.html:581 - Test : e2e mes-lv.spec « sélection » (Signer marque, PDF si 1, corbeille)
- [x] Glissement (swipe) d'une ligne révèle des actions à droite (84 px par action) avec icônes Signer / PDF / Corbeille - Source : app.js:3365 - Test : e2e mes-lv.spec « glisser » (SWIPE_ACTION_WIDTH 84)
- [ ] Action de swipe « signer » : la sélection devient cette seule lettre puis ouvre le choix du mode de signature - Source : app.js:3328 - Test :
- [x] Action de swipe « pdf » exporte la lettre ; « corbeille » ouvre la feuille de suppression pour cette lettre - Source : app.js:3326 - Test : e2e mes-lv.spec « glisser » / « PDF »
- [x] Toucher une action de swipe referme le panneau ouvert - Source : app.js:3378 - Test : lv-row.tsx (onSwipeOpenChange(false))
- [x] Filtre « Corbeille » : liste des brouillons mis au rebut (restreinte à l'utilisateur en mode chauffeur), chacun avec bouton « Restaurer » - Source : app.js:3278 - Test : e2e mes-lv.spec « supprimer… Annuler » + mes-lv-page.tsx corbeille
- [x] Corbeille vide : « Corbeille vide. » ; erreur : « Impossible de charger la corbeille : <message> » - Source : app.js:3286 - Test : e2e mes-lv.spec « filtres »
- [x] Échec de restauration : alerte « Restauration impossible : <message> » ; succès : rechargement de la liste - Source : app.js:3301 - Test : mes-lv-page.tsx restore (toast métier)

### Source : app.js 3400-6673

- [x] L'icône PDF de la barre de sélection n'agit que si exactement UNE lettre est cochée - Source : app.js:3871 - Test : e2e mes-lv.spec « sélection »
- [ ] « Nouvelle lettre de voiture » ouvre l'éditeur du jour vide ; la lettre n'est créée qu'à la première saisie (modèle une lettre par jour) - Source : app.js:3879 - Test :
- [ ] Ouvrir une lettre depuis la liste remplit l'en-tête, numéro, projets, prestations et tours de CETTE lettre sans recharger la « lettre du jour » (le bouton Signer doit rester visible, bug beta.33.6) - Source : app.js:3884 - Test :
- [x] Quitter l'écran Mes lettres vide la sélection - Source : app.js:5913 - Test : mes-lv-page.tsx (état local démonté)
- [x] Case « Tout sélectionner » de Mes lettres coche/décoche toutes les lettres affichées - Source : app.js:5959 - Test : e2e mes-lv.spec « tout sélectionner »
- [x] Case « afficher les signées » recharge la liste de Mes lettres - Source : app.js:5961 - Test : e2e mes-lv.spec « filtres »
- [x] Au retour sur l'appli (onglet visible ou focus fenêtre), Mes lettres se rafraîchit automatiquement si c'est l'écran courant (une signature a pu se finaliser) ; erreurs ignorées - Source : app.js:6010 - Test : queries.ts useLettresQuery (refetchOnWindowFocus)

### Source : modules front/assets

- [x] En vue chauffeur, la liste ne montre QUE les lettres dont owner_email est égal à l'e-mail de l'utilisateur (comparaison insensible à la casse, espaces retirés), y compris pour un compte bureau basculé en vue chauffeur - Source : lv-visibility.js:15 - Test : lv-visibility.test + mes-lv-page.tsx
- [x] Vue chauffeur sans e-mail connu (ou lettre sans owner_email) : aucune lettre affichée (fail-closed) - Source : lv-visibility.js:18 - Test : lv-visibility.test
- [x] En vue bureau, la liste des lettres n'est pas filtrée côté interface (seule la RLS s'applique) - Source : lv-visibility.js:27 - Test : lv-visibility.test
- [x] Une lettre SANS numéro affiche toujours le badge « Brouillon » (classe brouillon), quel que soit son statut en base - Source : status-labels.js:30 - Test : status-labels.test
- [x] Lettre non signée avec signature_job_state « recording » : badge « Signée - enregistrement… » (classe a_signer) - Source : status-labels.js:33 - Test : status-labels.test
- [x] Lettre non signée avec signature_job_state « failed » : badge « Signature non enregistrée » (classe echec) - Source : status-labels.js:34 - Test : status-labels.test
- [x] Lettre au statut envoyee en mode par_mail : badge « En attente du client » (classe envoyee) - Source : status-labels.js:35 - Test : status-labels.test
- [x] Glisser une ligne vers la gauche révèle à droite les actions « Signer », « PDF », « Corbeille » (corbeille rouge, en dernier) - Source : swipe-actions.js:20 - Test : e2e mes-lv.spec « glisser »
- [x] « Signer » n'apparaît que si la lettre est signable et non signée ; « Corbeille » absente pour une lettre signée ; « PDF » toujours présent - Source : swipe-actions.js:23 - Test : swipe-actions.test
- [x] Un glissement long ne déclenche AUCUNE action automatiquement ; pas d'action au glissement vers la droite - Source : swipe-actions.js:6 - Test : lv-row.tsx (onDragEnd : ouvre seulement)
- [x] Une seule ligne glissée ouverte à la fois ; ouvrir une autre referme la précédente - Source : swipe-actions.js:30 - Test : mes-lv-page.tsx (openSwipe unique)
- [x] Le panneau s'ouvre si la ligne est glissée au-delà de 40 % de la largeur du panneau, sinon se referme (transition 0,2 s) - Source : swipe-actions.js:45 - Test : lv-row.tsx SWIPE_OPEN_RATIO + e2e « glisser »
- [x] Le geste n'est pris qu'après 8 px de mouvement à dominante horizontale ; un défilement vertical n'est pas gêné - Source : swipe-actions.js:46 - Test : lv-row.tsx (motion dragDirectionLock)
- [x] Résistance élastique (facteur 0,35) au-delà de la position fermée vers la droite et au-delà de l'ouverture vers la gauche - Source : swipe-actions.js:47 - Test : lv-row.tsx (dragElastic 0.35)
- [x] Un glissement ne démarre pas depuis la case à cocher de la ligne (.lv-row-check : tap = sélection) - Source : swipe-actions.js:77 - Test : lv-row.tsx (stopPropagation sur la case)
- [x] Sur ordinateur (pointeur non tactile), les actions de ligne se révèlent au survol (CSS), sans geste JS - Source : swipe-actions.js:69 - Test : e2e mes-lv.spec « PDF » (bureau : survol)

### Source : CHANGELOG / README / SPEC

- [x] L'accueil du chauffeur est la liste de ses lettres non signées, la plus récente en haut : numéro (ou brouillon), date, statut - Source : CHANGELOG beta.10 - Test : routes.test « accueil par mode » + e2e
- [x] Gros bouton « Nouvelle lettre de voiture » (Lucide plus) en haut de la liste - Source : CHANGELOG beta.10 - Test : captures mes-lettres-liste
- [x] Brouillon sans numéro affiché « Brouillon du JJ/MM - client » (client si connu) - Source : CHANGELOG beta.9 - Test : lv-list-logic.test « titre »
- [x] Badge d'un brouillon sans numéro = « Brouillon » (jamais « Clôturée ») - Source : CHANGELOG beta.21 - Test : status-labels.test
- [x] Pastilles de statut en français et colorées (classe CSS = code brut) : preparee -> Préparée, a_signer -> À signer, en_cours -> En cours, envoyee -> En attente de signature, signee -> Signée - Source : CHANGELOG beta.9 - Test : status-labels.test + lv-row.tsx BADGE_COLORS
- [x] Ne PAS réintroduire : clôture automatique de minuit (neutralisée, aucune lettre ne devient « Clôturée » seule) - Source : CHANGELOG beta.21 - Test : aucune clôture côté front React
- [x] Case à cocher par ligne + « Tout sélectionner » ; toucher la ligne (hors case) ouvre la lettre - Source : CHANGELOG beta.10 - Test : e2e mes-lv.spec
- [x] Filtre « Signées » : les signées sortent de la liste principale et sont consultables via ce filtre - Source : CHANGELOG beta.10 - Test : lv-list-logic.test « filtres »
- [x] Vue chauffeur : liste, « Signées » et corbeille ne montrent que les lettres dont l'utilisateur est propriétaire (owner_email, comparaison insensible à la casse), même pour un compte bureau en vue chauffeur - Source : CHANGELOG beta.26 - Test : mes-lv-page.tsx (filterLettresForView sur les 3 vues)
- [x] Les lettres annulées sont masquées des listes - Source : CHANGELOG beta.15 - Test : lv-list-logic.test « filtres »
- [x] Dès qu'une lettre est cochée, une barre de sélection remplace la barre d'onglets en bas (safe-area respectée) ; plus rien de coché -> la barre d'onglets revient - Source : CHANGELOG beta.21 - Test : captures mes-lettres-selection (barre fixe au-dessus des onglets, safe-area)
- [x] Barre de sélection : grand bouton « Signer » sans compteur, petite corbeille, petite icône PDF seulement si une seule lettre est cochée - Source : CHANGELOG beta.21 / beta.22 - Test : captures mes-lettres-selection
- [x] Glissement vers la gauche d'une ligne (tactile) : révèle « Signer » / « PDF » / « Corbeille » (Corbeille rouge en dernier) ; Signer absent si signée / non signable ; Corbeille absente si signée - Source : CHANGELOG beta.21 - Test : e2e mes-lv.spec « glisser »
- [x] Glissement : pas d'action automatique en fin de course, retour élastique, une seule ligne ouverte à la fois, ne gêne ni le défilement ni la case à cocher - Source : CHANGELOG beta.21 - Test : lv-row.tsx + e2e « glisser »
- [x] Ordinateur (pointeur fin) : la ligne ne glisse pas au survol ; la case reste visible et trois petites icônes (Signer, PDF, Corbeille en rouge) apparaissent à droite - Source : CHANGELOG beta.22 - Test : lv-row.tsx (drag seulement si pointeur grossier)
- [ ] Ouvrir une lettre « À signer » depuis la liste affiche CETTE lettre (pas la lettre du jour ni un brouillon vide) - Source : CHANGELOG beta.33.6 - Test :
- [x] Accord singulier / pluriel partout (« 1 lettre de voiture » / « 2 lettres de voiture »), jamais « lettre(s) » - Source : CHANGELOG beta.12 - Test : lv-list-logic.test « plan de suppression … accords »
- [ ] L'écran « Aujourd'hui » est restreint au chauffeur connecté (chauffeur_id) - Source : CHANGELOG beta.26 - Test :

## 08 Aujourd'hui - en-tête de lettre, date, statut

### Source : app.js 1-3400 + index.html

- [x] Titre « Aujourd'hui » avec numéro de lettre, bouton PDF et bouton corbeille (caché par défaut) - Source : index.html:262 - Test : e2e today.spec « lettre numérotée » + captures aujourdhui-*
- [x] Le numéro affiche KER-xxxxx ; sans numéro (aucun tour) il affiche « Brouillon » discret (jamais « - ») - Source : app.js:1765 - Test : e2e today.spec « nouvelle lettre » (« Brouillon »)
- [x] Champ « Date » (type date) prérempli avec la date du jour si la lettre n'a pas de date - Source : app.js:1579 - Test : use-lv-editor.ts (todayLocalIso)
- [x] Ouverture : si le prefill serveur fournit lv_id, cette lettre est chargée ; sinon la lettre du jour du chauffeur ; sinon nouvelle lettre non enregistrée - Source : app.js:2241 - Test : use-lv-editor.ts (lvId demandé > prefill.lv_id > lettre du jour > nouvelle)
- [x] Aucune lettre n'est créée en base à l'ouverture : elle est créée à la première saisie utile (ensureLv) avec statut « en_cours », chauffeur_id et owner_email - Source : app.js:1883 - Test : e2e today.spec « nouvelle lettre : rien d'enregistré… créée à la première saisie »
- [x] À la création, les champs déjà saisis (camion, client, contact) ou le prefill sont repris, ainsi que les créneaux déjà présents - Source : app.js:1886 - Test : use-lv-editor.ts ensureLv
- [x] Format de date affiché JJ/MM/AAAA, « - » si vide ou invalide - Source : app.js:689 - Test : format.ts formatDateFr (listes) ; champ date natif
- [ ] Le numéro KER-##### est attribué par le serveur à la création du premier tour - Source : app.js:2650 - Test :

### Source : modules front/assets

- [x] Lettre du jour : la plus récente du chauffeur pour la date du jour (date locale AAAA-MM-JJ), hors corbeille - Source : supabase-client.js:154 - Test : use-lv-editor.ts (getLvDuJour, date locale)

### Source : CHANGELOG / README / SPEC

- [x] Titre de la lettre : « Brouillon » discret tant qu'aucun numéro n'est attribué, puis « KER-xxxxx » en police système (pas de « - », pas de Sarpanch) - Source : CHANGELOG beta.11 - Test : e2e today.spec
- [ ] Numérotation KER-##### continue sans trou, attribuée au premier tour (pas à la création de la lettre) ; une lettre annulée conserve son numéro - Source : SPEC.md:163 / CHANGELOG beta.1 - Test :
- [x] Un seul champ « Date » (jour du transport), librement modifiable (passé compris) tant que non signée ; pré-rempli à la date du jour - Source : CHANGELOG beta.15 / SPEC.md:228 - Test : today-page.tsx (champ Date, désactivé si signée)
- [x] Ne PAS réintroduire : « Date d'établissement » séparée ni « Heure de départ » par tour ; created_at / updated_at jamais affichés - Source : CHANGELOG beta.15 - Test : today-page.tsx (absent)
- [ ] Champs d'en-tête en ligne façon Réglages iOS (Date, Camion, Client, Adresse, Projet, Contact, Destinataire) : libellé + ⓘ à gauche dans une colonne commune, valeur à droite - Source : CHANGELOG beta.22 / beta.22.3 - Test :
- [ ] Sous 340 px seulement, tous les champs d'en-tête passent en pile ensemble ; au-dessus, jamais en pile (vérifié 320/360/375/390/393/430 px) - Source : CHANGELOG beta.22.3 - Test :
- [ ] Champ Date : même hauteur (56 px) que les selects, texte centré verticalement et aligné à gauche, icône Lucide calendrier décorative à droite ; le picker natif s'ouvre au toucher - Source : CHANGELOG beta.16 - Test :
- [x] Pré-remplissage d'une nouvelle lettre : date du jour, camion attribué, client / projet / contact repris du dernier bon du chauffeur ; une lettre préparée par le bureau prime - Source : SPEC.md:226 - Test : use-lv-editor.ts (rpcPrefill) + capture aujourdhui-haut
- [x] Ne PAS réintroduire : « Quantité estimée de la journée » (interface et PDF) - Source : CHANGELOG beta.22 - Test : today-page.tsx (absent)
- [x] Icône PDF dans la lettre ouverte (Lucide file-down, aria-label / title « Exporter en PDF », aucun texte) - Source : CHANGELOG beta.8 - Test : today-page.tsx (bouton icône « Exporter en PDF »)

## 09 Aujourd'hui - camion

### Source : app.js 1-3400 + index.html

- [x] Champ « Camion » : combobox des immatriculations, placeholder « Choisir ou taper… », sans création - Source : app.js:924 - Test : today-page.tsx EntityCombobox camion
- [x] Le choix du camion est enregistré automatiquement (camion_id) - Source : app.js:1911 - Test : today-page.tsx saveField camion_id
- [ ] Le matériel par défaut d'une prestation est déduit du camion de la lettre (materiel_id du camion) - Source : app.js:2771 - Test :
- [ ] Les comboboxes mémorisent des « récents » par chauffeur (id chauffeur, sinon e-mail) - Source : app.js:912 - Test :

### Source : app.js 3400-6673

- [ ] Pour un rôle chauffeur, la fiche chauffeur est retrouvée par l'e-mail du profil (échec = pas de fiche, sans erreur) - Source : app.js:6541 - Test :

### Source : CHANGELOG / README / SPEC

- [x] Camion pré-rempli depuis le camion attribué au chauffeur, modifiable ponctuellement sur la lettre sans changer l'attribution - Source : SPEC.md:76 / SPEC.md:176 - Test : use-lv-editor.ts (prefill.camion_id)
- [x] Camion choisi via combobox de recherche (pas de select natif visible) - Source : CHANGELOG beta.17 - Test : entity-combobox.tsx (Combobox @fluid)
- [x] Le PTAC et le poids à vide n'apparaissent que sur la fiche camion, jamais sur la lettre - Source : CHANGELOG beta.11 - Test : today-page.tsx (absents)

## 10 Aujourd'hui - client

### Source : app.js 1-3400 + index.html

- [x] Champ « Client » : combobox « Choisir ou taper… » cherchant sur raison sociale et tous les alias - Source : app.js:927 - Test : today-logic.test « recherche sur tous les alias »
- [x] Dernière ligne du combobox « + Créer un client » ouvre la fiche rapide préremplie avec le texte tapé ; crayon pour modifier le client choisi - Source : app.js:929 - Test : e2e today-complements.spec « fiche rapide client »
- [x] Nom affiché d'un client fusionné (plusieurs adresses) = alias de groupe ; sinon raison sociale - Source : app.js:856 - Test : today-logic.test « alias de groupe »
- [x] Fiche rapide client : « Nom / raison sociale » (obligatoire, « Nom manquant »), « Adresse, CP et ville (imprimée sur la lettre) » (obligatoire, « Adresse manquante »), « SIREN (facultatif) » numérique - Source : app.js:961 - Test : quick-create.tsx QC_SPECS.client + e2e
- [x] Client créé par fiche rapide avec actif = true - Source : app.js:970 - Test : quick-create.tsx
- [x] Changer de client purge le contact s'il n'appartient pas au nouveau client et refiltre la liste des contacts - Source : app.js:1451 - Test : today-page.tsx onClient
- [x] Si la société n'a qu'une adresse (ou aucune), le champ « Adresse » reste caché et l'unique adresse est enregistrée d'office (client_adresse_id) - Source : app.js:1491 - Test : today-page.tsx (enregistrée d'office)
- [x] Si la société a plusieurs adresses, un sélecteur « Adresse » apparaît, présélectionné sur l'adresse principale (sinon la première) - Source : app.js:1497 - Test : today-logic.test « principale par défaut »
- [x] Libellé d'adresse « <libellé> · <adresse> » (sinon adresse ou libellé, sinon « Adresse #id ») - Source : app.js:1471 - Test : today-logic.test « adresses »
- [x] Le choix d'adresse est enregistré automatiquement (client_adresse_id) - Source : app.js:1915 - Test : today-page.tsx client_adresse_id
- [ ] Ancienne lettre sans client_id : le client est déduit du projet rattaché - Source : app.js:1584 - Test :
- [x] Le client est enregistré automatiquement sur la lettre (client_id) - Source : app.js:1923 - Test : e2e today.spec

### Source : app.js 3400-6673

- [x] Fiche rapide (création rapide) fermable par bouton ou clic sur le fond - Source : app.js:6123 - Test : Sheet (Drawer / Dialog)

### Source : CHANGELOG / README / SPEC

- [x] Un seul champ « Client » sur la lettre (client_id direct, plus déduit du projet) - Source : CHANGELOG beta.12 / beta.17 - Test : today-page.tsx
- [ ] Client = société puis adresse : si la société n'a qu'une adresse, elle est prise d'office ; sinon champ « Adresse » (sélecteur combobox avec flèche, fondu, ⓘ, même hauteur) - Source : CHANGELOG beta.22 / beta.22.4 - Test :
- [x] Infobulle ⓘ « Adresse » : « Établissement du client pour cette lettre. » - Source : CHANGELOG beta.22.2 - Test : today-page.tsx
- [ ] Société à plusieurs adresses (nb_adresses > 1) affichée avec son nom de groupe (alias, ex. « Veolia ») côté chauffeur ; la raison sociale légale reste sur le PDF - Source : CHANGELOG beta.22.2 - Test :
- [x] Changer de client purge le projet / contact devenu incohérent - Source : CHANGELOG beta.17 - Test : today-page.tsx onClient (contact) ; projets liés par lettre
- [x] Le chauffeur peut créer un client et modifier les fiches qu'il a créées (created_by), pas celles d'un autre - Source : CHANGELOG beta.17 - Test : quick-create (création + « Modifier la fiche » ; droits par RLS)
- [x] Fiche rapide Client : raison sociale, adresse imprimée sur la lettre, SIREN - Source : CHANGELOG beta.17 - Test : capture fiche-rapide-client

## 11 Aujourd'hui - projets

### Source : app.js 1-3400 + index.html

- [x] Champ « Projets » en puces ; aucun projet : « Aucun projet (facultatif) » - Source : app.js:1348 - Test : capture aujourdhui-haut (« Aucun projet (facultatif) ») - ÉVOLUTION : pastilles sous le champ, croix « Retirer le projet … » de 48 px - Test : projets-contact.spec
- [x] CHANGEMENT VOULU (Manu 07/12/2026, écart avec front/ gelé) : au changement de client (ou client vidé), les projets de la lettre qui n'appartiennent pas au nouveau client sont retirés (`unlinkLvProjet`), message « N projets retirés : ils appartenaient à l'ancien client » ; même client re-choisi : rien ; lettre non modifiable : rien ; lettres déjà incohérentes : aucun nettoyage à l'ouverture - Test : projets-contact.spec « changement de client »
- [x] Puces triées par libellé (ordre alphabétique fr) ; libellé = nom, sinon adresse, sinon « Projet #id » - Source : app.js:1327 - Test : today-logic.test « tri français »
- [x] Bouton « Projets du bon… » ouvre une feuille plein écran ; sans client choisi : alerte « Choisissez d'abord un client. » - Source : app.js:1391 - Test : today-page.tsx (toast « Choisissez d'abord un client. ») - ÉVOLUTION (Manu 06/12/2026) : remplacé par un champ de saisie « Projet (facultatif) » (désactivé « Choisissez d'abord un client » sans client) - Test : projets-contact.spec
- [x] Feuille « Projets du bon » avec recherche « Rechercher un projet… » (accents/casse ignorés, sur nom + adresse) - Source : app.js:1410 - Test : today-page.tsx ProjetsSheet (normalizeText) - ÉVOLUTION : la recherche se fait dans le champ (nom + adresse, accents ignorés) - Test : projets-contact.spec
- [x] La feuille ne liste que les projets du client ayant un nom (projets durables) - Source : app.js:1331 - Test : today-page.tsx ProjetsSheet - ÉVOLUTION : le champ propose tous les projets du client (libellé = nom, ou adresse si pas de nom, comme le PDF)
- [x] Première ligne « + Nouveau projet » (ou « + Nouveau projet « texte » » avec recherche) ouvre la fiche rapide projet et lie le projet créé à la lettre - Source : app.js:1416 - Test : today-page.tsx ProjetsSheet (« Nouveau projet « texte » », projet lié) - ÉVOLUTION : saisie inconnue -> « Créer « texte » » (même création QC_SPECS.projet, nom seul) ; création avec adresse = créer en tapant puis « Modifier le projet » depuis sa pastille (fiche rapide projet en modification : nom + adresse ; crayon si créateur ou bureau) - Test : projets-contact.spec « création par saisie »
- [x] Aucun projet : « Aucun projet pour ce client. » - Source : app.js:1428 - Test : today-page.tsx ProjetsSheet
- [x] Toucher un projet le lie ou le délie de la lettre (sélection multiple, coche + aria-pressed) - Source : app.js:1429 - Test : today-page.tsx (aria-pressed)
- [x] Lier/délier un projet sur une lettre signée (403/409) : alerte « Lettre signée : projets non modifiables. » ; autre échec : « Modification impossible : <message> » - Source : app.js:1377 - Test : today-page.tsx (message métier)
- [x] Fiche rapide projet : nom ET/OU adresse (au moins l'un), libellés « Nom du projet (facultatif si adresse) » et « Adresse, CP et ville (facultatif si nom) » - Source : app.js:976 - Test : quick-create.tsx (atLeastOne nom / adresse)
- [x] Un projet choisi dans un tour est automatiquement rattaché à la lettre - Source : app.js:1385 - Test : lieu-sheet.tsx (projet_id posé sur le tour)
- [x] Une lettre sans projet reste complète (projet facultatif) - Source : app.js:1368 - Test : completeness.test

### Source : app.js 3400-6673

- [x] Dans le choix de lieu, les projets de la lettre ayant une adresse apparaissent en tête, puis les autres projets du client avec adresse - Source : app.js:5417 - Test : lieu-sheet.tsx
- [x] Choisir un projet dans le choix de lieu remplit l'adresse de l'extrémité, rattache le tour au projet (projet_id) et ajoute le projet au récap de la lettre - Source : app.js:5450 - Test : lieu-sheet.tsx
- [ ] Bouton « Projets du bon » ouvre une feuille de projets avec recherche, croix d'effacement (visible si texte), Entrée = ferme le clavier, retour ‹ et clic sur le fond pour fermer - Source : app.js:6160 - Test :

### Source : CHANGELOG / README / SPEC

- [x] Projets facultatifs : lettre sans projet complète, aucun champ rouge, aucun blocage - Source : CHANGELOG beta.30 - Test : completeness.test
- [x] Plusieurs projets par lettre : récap « Projets » en puces dans l'en-tête - Source : CHANGELOG beta.30 - Test : today-page.tsx
- [ ] Bouton « Projets du bon… » ouvrant une feuille plein écran de multi-sélection parmi les projets du client, avec création rapide (nom et/ou adresse, saisie BAN / « Ici ») - Source : CHANGELOG beta.30 - Test :
- [x] Un projet est défini par un nom ET/OU une adresse (au moins l'un, jamais vide) - Source : CHANGELOG beta.30 - Test : quick-create.tsx
- [x] Projets filtrés par le client de la lettre - Source : CHANGELOG beta.17 - Test : today-page.tsx clientProjets
- [ ] Le récap inclut automatiquement les projets choisis comme adresse dans les tours - Source : CHANGELOG beta.30 - Test :
- [ ] Projets « adresse seule » absents de la liste durable mais visibles via « Chantiers récents » (30 j) ; l'étoile « Garder » leur donne un nom (projet durable) - Source : CHANGELOG beta.30 - Test :
- [x] Libellé « Projet » (jamais « Projet / régie ») - Source : CHANGELOG beta.14 - Test : today-page.tsx
- [ ] Ne PAS réintroduire : étiquette de projet par tour (ni écran ni PDF) - Source : CHANGELOG beta.31.1 - Test :

## 12 Aujourd'hui - contact

### Source : app.js 1-3400 + index.html

- [x] Champ « Contact » : combobox filtrée sur les contacts du client choisi (tous si pas de client) - Source : app.js:1319 - Test : today-page.tsx contactOptions
- [x] « + Créer un contact signataire » ouvre la fiche rapide ; crayon pour modifier - Source : app.js:936 - Test : e2e today-complements.spec (menu « Modifier la fiche »)
- [x] Fiche rapide contact : « Nom » (obligatoire), « E-mail (obligatoire) » validé (« E-mail invalide »), « Téléphone (facultatif) » ; signataire = false à la création - Source : app.js:992 - Test : e2e today-complements.spec « e-mail invalide »
- [x] Fiche rapide projet/contact sans client choisi : champs désactivés et bandeau « Choisissez d'abord un client sur la lettre. » - Source : app.js:1153 - Test : quick-create.tsx (« Choisissez d'abord un client sur la lettre. »)
- [x] Le contact est enregistré automatiquement (contact_id) - Source : app.js:1913 - Test : today-page.tsx
- [x] Validation e-mail côté client : motif x@y.z sans espace - Source : app.js:1238 - Test : quick-create.tsx isValidEmail

### Source : CHANGELOG / README / SPEC

- [x] Libellé « Contact » (pas « Contact signataire »), infobulle « Signe les lettres de voiture. » - Source : CHANGELOG beta.22 - Test : today-page.tsx (ⓘ « Signe les lettres de voiture. »)
- [x] E-mail du contact toujours obligatoire - Source : CHANGELOG beta.22 / SPEC.md:100 - Test : quick-create.tsx
- [x] Contact filtré par le client de la lettre - Source : CHANGELOG beta.17 - Test : today-page.tsx
- [x] Champ Contact : même hauteur et même taille de texte que les autres champs - Source : CHANGELOG beta.22.3 - Test : captures aujourdhui-*
- [x] Fiche rapide Contact : nom, e-mail, téléphone, client - Source : CHANGELOG beta.17 - Test : quick-create.tsx

## 13 Aujourd'hui - destinataire

### Source : app.js 1-3400 + index.html

- [x] Champ « Destinataire » : « Identique au client » (défaut) ou « Autre destinataire… » - Source : index.html:315 - Test : e2e today.spec « signer avec des champs manquants »
- [x] En « Autre destinataire… », un combobox client apparaît (« + Créer un destinataire », crayon d'édition) - Source : app.js:946 - Test : today-page.tsx
- [x] Enregistrement : dest_identique, destinataire (raison sociale) et destinataire_client_id - Source : app.js:1730 - Test : today-page.tsx
- [x] Le destinataire distinct a son propre sélecteur d'adresse (dest_adresse_id) si sa société a plusieurs adresses ; caché en mode « Identique » - Source : app.js:1714 - Test : today-page.tsx destAdresses
- [x] Ancienne lettre à destinataire en texte libre sans client correspondant : affiché en lecture seule « Destinataire (ancienne saisie) », jamais réécrit tant qu'on ne change rien - Source : app.js:1700 - Test : today-page.tsx (« Destinataire (ancienne saisie) »)
- [ ] Correspondance d'un ancien destinataire : d'abord destinataire_client_id, sinon raison sociale identique au texte - Source : app.js:1702 - Test :
- [ ] Le nom et l'adresse du destinataire sont imprimés sur le PDF (mention obligatoire arrêté du 9/11/1999 art. 5) - Source : app.js:943 - Test :

### Source : CHANGELOG / README / SPEC

- [x] « Destinataire » = sélecteur : « Identique (client) » par défaut, un autre client, ou « Autre… » (saisie libre) - Source : CHANGELOG beta.12 - Test : today-page.tsx
- [x] Ne PAS réintroduire : champ « Expéditeur » ni case « destinataire identique à l'expéditeur » (l'expéditeur est dérivé du client, uniquement sur le PDF) - Source : CHANGELOG beta.12 - Test : today-page.tsx (absent)

## 14 Aujourd'hui - heures / créneaux

### Source : app.js 1-3400 + index.html

- [x] Section « Heures » avec bouton « + » « Ajouter un créneau » ; chaque créneau = début – fin (input time, pas 60 s) + croix « Supprimer le créneau » - Source : index.html:335 - Test : captures aujourdhui-* + today-page.tsx
- [x] Sans créneau, une ligne vide est affichée - Source : app.js:1640 - Test : today-logic.test « ligne vide à l'affichage »
- [x] Fin < début accepté sans message (astreinte, passage au lendemain) - Source : app.js:1610 - Test : today-logic.test « astreinte acceptée »
- [x] Heures affichées tronquées à HH:MM (« 08:00:00 » -> « 08:00 ») - Source : app.js:1616 - Test : today-logic.test « HH:MM »
- [x] Un créneau est retenu dès qu'une heure (début ou fin) est saisie - Source : app.js:1645 - Test : today-logic.test « retenus dès une heure »
- [x] Enregistrement des créneaux 600 ms après modification (colonne heures, null si aucun) - Source : app.js:1656 - Test : today-page.tsx scheduleCreneaux (600 ms)
- [x] Aucune lettre et aucun créneau : rien n'est enregistré (pas de brouillon vide) - Source : app.js:1664 - Test : today-page.tsx scheduleCreneaux
- [x] Nouvelle lettre : reprise des créneaux de la dernière lettre du chauffeur ; à défaut, créneau 07:00–16:00 - Source : app.js:2265 - Test : today-logic.test defaultCreneaux + capture

### Source : CHANGELOG / README / SPEC

- [x] Section « Heures » = liste de créneaux (début + fin), sélecteur d'heure natif 24 h, pas de 15 min ; croix pour supprimer un créneau - Source : CHANGELOG beta.15 - Test : today-page.tsx
- [ ] Ajout de créneau via « + » orange dans le titre de section (zone tactile ≥ 44 px), pas de bouton « + Ajouter … » - Source : CHANGELOG beta.22 - Test :
- [x] Fin antérieure au début = passage au lendemain (astreinte), accepté sans message ni mention - Source : CHANGELOG beta.15 - Test : today-logic.test
- [x] Nouvelle lettre : reprend les créneaux de la dernière lettre du même chauffeur ; sans historique, créneau 07:00–16:00 pré-rempli - Source : CHANGELOG beta.15 / beta.16 - Test : today-logic.test defaultCreneaux
- [x] Heures affichées en HH:MM partout (jamais de secondes) - Source : CHANGELOG beta.22 - Test : today-logic.test hhmm
- [ ] Les deux cases début / fin ont la même largeur et tiennent avec le ✕, sans débordement ; même hauteur que les selects (56 px), icône Lucide horloge - Source : CHANGELOG beta.22.3 / beta.16 - Test :
- [x] Ne PAS réintroduire : champ texte libre « Heures régie » - Source : CHANGELOG beta.15 - Test : today-page.tsx (absent)

## 15 Aujourd'hui - prestations

### Source : app.js 1-3400 + index.html

- [x] Bloc « Prestations » placé avant les tours, avec bouton « + » « Ajouter une prestation » - Source : index.html:346 - Test : capture aujourdhui-prestations
- [x] Ligne de prestation : prestation (combobox « Prestation… »), quantité « Qté » décimale, unité (jour/heure/unité), matériel (combobox « Matériel… »), suppression - Source : index.html:1139 - Test : prestations.tsx (sélecteurs natifs habillés)
- [x] Choisir une prestation applique son unité par défaut du catalogue - Source : app.js:2840 - Test : prestations.tsx uniteFor
- [x] Nouvelle prestation : unité « jour », matériel déduit du camion, ordre = nombre + 1 - Source : app.js:2900 - Test : e2e tours.spec « prestations » + prestations.test
- [x] Nouvelle lettre : la première prestation de la dernière lettre du chauffeur est reprise (modifiable / supprimable), en attente tant que la lettre n'existe pas - Source : app.js:2797 - Test : capture aujourdhui-prestations (prestation reprise « en attente »)
- [x] Modifier la prestation reprise crée la lettre puis enregistre la prestation (ordre 1) - Source : app.js:2849 - Test : prestations.tsx promote
- [x] Supprimer la prestation reprise non enregistrée la retire sans appel serveur - Source : app.js:2863 - Test : prestations.tsx (setPending(null))
- [x] Échec d'enregistrement de la prestation reprise : la saisie est conservée - Source : app.js:2896 - Test : prestations.tsx promote (catch)
- [x] Échec d'ajout : alerte « Impossible d'ajouter la prestation pour le moment (hors ligne ?). La création nécessite un aller-retour réseau. » - Source : app.js:2915 - Test : prestations.tsx add
- [x] Chaque champ de prestation enregistrée est sauvegardé automatiquement (prestation_id, quantite, unite, materiel_id) - Source : app.js:2868 - Test : e2e tours.spec « prestations » (Enregistré)

### Source : CHANGELOG / README / SPEC

- [x] Bloc « Prestations » distinct, placé AVANT les tours ; ajout via « + » orange dans le titre - Source : CHANGELOG beta.13 / beta.22 - Test : capture
- [x] Ligne de prestation = prestation + quantité + unité + matériel ; choisir une prestation applique son unité par défaut - Source : CHANGELOG beta.13 - Test : capture aujourdhui-prestations
- [x] Matériel déduit du camion de la lettre (materiel_id), modifiable sur la ligne - Source : CHANGELOG beta.13 - Test : prestations.test defaultMateriel
- [x] Nouvelle lettre : la première prestation de la dernière lettre du chauffeur est reprise (modifiable / supprimable), persistée dès que la lettre existe - Source : CHANGELOG beta.13 - Test : capture aujourdhui-prestations (prestation reprise « en attente »)
- [x] Quantité de prestation : virgule décimale française affichée et acceptée (3,5) - Source : CHANGELOG beta.15 - Test : prestations.test
- [x] Commentaire interne d'une prestation jamais imprimé - Source : CHANGELOG beta.13 - Test : non affiché dans l'appli

## 16 Aujourd'hui - tours Aller/Retour

### Source : app.js 1-3400 + index.html

- [x] Section « Tours » avec bouton « + » « Ajouter un tour » - Source : index.html:354 - Test : e2e tours.spec « ajout de tour »
- [x] Nouvelle lettre ou lettre sans tour : un tour vide « Tour n°1 » est affiché, non enregistré tant qu'il est vide (pas de lettre, pas de numéro, absent du PDF) - Source : app.js:2698 - Test : e2e tours.spec « tour vide d'office »
- [x] Le tour vide devient réel au premier choix de lieu ou première saisie de ligne, sur la même carte (saisie conservée), avec une seule création - Source : app.js:2713 - Test : e2e tours.spec « choisir les lieux crée le tour »
- [x] Le tour vide n'a pas de repli (chevron neutralisé) et sa corbeille le retire sans appel serveur - Source : app.js:2744 - Test : tours.tsx (chevron seulement si tour enregistré)
- [ ] Échec de création du tour vide : alerte « Impossible de créer le tour pour le moment (hors ligne ?). » - Source : app.js:2732 - Test :
- [x] « + » ajoute un tour en remplaçant le tour vide d'ouverture ; échec : « Impossible de créer le tour pour le moment (hors ligne ?). La création nécessite un aller-retour réseau. » - Source : app.js:2678 - Test : tours.tsx addTour
- [x] Les tours sont affichés du plus récent en haut ; la numérotation « Tour n°N » reste chronologique (PDF ordonné 1 -> N) - Source : app.js:2389 - Test : e2e tours.spec « le plus récent en haut, numérotation chronologique »
- [ ] Nouveau tour : focus sur son premier champ de lieu - Source : app.js:2684 - Test :
- [x] Tour n°N (N >= 2) : chargement prérempli avec le déchargement du tour N-1 (site ou adresse) - Source : app.js:2655 - Test : createTour serveur/démo (chargement repris)
- [x] Chargement prérempli : reprise des lignes du dernier chargement à ce lieu - Source : app.js:2689 - Test : tours.tsx applyLieu (rpcDernierChargementLignes + lignesReprises)
- [ ] Champs « Site de chargement » et « Site de déchargement » (« Choisir un site… ») avec bouton « Choisir dans la liste » et lien « Ouvrir dans l'app de navigation » - Source : index.html:1079 - Test :
- [x] Bouton « Inverser » (« Inverser chargement et livraison ») entre les deux lieux - Source : index.html:1087 - Test : e2e tours.spec « inversion »
- [x] Feuille plein écran « Choisir un lieu » : recherche « Rechercher ou saisir une adresse… », bouton effacer, retour « Fermer sans changer », boutons « Ici » et « Près de moi » - Source : index.html:816 - Test : e2e today-complements.spec « lieu »
- [ ] Dans une recherche de feuille, Entrée choisit l'unique résultat (hors retour/création), sinon ferme le clavier ; enterkeyhint « go » - Source : app.js:2166 - Test :
- [x] Création de site par fiche rapide : « Nom du site » et « Adresse, CP et ville » obligatoires ; avec client -> portée « chantier » rattachée au client, sinon « commun » - Source : app.js:1009 - Test : quick-create.tsx QC_SPECS.site (chantier si client, sinon commun)
- [x] Repli manuel d'un tour (tous ouverts par défaut) ; replié, une ligne de résumé « A → B · <quantité> <unité> · N photo(s) » ; sans lieu « Tour vide » - Source : app.js:2355 - Test : tours.spec « reprise… » (repli manuel)
- [x] Résumé d'un tour avec retour : trajet A → B → A - Source : app.js:2362 - Test : tours.tsx summary (A → B → A)
- [x] Bouton pleine largeur « + Retour chargé : B → A » sous l'aller, grisé tant que chargement et déchargement ne sont pas remplis (libellé « + Retour chargé (vers le lieu de départ) ») - Source : app.js:2444 - Test : e2e tours.spec « Retour chargé : remplir d'abord »
- [x] aria-label du bouton retour : « Ajouter un retour chargé de B vers A » ou « Retour chargé : remplir d'abord le chargement et le déchargement » - Source : app.js:2445 - Test : e2e tours.spec
- [x] Nom court d'un lieu : adresse avant la 1re virgule, sinon libellé du site - Source : app.js:2416 - Test : tours.tsx short()
- [x] Avec retour : blocs titrés « Aller : A → B » et « Retour : B → A » (« - » si lieu vide) - Source : app.js:2450 - Test : e2e tours.spec + capture aujourdhui-tour
- [x] « + Retour » enregistre avec_retour = true, affiche une 1re ligne vide au retour et reprend les lignes du dernier chargement au lieu B - Source : app.js:2461 - Test : e2e tours.spec « Marchandises du retour »
- [ ] « + Retour » sur le tour vide : le tour est d'abord enregistré puis le retour ajouté - Source : app.js:2751 - Test :
- [x] Supprimer le retour : confirmation « Supprimer le retour et ses lignes ? » seulement si une ligne du retour est remplie ou a une photo ; supprime les lignes et met avec_retour = false - Source : app.js:2478 - Test : tours.tsx removeRetour
- [ ] Échec d'enregistrement du retour : alerte « Enregistrement impossible : <message> » - Source : app.js:2465 - Test :
- [ ] Aide contextuelle « Retour chargé » (infobulle retour_charge) - Source : index.html:1108 - Test :
- [x] Supprimer un tour enregistré le supprime côté serveur sans confirmation (annulable) - Source : app.js:2638 - Test : tours.tsx deleteTour (toast « Tour supprimé · Annuler »)

### Source : app.js 3400-6673

- [x] Le récap de signature distingue visuellement un tour « Retour » (classe is-retour) - Source : app.js:3754 - Test : recap-cards.tsx (bordure marque pour « Retour ») + capture signature-cadre
- [x] Distance à vol d'oiseau (haversine, R = 6 371 000 m) affichée « N m » sous 1000 m, sinon « N.N km » (1 décimale) - Source : app.js:5228, app.js:5235 - Test : lieu-sheet.test
- [x] Un lieu de site appartenant à une société s'affiche « Société · adresse » (préfixe société retiré du nom) - Source : app.js:5248 - Test : lieu-sheet.tsx groupSites (société à une adresse)
- [x] Les adresses de chantier déjà utilisées pour le client courant sont mises en cache (invalidé après chaque modification d'extrémité) ; échec réseau = liste vide sans erreur - Source : app.js:5259 - Test : lieu-sheet.tsx (rpcAdressesChantier ; échec = liste vide)
- [ ] Le client courant d'une extrémité est celui de la lettre, à défaut celui du pré-remplissage - Source : app.js:5265 - Test :
- [x] Bouton d'extrémité de tour sans lieu : libellé « Choisir… » (style placeholder) - Source : app.js:5293 - Test : e2e tours.spec « Choisir… »
- [x] Le lien de navigation d'une extrémité n'est visible que si le lieu a des coordonnées GPS (lien construit selon l'application de navigation) - Source : app.js:5297 - Test : tours.tsx navUrl + nav-app.test
- [ ] Modifier une extrémité de l'aller rafraîchit la section Retour (le retour suit l'aller) - Source : app.js:5302 - Test :
- [ ] Échec d'enregistrement d'une extrémité de tour : alerte « Enregistrement impossible : <message> » et rien n'est modifié localement - Source : app.js:5307 - Test :
- [x] Choisir une extrémité sur un tour brouillon (pas encore en base) matérialise d'abord le tour puis applique le choix - Source : app.js:5405 - Test : e2e tours.spec
- [ ] La feuille de choix de lieu est plein écran et tient compte du clavier virtuel - Source : app.js:5424 - Test :
- [ ] À la réouverture, l'adresse de chantier déjà posée est pré-remplie dans la recherche, modifiable, curseur en fin - Source : app.js:5427 - Test :
- [x] Bouton « Près de moi » (aria-pressed reflète l'état actif) et bouton « Ici » dans la feuille de choix de lieu - Source : app.js:5429 - Test : e2e today-complements.spec
- [ ] Le GPS d'une adresse éditée est conservé s'il correspond à une source connue (GPS Ici, adresse déjà posée, projets, adresses déjà utilisées) - Source : app.js:5409, app.js:5469 - Test :
- [x] Choisir un site permanent efface l'adresse de chantier de ce côté - Source : app.js:5444 - Test : tour-address.test (sitePatch)
- [x] Bouton « Ici » sans géolocalisation : toast « Géolocalisation indisponible sur cet appareil. » - Source : app.js:5481 - Test : lieu-sheet.tsx ici()
- [x] « Ici » met l'adresse trouvée (géocodage inverse BAN) dans le champ de recherche, modifiable, SANS valider ; le bouton est désactivé pendant la recherche - Source : app.js:5483, app.js:5489 - Test : e2e today-complements.spec « Ici »
- [x] « Ici » : adresse introuvable ou erreur de géocodage = toast « Adresse introuvable à cette position. » ; refus de position = toast « Position non autorisée. » - Source : app.js:5502, app.js:5507 - Test : lieu-sheet.tsx
- [x] Géolocalisation « Ici » et « Près de moi » : haute précision, délai max 10 000 ms - Source : app.js:5508 - Test : lieu-sheet.tsx (getGps 10 000 ms)
- [x] Étoile « Garder comme site » (aria-label) sur une adresse de chantier : crée un site de portée « chantier » rattaché au client courant, ou « commun » sans client, puis toast « Adresse gardée comme site. » - Source : app.js:5512 - Test : lieu-sheet.tsx garder() + capture lieu-recherche
- [x] ÉVOLUTION (Manu 07/12/2026) : fiche de choix d'un lieu, crayon « Modifier le site / le projet X » (48 px) sur les sites et projets modifiables (créateur ou bureau, règle migration 0018) -> fiche rapide existante en modification (updateSite / updateProjet, nom + adresse) ; projet sans adresse listé « Adresse à compléter » (puis choisi) ou « Adresse à faire compléter par le bureau » (non sélectionnable). Création d'un projet avec adresse = créer en tapant puis modifier - Test : lieu-modifier.spec
- [x] Échec de « Garder comme site » : alerte « Impossible de garder comme site : <message> » - Source : app.js:5522 - Test : lieu-sheet.tsx (toast métier)
- [x] Bouton d'inversion chargement <-> déchargement d'un tour (réel ou brouillon), enregistré automatiquement ; échec = alerte « Inversion impossible : <message> » - Source : app.js:5526 - Test : e2e tours.spec « inversion »
- [x] « Près de moi » bascule : 2e appui désactive le tri par distance ; sans géolocalisation toast « Géolocalisation indisponible sur cet appareil. » ; refus = toast « Position non autorisée. Tri par distance indisponible. » - Source : app.js:5558 - Test : lieu-sheet.tsx toggleNear
- [x] Sans permission de position l'appli fonctionne normalement (tri alphabétique) - Source : app.js:5556 - Test : lieu-sheet.tsx (tri alphabétique)
- [x] Fermer la feuille de choix de lieu retire le focus de la recherche (ferme le clavier) - Source : app.js:5576 - Test : lieu-sheet.tsx (blur)
- [x] La croix d'effacement de la recherche de lieu n'est visible que s'il y a du texte - Source : app.js:5583 - Test : lieu-sheet.tsx
- [x] Tri des adresses de sites : par distance si « Près de moi » actif (sans GPS = en fin), sinon alphabétique français ; la dernière adresse utilisée remonte toujours en tête - Source : app.js:5590 - Test : lieu-sheet.tsx sortedSites
- [x] Ligne de site dans la feuille : libellé principal + adresse + « · distance » si connue - Source : app.js:5610 - Test : e2e today-complements.spec (distance affichée)
- [x] Les sites terminés ou fusionnés et les sociétés inactives ne sont pas proposés - Source : app.js:5653 - Test : lieu-sheet.test « groupSites… exclus »
- [x] Sites groupés par société (tri alphabétique) sous l'en-tête « Sites » ; une société à une seule adresse se choisit directement, sinon « N adresses › » ouvre ses adresses avec un retour « ‹ Sociétés » - Source : app.js:5651 - Test : tours.spec « sites groupés par société »
- [x] Titre de la feuille : « Lieu de chargement » ou « Lieu de déchargement » - Source : app.js:5714 - Test : tours.tsx LieuSheet
- [x] En-tête « Projets de la lettre » toujours en tête, filtré par la frappe (normalisation sans accents/casse) - Source : app.js:5717 - Test : tours.tsx LieuSheet
- [x] En frappe, première proposition : le texte saisi TEL QUEL (casse conservée) avec sous-titre « Utiliser cette adresse » - Source : app.js:5729 - Test : e2e tours.spec « Utiliser cette adresse »
- [x] En frappe : complétion locale instantanée (en-têtes « Projets du client », « Chantiers », « Sites »), puis suggestions BAN ajoutées en fin sous « Adresses » (délai 300 ms, sans faire sauter la liste, doublons écartés, réponses périmées ignorées) - Source : app.js:5731, app.js:5768 - Test : lieu-sheet.tsx (buildCompletion) + tour-address.test
- [x] Hors ligne, les suggestions BAN sont ignorées silencieusement ; la complétion locale suffit - Source : app.js:5701 - Test : lieu-sheet.tsx (catch -> [])
- [x] Sans frappe : « Chantiers récents » du client (30 derniers jours, 5 max), puis les sites, puis « Nouvelle adresse » avec « Tapez une adresse ci-dessus, ou touchez « Ici » pour votre position. » - Source : app.js:5752 - Test : lieu-sheet.tsx recentChantiers + tour-address.test
- [ ] Feuille de choix de lieu vide : « Tapez une adresse ou touchez « Ici ». » - Source : app.js:5765 - Test :
- [ ] Feuille de choix de lieu : flèche ‹ ferme la feuille et le clavier SANS rien changer ; clic sur le fond = fermeture - Source : app.js:6130 - Test :
- [x] Recherche de lieu : Entrée/OK ferme seulement le clavier (la feuille et la liste restent) - Source : app.js:6138 - Test : lieu-sheet.tsx (Entrée -> blur)
- [x] Croix d'effacement de la recherche de lieu : vide la recherche, la liste et le clavier restent - Source : app.js:6140 - Test : lieu-sheet.tsx
- [x] Faire défiler la liste de lieux ferme le clavier (une fois) ; toucher le champ le rouvre - Source : app.js:6147 - Test : lieu-sheet.tsx onScroll blur

### Source : modules front/assets

- [ ] Le libellé court d'un site retire le préfixe du nom de société puis les séparateurs en tête (espace – - - · : , /) : « Veolia – Noisy » devient « Noisy » - Source : site-label.js:9 - Test :
- [ ] Le préfixe société n'est retiré que s'il est suivi d'un séparateur ou de rien (« Veoliaxx » reste intact) ; si le résultat est vide, le nom d'origine est conservé - Source : site-label.js:16 - Test :
- [x] Le sens d'une ligne vaut « retour » seulement si explicitement au retour, sinon « aller » - Source : tour-prefill.js:75 - Test : tour-prefill.test
- [x] Lieu de chargement des lignes : aller = chargement du tour (A) ; retour = déchargement de l'aller (B), où le camion recharge pour revenir en A - Source : tour-prefill.js:84 - Test : tour-prefill.test
- [x] Un NOUVEAU tour reprend comme chargement le déchargement du tour précédent (site permanent ou adresse de chantier, avec lat/lon) ; si le précédent avait un retour (avec_retour), il reprend son chargement (A) - Source : tour-prefill.js:115 - Test : tour-prefill.test
- [x] Si le tour précédent n'a pas de lieu de déchargement, le chargement du nouveau tour reste vide - Source : tour-prefill.js:122 - Test : tour-prefill.test
- [x] Le tour précédent est celui d'ordre le plus élevé (à égalité, id le plus grand), en ignorant les tours supprimés (deleted_at) - Source : tour-prefill.js:101 - Test : tour-prefill.test
- [x] Une extrémité de tour est SOIT un site permanent SOIT une adresse de chantier libre (adresse + lat/lon) ; les adresses de chantier ne sont jamais ajoutées à la liste des sites - Source : tour-address.js:4 - Test : tour-address.test
- [x] La recherche d'adresse est tolérante : minuscules, sans accents, ponctuation condensée ; tous les mots de la requête doivent être présents, dans n'importe quel ordre - Source : tour-address.js:10 - Test : tour-address.test matchesTokens
- [x] Sans frappe, section « Chantiers récents <client> » : adresses de chantier du client sur les 30 derniers jours, dédoublonnées, triées par dernière utilisation, 5 maximum - Source : tour-address.js:37 - Test : tour-address.test recentChantiers
- [x] Ordre de complétion pendant la frappe : projets du client avec adresse, chantiers du même client, chantiers des autres clients, sites permanents, puis résultats BAN ; dédoublonnage par adresse normalisée - Source : tour-address.js:58 - Test : tour-address.test buildCompletion
- [x] Un résultat BAN ne doublonne pas l'adresse d'un site permanent déjà proposé - Source : tour-address.js:95 - Test : tour-address.test
- [x] Le bouton d'inversion chargement / livraison échange sites, adresses et coordonnées des deux extrémités (patch autosave) - Source : tour-address.js:108 - Test : tour-address.test (swapPatch)
- [x] Poser une adresse de chantier efface le site permanent du même côté ; poser un site efface l'adresse et les coordonnées du même côté - Source : tour-address.js:123 - Test : tour-address.test
- [x] Libellé d'une extrémité : adresse de chantier si présente, sinon libellé du site, sinon placeholder « Choisir… » - Source : tour-address.js:141 - Test : tour-address.test (endpointLabel)
- [ ] Adresse éditée à la main : les coordonnées GPS sont conservées si le texte correspond exactement à une source connue (GPS « Ici », suggestion BAN, adresse déjà posée) ou si le numéro de voirie (1 à 4 chiffres) ET le code postal (5 chiffres) sont identiques ; sinon lat/lon sont effacés - Source : tour-address.js:169 - Test :
- [ ] Coordonnées de navigation d'une extrémité : celles de l'adresse de chantier, sinon celles du site permanent, sinon aucune - Source : tour-address.js:187 - Test :
- [x] Recherche d'adresse BAN (api-adresse.data.gouv.fr) seulement à partir de 3 caractères, 5 résultats ; géocodage inverse pour le bouton « Ici » - Source : supabase-client.js:778 - Test : lieu-sheet.tsx (≥ 3 caractères, 5 résultats, 300 ms ; démo sans réseau)
- [x] La reprise des lignes du dernier chargement exclut le tour en cours d'édition et les lettres en corbeille (signées incluses) - Source : supabase-client.js:845 - Test : tours.tsx (excludeTourId) + data.ts
- [x] Tours listés par ordre croissant, tours supprimés (deleted_at) exclus - Source : supabase-client.js:188 - Test : data.ts getTours

### Source : CHANGELOG / README / SPEC

- [x] Tours facultatifs : jamais bloquants pour la signature ; lettre complète sans tour = 0 élément manquant - Source : CHANGELOG beta.21.1 - Test : completeness.test
- [x] Tours affichés du plus récent en haut (n°3, n°2, n°1), numérotation chronologique (n°1 = premier créé) - Source : CHANGELOG beta.22.3 - Test : e2e tours.spec
- [ ] « + » du titre Tours crée le tour en haut et donne le focus à son premier champ - Source : CHANGELOG beta.22.3 - Test :
- [x] Tours tous ouverts par défaut ; repli manuel par chevron dans le titre ; aucun repli automatique - Source : CHANGELOG beta.22.3 - Test : tours.spec « reprise… » (repli manuel)
- [x] Tour replié : ligne de résumé (sites + quantité, unités au pluriel « 2 bennes ») + compteur de photos - Source : CHANGELOG beta.22.3 / beta.34 / beta.35 - Test : tours.spec « reprise… » (résumé « A → B · 7 … »)
- [ ] Tour vide affiché ouvert dès l'ouverture d'une lettre, non enregistré tant qu'il est vide, absent du PDF, sans blocage ni rappel - Source : CHANGELOG beta.22 / beta.22.4 - Test :
- [ ] Le tour vide d'ouverture devient un tour réel sur place (même carte, sans re-rendu) au premier choix ou à la première saisie - Source : CHANGELOG beta.37 - Test :
- [ ] Chargement / déchargement = site permanent OU adresse de chantier libre (texte + GPS), jamais ajoutée à la liste des sites - Source : CHANGELOG beta.28 - Test :
- [ ] Sélecteur de lieu, ordre : « Projets de la lettre », « Chantiers récents » du client (30 j, hors sites, dédoublonnés, 5 max), « Sites » (groupés par société), « Nouvelle adresse » / « Ici » - Source : CHANGELOG beta.30 / beta.28 - Test :
- [ ] Complétion locale instantanée tolérante (accents, casse, ordre numéro/rue/ville) ordonnée : chantiers du même client, projets du client avec adresse, autres clients, sites ; puis suggestions BAN ajoutées sans faire sauter la liste - Source : CHANGELOG beta.28 / beta.30 - Test :
- [ ] Choisir un projet comme adresse de tour remplit l'adresse, rattache le tour au projet et l'ajoute au récap Projets - Source : CHANGELOG beta.30 - Test :
- [ ] Bouton « Ici » : GPS + reverse BAN, remplit le champ de recherche (curseur en fin) sans valider - Source : CHANGELOG beta.29.1 - Test :
- [ ] Adresse de chantier déjà posée pré-remplie et modifiable en rouvrant le sélecteur ; GPS conservé si même lieu (même numéro + code postal ou texte identique), effacé sinon - Source : CHANGELOG beta.29.1 - Test :
- [ ] « Utiliser cette adresse » enregistre le texte tel que tapé (jamais passé en minuscules) - Source : CHANGELOG beta.38 - Test :
- [ ] Étoile « Garder comme site » : promeut une adresse de chantier en site permanent - Source : CHANGELOG beta.28 - Test :
- [x] Sites hiérarchiques : la liste montre les sociétés ; société multi-adresses « Nom - N adresses › » dépliable (retour « ‹ Sociétés ») ; société à une adresse choisie directement - Source : CHANGELOG beta.22.1 - Test : tours.spec « sites groupés par société »
- [ ] Adresses de site libellées sans préfixe société ni séparateur restant (« Veolia – Noisy » -> « Noisy ») ; le champ affiche « Société · adresse » (« Veolia · Noisy ») - Source : CHANGELOG beta.22.5 / beta.22.1 - Test :
- [ ] Sites triés « Près de moi » (géolocalisation avec permission) sinon alphabétique, dernière utilisée en tête ; sans permission l'appli fonctionne normalement - Source : CHANGELOG beta.22.1 / beta.22 - Test :
- [ ] Recherche de site sur sociétés ET adresses (« ivry » -> « Cemex · Ivry béton ») - Source : CHANGELOG beta.22.1 - Test :
- [ ] Sélecteur de lieu plein écran : barre de recherche épinglée (flèche ‹ + champ), hauteur calée sur visualViewport, overscroll-behavior: contain, barres de navigation masquées - Source : CHANGELOG beta.29.1 - Test :
- [ ] Commandes du sélecteur : ‹ ferme feuille + clavier sans rien changer ; croix ⓧ (visible si texte) efface la recherche ; défiler ou OK ferme seulement le clavier ; choisir un élément ferme tout - Source : CHANGELOG beta.29.1 - Test :
- [ ] Feuilles plein écran (lieu, Projets du bon) : safe-area haute réservée (fond opaque), safe-area basse réservée sous la liste - Source : CHANGELOG beta.30.1 - Test :
- [ ] Bouton d'inversion ⇅ chargement/livraison sur chaque tour, enregistré automatiquement ; le retour suit l'inversion - Source : CHANGELOG beta.28 / beta.38 - Test :
- [x] Ajout du tour n°N (N ≥ 2) : lieu de chargement = lieu de déchargement du tour N-1 (site ou adresse + GPS) s'il est renseigné, modifiable ; tour n°1 vierge - Source : CHANGELOG beta.37 / SPEC.md:490 - Test : tours.spec « reprise du dernier chargement… + enchaînement »
- [x] Enchaînement : le tour suivant est chargé en A si le tour précédent a un retour, sinon en B - Source : CHANGELOG beta.38 - Test : tour-prefill chargementDepuisPrecedent (tests unitaires) + tours.tsx addTour
- [ ] Si le déchargement précédent était un site permanent (aller simple), la livraison du nouveau tour reprend la dernière adresse de chantier du bon (côté serveur), sans message - Source : CHANGELOG beta.28 / beta.38 - Test :
- [ ] Bouton pleine largeur sous les lignes de l'aller : « + Retour chargé : <déchargement> → <chargement> », grisé tant que les lieux ne sont pas remplis, infobulle ⓘ - Source : CHANGELOG beta.38.2 - Test :
- [ ] Avec retour : deux blocs titrés « Aller : A → B » et « Retour : B → A » ; trajet du retour en lecture seule, jamais ressaisi, suit l'aller - Source : CHANGELOG beta.38.2 / beta.38 - Test :
- [ ] Le retour a ses propres lignes (sens = 'retour'), 1re ligne vide d'office, photos possibles - Source : CHANGELOG beta.38 - Test :
- [ ] Corbeille sur le bloc Retour ; confirmation simple seulement si une ligne est remplie ou porte une photo - Source : CHANGELOG beta.38 / beta.38.2 - Test :
- [ ] Ne PAS réintroduire : jauge / estimation de charge, alerte surcharge, % PTAC sur le formulaire (retirés en beta.11) - Source : CHANGELOG beta.11 - Test :
- [ ] Icône carte accolée à une adresse ouvrant l'appli de navigation préférée (sur ordinateur : Google Maps web) - Source : SPEC.md:135 / front/README.md:99 - Test :

## 17 Aujourd'hui - lignes d'articles

### Source : app.js 1-3400 + index.html

- [ ] Ligne d'article : article (combobox « Article… »), quantité « Qté » (inputmode decimal), unité (t, m³, unité, big bag, benne), bouton photo, suppression - Source : index.html:1122 - Test :
- [x] « + Créer un article » depuis le combobox ouvre la fiche rapide « Nom de l'article » (obligatoire) ; crayon pour modifier - Source : app.js:2516 - Test : e2e today-complements.spec « création d'article »
- [x] Unité par défaut d'une nouvelle ligne : « benne » (UNITE_PAR_DEFAUT) - Source : app.js:2609 - Test : e2e tours.spec « unité benne par défaut »
- [x] Quantités affichées avec virgule décimale (3,5) et acceptées avec virgule ou point en saisie - Source : app.js:461 - Test : e2e tours.spec « quantité à virgule » (frQty / parseFrFloat)
- [x] Chaque tour (aller/retour) sans ligne affiche d'office une ligne vide non enregistrée (absente du PDF, aucun champ rouge) - Source : app.js:2379 - Test : tours.tsx Lignes (ligne brouillon)
- [ ] La ligne vide est créée en base à la première valeur utile (article ou quantité) ou à la première photo, une seule création - Source : app.js:2529 - Test :
- [ ] « + Ligne d'article » cible la ligne vide existante au lieu d'en créer une seconde - Source : app.js:2605 - Test :
- [ ] Échec d'ajout de ligne : alerte « Impossible d'ajouter la ligne pour le moment (hors ligne ?). La création d'une ligne nécessite un aller-retour réseau. » - Source : app.js:2617 - Test :
- [x] Toute édition manuelle d'une ligne la verrouille : plus jamais écrasée par une reprise automatique au changement de lieu de chargement - Source : app.js:2569 - Test : tours.spec « reprise du dernier chargement… + enchaînement » (quantité saisie conservée)
- [x] Changer l'unité mémorise la dernière unité par chauffeur et par article - Source : app.js:2576 - Test : tours.tsx save -> rpcSetDerniereUnite
- [ ] Supprimer une ligne vide non enregistrée la retire sans appel serveur - Source : app.js:2584 - Test :
- [x] Supprimer une ligne enregistrée la supprime côté serveur (annulable) - Source : app.js:2626 - Test : tours.tsx remove (toast « Ligne supprimée · Annuler »)
- [ ] Ligne d'article sans article choisi signalée en rouge dans la complétude - Source : app.js:1977 - Test :

### Source : app.js 3400-6673

- [x] Au choix/changement du lieu de CHARGEMENT, les lignes sont reprises du DERNIER tour parti du même lieu (sens aller) - Source : app.js:5315 - Test : tours.tsx applyLieu
- [x] Pour un tour avec retour, changer le lieu de déchargement déclenche la reprise des lignes du sens retour (le retour recharge au lieu de déchargement de l'aller) - Source : app.js:5317 - Test : tours.tsx applyLieu -> reprendre(retour)
- [x] La reprise de lignes n'a lieu que si les lignes du sens sont vides ou des reprises automatiques non modifiées ; jamais si une ligne brouillon est saisie ou si une ligne porte une photo - Source : app.js:5338 - Test : tours.tsx reprendre (peutReprendre + repriseIds)
- [x] La reprise ne touche jamais les lignes de l'autre sens (aller/retour) - Source : app.js:5362 - Test : tours.tsx (lignesDuSens « aller » seulement)
- [x] Reprise : en cas d'échec réseau ou lieu sans historique, rien ne se passe (pas d'erreur) - Source : app.js:5349 - Test : tours.tsx (catch -> [])
- [x] Reprise : on revérifie après la requête que l'utilisateur n'a ni saisi ni changé de lieu entre-temps, sinon abandon - Source : app.js:5354 - Test : tours.tsx reprendre (cleChargement avant / après)
- [x] Les lignes reprises gardent leur unité d'origine (pas de « benne » forcée) et sont marquées reprise auto, remplaçables tant que non modifiées - Source : app.js:5368 - Test : tour-prefill.test lignesReprises
- [x] Après reprise, indice discret « Repris du dernier chargement à <lieu> » (ou « Repris du dernier chargement ») sous les lignes du sens, et jauge de poids recalculée - Source : app.js:5398 - Test : tours.spec « reprise du dernier chargement… + enchaînement »
- [x] Si toutes les créations de lignes reprises échouent, une ligne vide d'office est réaffichée - Source : app.js:5383 - Test : tours.tsx reprendre (ligne vide d'office)

### Source : modules front/assets

- [x] Au choix (ou changement) du lieu de chargement d'un tour, les lignes sont pré-remplies avec celles du DERNIER tour partant du même lieu - Source : tour-prefill.js:5 - Test : tours.spec « reprise du dernier chargement… + enchaînement »
- [x] La reprise automatique n'écrase JAMAIS une ligne saisie à la main : elle n'a lieu que si chaque ligne est vide ou issue d'une reprise précédente (_reprise) non modifiée (_userTouched faux) ; une liste vide est reprenable - Source : tour-prefill.js:24 - Test : tours.spec « reprise du dernier chargement… + enchaînement »
- [x] Une ligne est vide si ni article ni quantité ne sont renseignés (quantité blanche = vide) - Source : tour-prefill.js:13 - Test : tour-prefill.test
- [x] Les lignes reprises vides côté source sont écartées ; unité reprise par défaut « t » si absente - Source : tour-prefill.js:32 - Test : tour-prefill.test
- [x] Libellés d'unité avec pluriel si quantité > 1 (virgule décimale acceptée) : t « t », m3 « m³ », unite « unité/unités », big_bag « big bag/big bags », benne « benne/bennes », jour « jour/jours », heure « heure/heures » ; code inconnu affiché tel quel - Source : tour-prefill.js:49 - Test : tour-prefill.test uniteLabel
- [x] Un tour sans ligne affiche d'office une ligne d'article brouillon (unité par défaut « benne », sens « aller ») non enregistrée tant qu'elle est vide, absente du PDF et du récapitulatif, jamais bloquante - Source : tour-prefill.js:66 - Test : e2e tours.spec
- [ ] Une ligne brouillon ne s'enregistre que si elle porte une nature ou une quantité ; l'unité seule ne suffit pas - Source : tour-prefill.js:94 - Test :
- [x] ÉVOLUTION (Manu 06/12/2026) : ligne neuve en benne = quantité « 1 » affichée d'office ; enregistrée seulement avec l'article (ligne sans article ni enregistrée ni imprimée) ; effacée si l'unité change avant toute saisie ; une quantité saisie et les lignes reprises ne sont jamais touchées - Source : décision Manu - Test : tours.spec « quantité 1 par défaut »
- [x] ÉVOLUTION (Manu 07/12/2026) : retour = mêmes règles que l'aller (ligne d'office et « Ajouter une ligne » : 1 benne) ; une ligne reprise du dernier chargement SANS quantité en benne reçoit le « 1 » automatique (enregistré, l'article étant connu ; effacé si l'unité change avant saisie) - Test : tours.spec « Retour : quantité et unité préremplies »
- [x] Si le lieu de chargement change pendant la requête de reprise (clé site|adresse normalisée), le résultat de la reprise est ignoré - Source : tour-prefill.js:131 - Test : tours.tsx reprendre (cleChargement)

### Source : CHANGELOG / README / SPEC

- [ ] Chaque tour sans ligne affiche d'office une ligne d'article vide, non enregistrée tant que vide, absente du PDF / récap, aucun champ rouge - Source : CHANGELOG beta.37 - Test :
- [x] Une nature ou une quantité saisie enregistre la ligne (et le tour s'il ne l'était pas) - Source : CHANGELOG beta.37 - Test : tours.tsx onFirstLine
- [ ] « + Ligne d'article » ajoute les lignes suivantes ; tant que la ligne vide est là, il la cible au lieu d'en créer une deuxième - Source : CHANGELOG beta.37 - Test :
- [ ] Ligne enregistrée sans nature ni quantité : non imprimée sur PDF ni récap ; nature seule ou quantité seule reste imprimée ; ses photos conservées - Source : CHANGELOG beta.37.1 - Test :
- [ ] Nom d'article sur toute la largeur (propre ligne) ; quantité + unité + suppression en dessous - Source : CHANGELOG beta.14 - Test :
- [x] Unités : t, m³, unité, big bag, benne ; affichées au pluriel (« 1 benne » / « 2 bennes », « 3 big bags ») - Source : CHANGELOG beta.34 / beta.11 - Test : tours.tsx UNITES
- [x] Unité par défaut « benne » pour toute nouvelle ligne (aller et retour) ; les lignes reprises gardent leur unité d'origine - Source : CHANGELOG beta.38 - Test : tours.tsx (UNITE_PAR_DEFAUT aller et retour)
- [x] Mémoire de la dernière unité par chauffeur / article - Source : CHANGELOG beta.11 / SPEC.md:154 - Test : tours.tsx save -> rpcSetDerniereUnite
- [x] Quantité : virgule décimale française affichée et acceptée - Source : CHANGELOG beta.15 - Test : e2e tours.spec
- [x] Reprise au choix / changement du lieu de chargement : si aucune ligne saisie à la main, lignes (nature, quantité, unité) du dernier tour partant de ce lieu pré-remplies (toutes lettres visibles, hors corbeille, signées incluses, plus récent par date puis création) - Source : CHANGELOG beta.34 - Test : tours.spec « reprise du dernier chargement… + enchaînement »
- [x] Indice discret « Repris du dernier chargement à <lieu> » sur les lignes reprises - Source : CHANGELOG beta.34 - Test : tours.spec « reprise du dernier chargement… + enchaînement »
- [x] Lignes reprises modifiables et supprimables ; lignes saisies à la main jamais écrasées (y compris chargement changé à la main ou lieu changé pendant la requête) - Source : CHANGELOG beta.34 / beta.37 - Test : tours.spec « reprise du dernier chargement… + enchaînement »
- [x] Une ligne portant une photo n'est jamais remplacée par la reprise - Source : CHANGELOG beta.37 - Test : tours.tsx reprendre (linePhotos.photosOf)
- [x] Reprise au retour : lignes du retour pré-remplies depuis le dernier chargement au lieu B (aller ou retour d'un autre tour), seulement si vides - Source : CHANGELOG beta.38 - Test : tours.tsx addRetour -> reprendre(retour)
- [x] Le pré-remplissage du chargement du tour N déclenche la reprise : la ligne vide d'office est remplacée par les lignes reprises - Source : CHANGELOG beta.37 - Test : tours.tsx addTour (chargementDepuisPrecedent + reprendre)
- [x] Article : commentaire interne visible dans l'appli, jamais imprimé ; création libre par le chauffeur (fiche rapide : nom) - Source : SPEC.md:143 / CHANGELOG beta.17 - Test : quick-create.tsx article

## 18 Aujourd'hui - poids / PTAC

### Source : app.js 1-3400 + index.html

- [x] La charge estimée et le % PTAC sont supprimés (beta.11) : aucune jauge de poids affichée - Source : app.js:2931 - Test : aucune jauge (comme front/)
- [x] Le champ « Quantité estimée de la journée » n'est plus saisi ni affiché (colonne conservée en base) - Source : app.js:1930 - Test : absent

### Source : CHANGELOG / README / SPEC

- [x] Ne PAS réintroduire : charge estimée, alerte de surcharge (seuils 100 % / 105 %) ou % PTAC dans le formulaire, le PDF ou le hors-ligne (SPEC §4.4 obsolète) - Source : CHANGELOG beta.11 - Test : absent

## 19 Aujourd'hui - photos

### Source : app.js 1-3400 + index.html

- [x] Bouton photo par ligne (« Photos de la ligne (avant / après) ») avec compteur - Source : index.html:1133 - Test : e2e photos.spec (compteur « (1) »)
- [x] Feuille « Photo » : choix « Avant » / « Après » avec compteurs et accès « Galerie : Avant · Après » - Source : index.html:660 - Test : line-photos.tsx + e2e photos.spec
- [x] Prise de vue par caméra arrière (capture environment) ou galerie, images uniquement - Source : index.html:677 - Test : line-photos.tsx (capture="environment", accept image/*)
- [x] Visionneuse photos de la ligne : légende, suppression, fermeture, précédente/suivante - Source : index.html:679 - Test : e2e photos.spec + capture photos-visionneuse
- [ ] Une photo sur une ligne vide enregistre d'abord la ligne (et le tour) et verrouille la ligne - Source : app.js:2591 - Test :
- [x] Le résumé d'un tour replié se met à jour quand le nombre de photos change - Source : app.js:586 - Test : tours.tsx (useLinePhotos + countForTour)
- [x] Les erreurs photo sont affichées en toast - Source : app.js:591 - Test : line-photos-store.ts (notifyError)
- [x] Les métadonnées photos sont chargées en une requête par lettre - Source : app.js:2296 - Test : line-photos-store.ts loadLv

### Source : modules front/assets

- [x] Maximum 4 photos par type (avant / après) et par ligne, en comptant photos en base ET en attente - Source : photo-queue.js:14 - Test : e2e photos.spec « 4 photos max » + photo-queue.test
- [x] Photos stockées dans le bucket « photos-lignes » au chemin lv/<lvId>/ligne/<ligneId>/<uuid>.jpg, miniature <uuid>.thumb.jpg - Source : photo-queue.js:15 - Test : photo-queue.test photoPaths
- [x] Ordre d'affichage des photos : « Avant » puis « Après », chacun du plus ancien au plus récent (taken_at) - Source : photo-queue.js:36 - Test : photo-queue.test sortPhotos
- [x] Photo filigranée côté client : redimensionnée à 1600 px max côté long (jamais agrandie), JPEG qualité 0,8, orientation EXIF appliquée - Source : photo-watermark.js:12 - Test : photo-watermark.ts watermarkImage + photo-watermark.test fitSize
- [x] Miniature de 320 px max (JPEG 0,7) dérivée de l'image DÉJÀ filigranée (bandeau visible en vignette) - Source : photo-watermark.js:156 - Test : capture photos-ligne (bandeau visible en vignette)
- [x] Filigrane sur 2 lignes : « <Avant|Après> · <numéro de lettre> » puis « JJ/MM/AAAA HH:MM · <lat>, <lng> (±<précision> m) » en heure locale, 5 décimales - Source : photo-watermark.js:35 - Test : photo-watermark.test + capture photos-visionneuse
- [x] ÉCART VOULU (Manu 05/12/2026) : sans position GPS, le filigrane n'affiche RIEN pour le GPS (plus de « GPS indisponible ») ; sans précision connue, pas de « (±… m) » - Source : photo-watermark.js:26 / décision Manu - Test : exif.test « prise sans GPS » + photos.spec « prise sans autorisation »
- [x] Le filigrane est un bandeau noir semi-opaque (alpha 0,55) en bas de l'image, texte blanc gras, taille 3,2 % du petit côté (14 px minimum) - Source : photo-watermark.js:121 - Test : photo-watermark.ts drawBand
- [x] Le fichier photo envoyé ne contient AUCUNE métadonnée EXIF / XMP (segments APP1 retirés après encodage) ; GPS et date conservés uniquement en base - Source : photo-watermark.js:48 - Test : photo-watermark.test stripJpegApp1 + toJpegBlob
- [x] Échec d'encodage canvas : erreur « Encodage JPEG impossible » ; image indécodable : message « Image illisible. » - Source : photo-watermark.js:115 - Test : photo-watermark.ts + line-photos-store (« Image illisible. »)
- [x] Position GPS demandée en haute précision, délai 8 s, position en cache acceptée jusqu'à 60 s ; refus ou indisponibilité = pas de GPS (aucune erreur bloquante) - Source : photo-watermark.js:169 - Test : photo-watermark.ts getGps
- [x] Décodage d'image tolérant : createImageBitmap, sinon balise img via URL objet, sinon data: URL (fonctionne hors ligne) - Source : photo-watermark.js:93 - Test : photo-watermark.ts decode
- [x] Icône appareil photo sur chaque ligne de marchandise -> choix « Avant » / « Après » -> appareil photo ou galerie - Source : line-photos.js:3 - Test : e2e photos.spec
- [x] Les photos ne figurent JAMAIS sur le PDF, le mail ni le récapitulatif de signature - Source : line-photos.js:8 - Test : signature-flow.tsx (aucune photo) ; PDF côté worker
- [x] ÉCART VOULU (Manu 05/12/2026) : la position est demandée au geste « Prendre une photo » (jamais pour un import) ; à la prise, on n'attend pas plus de 2,5 s (sinon rien pour le GPS) - Source : line-photos.js:290 / décision Manu - Test : photos.spec « filigrane : origine de la photo »
- [x] Un type déjà plein désactive son bouton dans le choix et affiche « (4/4) » ; un ajout au-delà de 4 est ignoré - Source : line-photos.js:284 - Test : e2e photos.spec « (4/4) »
- [x] Le clic sur le champ fichier (appareil photo / galerie) reste dans le geste utilisateur (exigence iOS) - Source : line-photos.js:305 - Test : line-photos.tsx pick() (input.click synchrone)
- [ ] Premier appui sur l'appareil photo d'une ligne brouillon : la ligne (et son tour) sont d'abord enregistrés, puis le choix Avant / Après s'ouvre ; appuis multiples mutualisés - Source : line-photos.js:166 - Test :
- [x] Sous la ligne, vignettes groupées « Avant » puis « Après » ; badge compteur du nombre de photos sur la ligne, masqué à 0 ; bandeau masqué sans photo - Source : line-photos.js:218 - Test : capture photos-ligne
- [x] Photo en attente : vignette marquée is-pending avec icône horloge (title « En attente d'envoi »), aria-label « Photo avant (en attente d'envoi) » - Source : line-photos.js:246 - Test : line-photos.tsx (horloge « En attente d'envoi »)
- [x] La vignette d'une photo en attente s'affiche hors ligne (data: URL locale) ; l'image pleine résolution via URL objet - Source : line-photos.js:90 - Test : line-photos-store.ts localPhoto
- [ ] Vignettes distantes chargées paresseusement (IntersectionObserver, marge 200 px, regroupement 60 ms) par URL signées en une requête groupée - Source : line-photos.js:135 - Test :
- [x] URL signées mises en cache 9 min (serveur : 10 min) ; hors ligne, vignettes non chargées et réessayées à la prochaine apparition - Source : line-photos.js:17 - Test : line-photos-store.ts URL_TTL_MS
- [x] À l'ouverture d'une lettre hors ligne, les photos en attente de cette lettre restent affichées même si la liste serveur échoue - Source : line-photos.js:73 - Test : line-photos-store.ts loadLv (file locale)
- [x] Le compteur de photos du tour (résumé replié) est rafraîchi à chaque rendu d'une ligne - Source : line-photos.js:271 - Test : tours.tsx (useLinePhotos + countForTour)
- [x] Une ligne avec photo n'est jamais remplacée par la reprise du dernier chargement - Source : line-photos.js:208 - Test : tours.tsx reprendre (linePhotos.photosOf)
- [x] Visionneuse plein écran : légende « <Avant|Après> · <n>/<total> » (+ « · en attente »), boutons précédent / suivant masqués aux extrémités - Source : line-photos.js:381 - Test : e2e photos.spec (« Avant · 1/1 »)
- [x] Visionneuse : balayage horizontal > 40 px pour changer de photo ; clavier Échap ferme, flèches gauche / droite naviguent - Source : line-photos.js:448 - Test : line-photos.tsx (touch 40 px, flèches, Échap)
- [x] Suppression d'une photo possible seulement si la lettre n'est pas signée ET (photo en attente OU auteur = utilisateur, e-mail insensible à la casse) - Source : line-photos.js:346 - Test : line-photos-store.test + e2e photos.spec « signée »
- [x] Suppression avec confirmation « Supprimer cette photo ? » ; échec : « Suppression impossible pour le moment. » ; la visionneuse se ferme quand il ne reste plus de photo - Source : line-photos.js:403 - Test : e2e photos.spec
- [x] Photo refusée définitivement : retirée de l'affichage et message « Photo non envoyée : <message|refusée> » - Source : line-photos.js:58 - Test : line-photos-store.ts onDrop
- [ ] Envoi d'une photo : image puis miniature dans le bucket privé (sans écrasement, cache 1 an), puis insertion de la ligne ; un doublon à chaque étape n'est pas une erreur - Source : supabase-client.js:615 - Test :
- [ ] Suppression de photo refusée par le serveur (aucune ligne supprimée, ex. lettre signée) : erreur « Suppression refusée. » code 42501 - Source : supabase-client.js:626 - Test :
- [x] Photos d'une lettre listées par date de prise croissante ; URL signées valables 10 min, demandées en une seule requête - Source : supabase-client.js:608 - Test : photo-queue.test sortPhotos

### Source : CHANGELOG / README / SPEC

- [x] Icône appareil photo sur chaque ligne : choix « Avant » / « Après » puis appareil photo ou galerie - Source : CHANGELOG beta.35 - Test : e2e photos.spec
- [x] Maximum 4 photos par type (Avant / Après) et par ligne - Source : CHANGELOG beta.35 - Test : e2e photos.spec
- [x] Filigrane incrusté sur bandeau semi-opaque : Avant/Après, n° de lettre, puis date/heure et GPS selon l'origine (ÉCART VOULU, Manu 05/12/2026 : prise = EXIF sinon navigateur ; import = EXIF seulement ; sans GPS = rien) - Source : CHANGELOG beta.35 / décision Manu - Test : exif.test « filigrane selon l'origine » (4 cas) + photos.spec
- [x] Image ramenée à 1600 px, JPEG qualité 0,8, EXIF d'origine supprimé (date, GPS, précision conservés en base) - Source : CHANGELOG beta.35 - Test : photo-watermark.ts
- [x] Vignettes sous la ligne (URL signées courtes, miniature dédiée, chargement paresseux) ; compteur sur l'icône - Source : CHANGELOG beta.35 - Test : line-photos.tsx PhotoStrip (loading lazy)
- [x] Visionneuse plein écran avec balayage entre photos - Source : CHANGELOG beta.35 - Test : line-photos.tsx
- [x] Suppression d'une photo par son auteur seulement - Source : CHANGELOG beta.35 - Test : line-photos-store.test
- [ ] Photo sur la ligne vide d'office utilisable tout de suite : la ligne (et au besoin lettre et tour) s'enregistre pour rattacher la photo - Source : CHANGELOG beta.37 - Test :
- [x] Photos jamais sur le PDF, dans le mail ni dans le récapitulatif de signature - Source : CHANGELOG beta.35 - Test : aucune photo dans signature-flow / PDF worker

## 20 Aujourd'hui - complétude (champs manquants)

### Source : app.js 1-3400 + index.html

- [ ] Bandeau « N élément(s) à compléter avant signature » (pluriel au-delà de 1) avec icône d'alerte, repliable (aria-expanded) - Source : app.js:2024 - Test :
- [x] Chaque élément manquant est un bouton qui fait défiler vers le champ, le met en évidence 1,1 s (lvc-flash) et y place le focus - Source : app.js:2001 - Test : today-page.tsx (liens vers les ancres, focus)
- [x] Champs manquants marqués en rouge (field-missing ou field-invalid) - Source : app.js:1988 - Test : e2e today.spec (aria-invalid + texte rouge)
- [ ] Bandeau caché sans lettre enregistrée, hors écran Aujourd'hui ou sans manque - Source : app.js:2019 - Test :
- [ ] Complétude recalculée (150 ms) à chaque change de l'écran et à toute modification de la liste des tours - Source : app.js:2043 - Test :
- [x] Complétude calculée sur l'état saisi (client, date, contact, destinataire, lieux, articles des lignes), pas sur la dernière version serveur - Source : app.js:1964 - Test : today-page.tsx (lvCompleteness sur le brouillon)
- [ ] Fiche rapide : champs obligatoires manquants en rouge avec message court sous le champ, sans jamais bloquer la fermeture - Source : app.js:1072 - Test :

### Source : app.js 3400-6673

- [ ] À l'ouverture d'une lettre existante, le calcul de complétude est relancé - Source : app.js:3897 - Test :

### Source : modules front/assets

- [x] Client manquant : « Client : à renseigner », ancre #f-client - Source : completeness.js:41 - Test : completeness.test + ids identiques
- [x] Date de transport vide : « Date : à renseigner », ancre #f-date - Source : completeness.js:46 - Test : completeness.test
- [x] Contact signataire absent : « Contact signataire : à renseigner », ancre #f-contact - Source : completeness.js:52 - Test : completeness.test
- [x] Contact signataire sans e-mail : « Contact signataire : e-mail manquant », ancre #f-contact - Source : completeness.js:54 - Test : completeness.test
- [x] Destinataire distinct (dest_identique = false) non choisi : « Destinataire : à renseigner », ancre #f-dest-client - Source : completeness.js:62 - Test : e2e today.spec « Destinataire : à renseigner »
- [x] Destinataire distinct sans adresse : « Destinataire : adresse manquante », ancre #f-dest-client - Source : completeness.js:66 - Test : completeness.test
- [x] Destinataire identique au client (par défaut, dest_identique différent de false) et client sans adresse : « Destinataire : adresse du client manquante », ancre #f-client - Source : completeness.js:72 - Test : completeness.test
- [x] Les tours (chargement, déchargement, marchandise) ne bloquent JAMAIS la signature, quel que soit leur nombre ou contenu - Source : completeness.js:76 - Test : completeness.test
- [ ] Champs obligatoires des fiches : client = Nom (raison_sociale) + Adresse ; contact = Nom + E-mail ; site = Nom + Adresse ; projet = Nom - Source : completeness.js:86 - Test :

### Source : CHANGELOG / README / SPEC

- [ ] Bandeau « N éléments à compléter avant signature » (accord singulier/pluriel) calculé par la complétude de la lettre - Source : CHANGELOG beta.21.1 - Test :
- [x] Aucun critère lié aux tours (nombre ou contenu) dans la complétude - Source : CHANGELOG beta.21.1 - Test : completeness.test
- [x] Projet n'entre pas dans la complétude (facultatif) ; contact avec e-mail requis pour signer - Source : CHANGELOG beta.30 / beta.23.2 - Test : completeness.test
- [x] Ligne vide d'office et tour vide ne font jamais apparaître de champ rouge - Source : CHANGELOG beta.37 - Test : tours.tsx (aucune marque)
- [x] « Signer » sur une lettre incomplète affiche le bandeau « à compléter » (même comportement que depuis la liste) - Source : CHANGELOG beta.33.1 - Test : e2e today.spec

## 21 Aujourd'hui - suppression / annulation / corbeille

### Source : app.js 1-3400 + index.html

- [x] Bouton corbeille de la lettre visible seulement si la lettre est enregistrée et non signée - Source : app.js:1785 - Test : today-page.tsx + e2e today.spec « signée »
- [ ] Brouillon sans numéro : feuille « Supprimer le brouillon », « Ce brouillon part à la corbeille. Vous pourrez le restaurer pendant 30 jours. », bouton « Mettre à la corbeille » - Source : index.html:970 - Test :
- [ ] Lettre numérotée : feuille « Annuler la lettre », texte numéro conservé, motif Doublon/Erreur/Autre (défaut Doublon), « Précision (facultatif) », bouton « Annuler la lettre » - Source : index.html:976 - Test :
- [ ] Après suppression : retour à « mes-lv » et pile d'annulation vidée ; échec : « Suppression impossible : <message> » - Source : app.js:1872 - Test :
- [ ] Feuille « Supprimer la sélection » : résumé, motif commun « Motif des annulations » seulement s'il y a des lettres numérotées, bouton « Supprimer » - Source : index.html:996 - Test :
- [x] Lettre signée jamais supprimable (bouton caché, refus serveur) - Source : app.js:1783 - Test : today-page.tsx (caché) + describeSelectionDeletion

### Source : app.js 3400-6673

- [x] Suppression groupée : un brouillon sans numéro (non signé) va à la corbeille, une lettre numérotée non signée et non annulée est annulée, une lettre signée est ignorée - Source : app.js:3815 - Test : lv-list-logic.test
- [x] Résumé de suppression groupée : « N brouillon(s) → corbeille », « N lettre(s) → annulée(s) », suffixe « (N lettre(s) signée(s) non modifiée(s)) » - Source : app.js:3820 - Test : lv-list-logic.test
- [x] Si rien n'est supprimable, le résumé affiche « Aucune lettre supprimable dans la sélection. » et le bouton de confirmation est désactivé - Source : app.js:3822, app.js:3840 - Test : lv-list-logic.test
- [x] Le bloc motif d'annulation n'apparaît que si au moins une lettre sera annulée ; la catégorie par défaut est « doublon » - Source : app.js:3837 - Test : e2e mes-lv.spec « annulation avec motif »
- [x] La feuille de suppression groupée sert aussi pour une seule lettre via le glissement « Corbeille » - Source : app.js:3827 - Test : e2e mes-lv.spec « glisser »
- [x] Après suppression groupée : feuille fermée, sélection vidée, liste rechargée, alerte bilan « N brouillon(s) mis à la corbeille, N lettre(s) annulée(s), N lettre(s) signée(s) non modifiée(s). » ou « Rien à supprimer. » - Source : app.js:3857 - Test : e2e mes-lv.spec
- [x] Échec de suppression groupée : alerte « Suppression impossible : <message> » - Source : app.js:3866 - Test : mes-lv-page.tsx (toast métier)
- [x] Case « afficher la corbeille » recharge la liste de Mes lettres - Source : app.js:6047 - Test : e2e mes-lv.spec « filtres »
- [x] Barre de sélection : bouton corbeille groupée et bouton PDF ; feuille de suppression groupée fermable par bouton ou clic sur le fond - Source : app.js:6019 - Test : e2e mes-lv.spec « sélection »
- [ ] Bouton supprimer de la lettre ouverte ouvre une feuille avec deux confirmations distinctes : suppression du brouillon ou annulation (lettre numérotée) ; fermeture par bouton ou fond - Source : app.js:6037 - Test :

### Source : CHANGELOG / README / SPEC

- [x] Brouillon sans numéro -> corbeille, restaurable 30 jours - Source : CHANGELOG beta.15 - Test : e2e mes-lv.spec « supprimer un brouillon »
- [x] Lettre numérotée non signée -> statut « Annulée » avec motif court (Doublon / Erreur / Autre + précision), numéro conservé, masquée des listes - Source : CHANGELOG beta.15 - Test : e2e mes-lv.spec « annulation »
- [x] Lettre signée jamais supprimable (bouton caché, refus serveur) - Source : CHANGELOG beta.15 - Test : today-page.tsx (caché) + describeSelectionDeletion
- [ ] Le chauffeur ne supprime que ses propres lettres non signées - Source : CHANGELOG beta.15 - Test :
- [x] Corbeille groupée : à chaque lettre cochée la règle ci-dessus (motif commun pour les numérotées, signées ignorées), avec récapitulatif avant confirmation - Source : CHANGELOG beta.21 - Test : lv-list-logic.test
- [ ] Brouillons en corbeille depuis plus de 30 jours purgés physiquement (jamais une lettre numérotée ou signée) - Source : CHANGELOG beta.21 - Test :

## 22 Aujourd'hui - PDF

### Source : app.js 1-3400 + index.html

- [x] Export PDF sans lettre enregistrée : alerte « Enregistrez d'abord la lettre de voiture (aucun numéro). » - Source : app.js:3041 - Test : lv-pdf.ts (message métier)
- [x] Nom de fichier « lettre-de-voiture-<numéro ou id>.pdf » - Source : app.js:3045 - Test : lv-pdf.ts + e2e mes-lv.spec « PDF »
- [x] En ligne : PDF généré par le worker et mis en cache local si la lettre est éligible (shouldCachePdf) - Source : app.js:3048 - Test : lv-pdf.ts (shouldCachePdf)
- [x] Hors ligne ou échec : PDF du cache local avec mention de la date de génération - Source : app.js:3058 - Test : lv-pdf.ts (formatGeneratedAt)
- [x] Aucun PDF disponible : « PDF indisponible hors ligne (aucune version en cache pour cette lettre). » - Source : app.js:3066 - Test : lv-pdf.ts
- [ ] Visionneuse PDF intégrée plein écran (jamais de nouvel onglet), titre sans .pdf, « Chargement du PDF… », croix « Fermer l'aperçu », bouton « Télécharger » - Source : app.js:3075 - Test :
- [ ] pdf.js chargé à la première ouverture ; échec : « Aperçu indisponible. Utilisez « Télécharger ». » - Source : app.js:3086 - Test :
- [x] « Télécharger » utilise le partage natif (Web Share fichiers) ; annulation silencieuse ; sinon téléchargement direct puis alerte « PDF <date de génération>. » si issu du cache - Source : app.js:3016 - Test : lv-pdf.ts sharePdf
- [x] PDF hors ligne régénéré 2,5 s après chaque modification (chauffeur, lettre non signée, en ligne), en silence - Source : app.js:3109 - Test : pdf-refresh.test « régénération programmée »
- [x] Cache PDF purgé à la déconnexion - Source : app.js:199 - Test : lv-pdf.ts onLogout(pdfCache.purge)

### Source : app.js 3400-6673

- [x] Bouton PDF de l'écran lettre exporte la lettre ouverte - Source : app.js:5953 - Test : today-page.tsx
- [x] Visionneuse PDF intégrée avec boutons Fermer et Télécharger - Source : app.js:6031 - Test : e2e mes-lv.spec « PDF : visionneuse intégrée »

### Source : modules front/assets

- [x] Un PDF hors ligne est entretenu uniquement pour les lettres NON signées dont chauffeur_id est le chauffeur connecté - Source : pdf-cache.js:18 - Test : pdf-cache.test shouldCachePdf
- [x] Clé de cache PDF hors ligne : « lv-pdf-<id> », valeur { blob, generatedAt, lvId } - Source : pdf-cache.js:11 - Test : pdf-cache.test
- [x] Le PDF en cache affiche « généré le JJ/MM à HH:MM » (zéros de tête) - Source : pdf-cache.js:29 - Test : pdf-cache.test
- [x] Le cache PDF (toutes les clés « lv-pdf-* ») est purgé à la déconnexion - Source : pdf-cache.js:50 - Test : lv-pdf.ts onLogout + pdf-cache.test purge
- [ ] Le PDF s'affiche dans une visionneuse plein écran intégrée (pdf.js local, worker local, aucun CDN), pas dans un nouvel onglet - Source : pdf-viewer.js:1 - Test :
- [ ] Pendant le chargement de la visionneuse : « Chargement du PDF… » ; en cas d'échec : « Aperçu indisponible. Utilisez « Télécharger ». » - Source : pdf-viewer.js:25 - Test :
- [ ] La visionneuse empile toutes les pages ajustées à la largeur, densité de pixels plafonnée à 2 ; un nouveau rendu annule le rendu précédent en cours - Source : pdf-viewer.js:24 - Test :
- [ ] La visionneuse propose un bouton « Télécharger » et une croix de fermeture - Source : pdf-viewer.js:9 - Test :
- [ ] PDF officiel généré par le worker (POST /worker/lv/<id>/pdf) avec le jeton de session ; erreur « bon-worker <statut> - <détail> » - Source : supabase-client.js:761 - Test :
- [ ] Hors ligne, le PDF en cache d'une lettre non signée du chauffeur reste consultable, avec sa date de génération - Source : pdf-cache.js:5 - Test :

### Source : CHANGELOG / README / SPEC

- [ ] Le PDF s'ouvre dans l'appli en plein écran (pdf.js embarqué localement), bouton « Télécharger » en bas et croix pour fermer ; utilisé par la liste, le glissement et l'icône PDF de la lettre - Source : CHANGELOG beta.21 - Test :
- [x] Hors ligne : le PDF de chaque lettre non signée du chauffeur est régénéré (debounce) après modification et mis en cache IndexedDB ; sans réseau, le PDF en cache s'affiche avec « généré le JJ/MM à HH:MM » ; cache purgé à la déconnexion - Source : CHANGELOG beta.8 - Test : pdf-refresh.test + today-page (subscribeSync)
- [ ] PDF sans aucun badge / filigrane de statut (plus de « Non signée ») - Source : CHANGELOG beta.12 - Test :
- [ ] PDF : un tour avec retour s'affiche en deux transports « Aller » A → B puis « Retour » B → A ; sans retour, rendu identique - Source : CHANGELOG beta.38 - Test :
- [ ] PDF : ligne « Projet(s) : A, B » en en-tête seulement si des projets existent ; « Heures » seulement si au moins un créneau ; Prestations masquées si vides - Source : CHANGELOG beta.31.1 / beta.23 - Test :
- [ ] PDF : quantités au format français sans zéros inutiles (« 12 t », « 3,5 t », « 1 jour »), jamais « 12.000 » - Source : CHANGELOG beta.23 - Test :
- [ ] PDF : adresse KERLAM « 2 rue des Plantes, 77410 Villevaudé » (aucune occurrence « Victor Drouet » / « Marguerites ») - Source : CHANGELOG beta.11 - Test :
- [ ] PDF : nom du signataire (contact choisi) imprimé en dur, un seul champ SIGNATURE par lettre - Source : CHANGELOG beta.29 - Test :
- [ ] PDF rafraîchi en arrière-plan ~20 s après la dernière modification d'une lettre non signée - Source : CHANGELOG beta.31 - Test :

## 23 Aujourd'hui - autosave et saisie (clavier, focus, combobox, infobulles)

### Source : app.js 1-3400 + index.html

- [x] Autosave des champs 600 ms après la dernière saisie (input/change), indicateur « Envoi en cours » puis « Enregistré » ou « Hors ligne » - Source : app.js:400 - Test : today-page.tsx (créneaux 600 ms ; champs choisis enregistrés au changement) + badge synchro
- [x] Champ vidé enregistré comme null - Source : app.js:431 - Test : today-page.tsx (toId("") -> null)
- [ ] Bouton « Annuler » (titre « Annuler (Ctrl+Z) ») visible seulement après une modification et caché si la pile est vide - Source : app.js:478 - Test :
- [ ] Annulation d'un champ texte/select : restaure la valeur d'avant le focus, au blur seulement si la valeur a changé - Source : app.js:435 - Test :
- [ ] Création/suppression de tour, ligne, prestation, retour : annulation serveur (lv_undo) puis rechargement des tours - Source : app.js:493 - Test :
- [ ] Ctrl/Cmd+Z pilote la pile d'annulation (undo natif du champ désactivé) - Source : app.js:23 - Test :
- [ ] Pile d'annulation remise à zéro en quittant le formulaire - Source : app.js:474 - Test :
- [x] Fiche rapide plein écran sans bouton « Enregistrer » : créée à la première saisie du champ principal, chaque champ enregistré 450 ms après saisie, statut « Enregistrement… » / « Enregistré » / « Non enregistré » - Source : app.js:1043 - Test : quick-create.tsx
- [x] Fiche rapide : titre « Nouveau <type> » ou « Modifier le <type> » - Source : app.js:1160 - Test : quick-create.tsx (« Nouvel article »)
- [x] Fiche rapide préremplie avec le texte tapé : enregistrée d'emblée - Source : app.js:1207 - Test : quick-create.tsx + e2e today-complements.spec
- [x] Fermer la fiche rapide attend la fin des enregistrements, sans dialogue « Abandonner ? » ; le combobox sélectionne la fiche créée - Source : app.js:1220 - Test : quick-create.tsx close() + e2e (client choisi)
- [x] Enregistrements de fiche rapide sérialisés (jamais deux en parallèle) - Source : app.js:1125 - Test : quick-create.tsx (chaîne de promesses)
- [ ] Fiche rapide et feuilles plein écran collées au visualViewport (au-dessus du clavier iOS) avec verrou de défilement et restauration - Source : app.js:1252 - Test :
- [ ] Au focus d'un champ de la lettre, défilement pour le placer en haut de la zone visible si l'écart dépasse 24 px - Source : app.js:1302 - Test :
- [ ] Dans la fiche rapide, le champ focalisé est ramené en vue après 120 ms - Source : app.js:1200 - Test :
- [ ] Fermeture du clavier : tap hors élément interactif -> blur - Source : app.js:2197 - Test :
- [ ] Fermeture du clavier : défilement tactile de plus de 10 px -> blur, sauf dans une liste de combobox ou de feuille - Source : app.js:2214 - Test :
- [x] Entrée sur un champ d'une ligne -> blur ; enterkeyhint « done » posé au focus - Source : app.js:2187 - Test : tours.tsx (quantité)
- [x] Options des comboboxes rafraîchies après chaque rechargement des listes, valeur courante conservée - Source : app.js:830 - Test : TanStack Query (invalidation après création)
- [x] Infobulles d'aide sur les libellés data-tt (date, camion, client, adresse_etablissement, projet, contact, destinataire, heures, prestations, tours, site_chargement, site_dechargement, qc_siren, qc_contact_email, retour_charge) - Source : index.html:285 - Test : today-page.tsx (HELP, textes de front/)

### Source : app.js 3400-6673

- [ ] Changer d'écran réinitialise la pile d'annulation (undo) - Source : app.js:5912 - Test :
- [ ] Bouton Annuler (undo) et raccourci Ctrl/Cmd+Z annulent la dernière modification ; Ctrl/Cmd+Maj+Z ne fait rien (pas de « refaire ») - Source : app.js:6069 - Test :
- [ ] Le champ actif est ramené dans la zone visible (au-dessus du clavier) - Source : app.js:6157 - Test :
- [x] Infobulles ⓘ initialisées sur le formulaire au démarrage (et rappelées pour les parties dynamiques) - Source : app.js:6628 - Test : InfoPopover (composant)
- [ ] Barres d'actions conscientes du clavier virtuel et fermeture du clavier gérées au démarrage - Source : app.js:6630 - Test :

### Source : modules front/assets

- [ ] Pile d'annulation : bouton « Annuler » visible UNIQUEMENT si la pile n'est pas vide ; pas de « Refaire » - Source : undo-stack.js:4 - Test :
- [ ] La pile d'annulation est vidée (reset) quand on quitte le formulaire (changement d'écran / d'onglet) - Source : undo-stack.js:6 - Test :
- [ ] Annuler dépile et exécute la DERNIÈRE action (LIFO), éventuellement asynchrone ; sur pile vide renvoie faux sans erreur - Source : undo-stack.js:32 - Test :
- [x] Infobulles « i » : icône bouton à droite du libellé (aria-label « Aide : <libellé> », aria-expanded) ; la bulle (role tooltip, aria-describedby) s'insère EN FLUX sous le libellé sans masquer le champ - Source : tooltips.js:126 - Test : e2e today-complements.spec « aide ⓘ »
- [x] Une seule infobulle ouverte à la fois ; toucher l'icône bascule, toucher ailleurs ferme, Échap ferme et rend le focus à l'icône - Source : tooltips.js:85 - Test : Popover shadcn (fermeture au toucher ailleurs / Échap)
- [x] Textes d'aide : date « Jour du transport. » ; camion « Véhicule utilisé pour ce transport. » ; client « Donneur d'ordre : celui qui commande le transport. » ; projet « Facultatif : chantier ou affaire du client. » ; contact « Signe les lettres de voiture. » - Source : tooltips.js:22 - Test : help-texts.ts (copie de TOOLTIPS)
- [x] Textes d'aide : destinataire « Qui reçoit la marchandise. Son adresse figure obligatoirement sur la lettre. » ; adresse_etablissement « Établissement du client pour cette lettre. » ; heures « Heures de travail du chauffeur sur ce transport. » ; prestations « Ce qui est facturé (régie, heures supplémentaires, astreinte). N'apparaît sur la lettre que si c'est rempli. » - Source : tooltips.js:27 - Test : help-texts.ts
- [x] Textes d'aide des tours : tours « Trajets de la journée : chaque tour relie un lieu de chargement à un lieu de déchargement. » ; chargement « Lieu où le chauffeur charge la marchandise. » ; déchargement « Lieu où le chauffeur livre la marchandise. » ; retour chargé « Le camion repart chargé du lieu de déchargement vers le lieu de départ. Ex. : gravats chantier → Veolia, puis sable Veolia → chantier. » - Source : tooltips.js:33 - Test : help-texts.ts (tours, retour)
- [ ] Textes d'aide des lignes (repris en aria-label des champs compacts) : article « Marchandise transportée sur ce tour. », quantité « Quantité transportée pour cet article. », unité « Unité de la quantité (tonne, m³, unité, big bag). » ; prestation, quantité, unité, matériel de prestation - Source : tooltips.js:40 - Test :
- [x] Fiches rapides : aides alias « Autre nom pour retrouver la société en recherche. », SIREN « Numéro d'identification de l'entreprise (9 chiffres). », e-mail contact « Obligatoire : sert à envoyer la lettre de voiture à signer. » - Source : tooltips.js:51 - Test : help-texts.ts
- [x] Combobox de recherche : la liste s'ouvre sous le champ au focus / clic / frappe et filtre en direct, insensible à la casse ET aux accents, sur le libellé OU l'alias (data-alias) - Source : combobox.js:53 - Test : Combobox @fluid
- [ ] La portion trouvée est surlignée (mark) dans le libellé ; une correspondance uniquement via l'alias ne surligne rien - Source : combobox.js:84 - Test :
- [x] Champ vide : les récents d'abord (dans l'ordre d'usage), puis le reste par ordre alphabétique français ; avec texte : tri alphabétique français - Source : combobox.js:63 - Test : recents.test + e2e « récents »
- [x] Récents stockés en localStorage sous « bon_recents_<entité>_<id chauffeur|anon> », 5 maximum, le plus récent en tête, sans doublon ; erreur de stockage ignorée - Source : combobox.js:102 - Test : recents.test (STORAGE.local.recentsPrefix)
- [x] Dernière ligne « + Créer « <texte> » » (ou « + Créer <libellé> », défaut « une fiche », champ vide) toujours proposée si la création est possible, masquée si le texte égale EXACTEMENT (normalisé) une fiche existante - Source : combobox.js:296 - Test : e2e today-complements.spec
- [x] Liste sans aucune ligne : « Aucun résultat » - Source : combobox.js:322 - Test : entity-combobox.tsx
- [x] Placeholder par défaut « Choisir ou taper… » ; croix « Vider » visible si une valeur est choisie ; crayon « Modifier la fiche » visible si une valeur est choisie et éditable - Source : combobox.js:197 - Test : entity-combobox.tsx (clearable, menu « Modifier la fiche »)
- [ ] Le combobox pilote un select natif caché (source de vérité) : choisir écrit sa valeur et déclenche « change » (autosave), puis mémorise le récent - Source : combobox.js:365 - Test :
- [x] « + Créer » ferme la liste AVANT d'ouvrir la fiche rapide ; la fiche créée est ajoutée aux options et sélectionnée ; annulation ou erreur = liste fermée sans changement - Source : combobox.js:373 - Test : Combobox @fluid onCreate + quick-create-host
- [x] Clavier du combobox : flèche bas ouvre / descend, flèche haut monte, Entrée choisit l'option active (ou crée), Échap ferme - Source : combobox.js:399 - Test : Combobox @fluid (motif APG)
- [x] Fermer la liste sans choisir rétablit le libellé de la valeur courante ; un toucher hors du combobox ferme la liste - Source : combobox.js:362 - Test : Combobox @fluid
- [ ] « Vider » remet la valeur à vide (avec change), redonne le focus et rouvre la liste - Source : combobox.js:425 - Test :
- [ ] À l'ouverture, le champ défile au centre de l'écran pour rester visible au-dessus du clavier iOS ; police >= 16 px (pas de zoom iOS) - Source : combobox.js:347 - Test :

### Source : CHANGELOG / README / SPEC

- [x] Aucun bouton « Enregistrer » : chaque champ s'enregistre automatiquement (debounce 600 ms) - Source : SPEC.md:260 / front/README.md:47 - Test : e2e today.spec (« Enregistré »)
- [ ] L'enregistrement se déclenche au blur (aucune saisie perdue à la fermeture du clavier) - Source : CHANGELOG beta.22.6 - Test :
- [x] Comboboxes (Client, Projet, Contact, Camion, Destinataire, sites, articles, prestations, matériel) : liste juste sous le champ, filtrage en direct insensible casse ET accents, sur nom ET alias ; portion trouvée surlignée - Source : CHANGELOG beta.17 - Test : entity-combobox.tsx (client, contact, camion, destinataire) ; articles / prestations / matériel en sélecteurs natifs
- [x] Combobox champ vide au focus : récents d'abord (mémorisés sur l'appareil, par chauffeur) puis le reste par ordre alphabétique - Source : CHANGELOG beta.17 - Test : e2e « récents »
- [x] Dernière ligne « + Créer "texte" » ouvrant la fiche rapide ; croix pour vider, crayon pour modifier la fiche choisie - Source : CHANGELOG beta.17 - Test : e2e today-complements.spec
- [x] Fiche rapide en feuille du bas par-dessus le formulaire ; après enregistrement l'élément est sélectionné automatiquement - Source : CHANGELOG beta.17 - Test : Sheet (Drawer mobile) + capture fiche-rapide-client
- [x] Placeholder gris « Choisir ou taper… » ; fermeture au tap extérieur ; ARIA combobox / listbox - Source : CHANGELOG beta.17 - Test : Combobox @fluid
- [ ] Texte long fondu vers la couleur de fond juste avant la flèche (pas d'ellipse), clair et sombre ; s'applique aux placeholders et aux sites des tours - Source : CHANGELOG beta.22.4 - Test :
- [ ] Infobulle ⓘ affichée sous le champ (ligne pleine largeur), flottante, ne masque ni ne décale le champ - Source : CHANGELOG beta.22.2 / beta.22.3 - Test :
- [x] Champs de saisie en font-size 16 px (pas de zoom iOS) - Source : CHANGELOG beta.17 - Test : e2e today-complements.spec « 16 px »
- [ ] Fermer le clavier : tap hors du champ (sans autre action), défilement tactile volontaire > ~10 px (scroll programmatique et liste de combobox ignorés), touche « Terminé » (enterkeyhint="done", Entrée sort du champ) - Source : CHANGELOG beta.22.6 - Test :
- [x] Dans la recherche d'une feuille, Entrée sélectionne l'unique résultat s'il n'y en a qu'un, sinon ferme le clavier - Source : CHANGELOG beta.22.6 - Test : lieu-sheet.tsx (Entrée ferme le clavier)
- [ ] Au focus d'un champ de la lettre, il est amené au-dessus du clavier (visualViewport) ; meta viewport interactive-widget=resizes-content - Source : CHANGELOG beta.29.1 - Test :
- [x] Champs date / heure / nombre : largeur 100 %, appearance:none, min-width:0 (pas de débordement iPhone) - Source : CHANGELOG beta.11 - Test : nativeControlClass (w-full min-w-0)

## 24 Signature

### Source : app.js 1-3400 + index.html

- [x] Bouton « Signer cette lettre de voiture » visible si la lettre est enregistrée et non signée - Source : app.js:1794 - Test : today-page.tsx (barre « Signer ») + e2e today.spec
- [x] Signer avec manques : pas de signature, bandeau de complétude affiché et centré - Source : app.js:1808 - Test : e2e today.spec « signer avec des champs manquants »
- [x] Signer une lettre complète : la sélection devient cette lettre et la feuille « Signer » s'ouvre - Source : app.js:1816 - Test : today-page.tsx sign() -> startSignature([lv])
- [x] Signature déjà en cours : feuille « Signature déjà en cours » au lieu du choix - Source : app.js:1806 - Test : signature-flow.tsx (setProgress)
- [x] Messages : « Cette lettre est en attente de signature du client (par mail). » ou « La signature de cette lettre est en cours d'enregistrement. » ; « Renvoyer le lien » seulement en mode mail - Source : app.js:1829 - Test : signature-flow.tsx
- [x] Feuille « Signature déjà en cours » : « Renvoyer le lien », « Annuler et recommencer » (rouge), « Fermer » - Source : index.html:889 - Test : signature-flow.tsx
- [ ] Actions inline sur une lettre en signature : « Renvoyer le lien » (mail) et « Annuler et recommencer » (enregistrement) ou « Annuler la signature » (mail) - Source : app.js:3214 - Test :
- [ ] Annulation d'une signature : confirmation « <libellé> ? » ; refus silencieux ; erreur en alerte ; succès -> rechargement - Source : app.js:3200 - Test :
- [ ] Feuille « Signer » : onglets « En présentiel » (défaut) / « Par mail », message, groupes par signataire, bouton « Signer sur ce téléphone » - Source : index.html:905 - Test :
- [ ] Signature sur place au doigt dans l'appli : retour « Fermer sans signer », signataire, récap repliable, « En signant, vous acceptez les lettres de voiture ci-dessus. », « Signez ici », « Effacer », « Valider la signature » - Source : index.html:924 - Test :
- [x] Indicateurs « Préparation du document… » et « Signature enregistrée, finalisation… » - Source : index.html:945 - Test : signature-flow.tsx (busy preparing / finalizing)

### Source : app.js 3400-6673

- [x] Le bouton « Signer (N) » ouvre une feuille de choix qui regroupe la sélection PAR SIGNATAIRE (contact signataire de chaque lettre) - Source : app.js:3416 - Test : e2e signature.spec + signature-group.test
- [x] À l'ouverture du choix de signature, le mode par défaut est « sur place » (présentiel) - Source : app.js:3422 - Test : e2e signature.spec « sur place »
- [x] Mode présentiel : message « Choisissez UN signataire : signature sur ce téléphone. » et sélection par bouton radio (un seul signataire) - Source : app.js:3455 - Test : e2e signature.spec
- [x] Mode par mail : message « Choisissez un ou plusieurs signataires : un envoi par signataire. » et sélection par cases à cocher - Source : app.js:3457 - Test : e2e signature.spec « par mail »
- [x] Chaque ligne signataire affiche le nom, l'e-mail et le nombre de lettres (« N lettre(s) ») - Source : app.js:3474 - Test : capture signature-choix
- [x] Un signataire sans e-mail affiche « e-mail manquant » en avertissement et sa ligne est désactivée (non sélectionnable) - Source : app.js:3470 - Test : signature-flow.tsx (désactivé, « E-mail manquant »)
- [x] Les lettres sans contact signataire sont signalées par « N lettre(s) sans contact signataire : ne partira pas. » - Source : app.js:3486 - Test : signature-flow.tsx
- [x] Le bouton de confirmation affiche « Signer sur ce téléphone » en présentiel et « Envoyer par mail » en mode mail - Source : app.js:3490 - Test : e2e signature.spec
- [ ] En présentiel, la sélection d'un signataire préchauffe le cache PDF en arrière-plan (une seule fois par signataire ; échec = nouvelle tentative possible), sans créer de document ni envoyer de mail - Source : app.js:3437 - Test :
- [x] Fermer la feuille de choix (bouton fermer ou fond) ne fait que la masquer, rien à annuler côté serveur - Source : app.js:3500 - Test : signature-flow.tsx
- [x] Confirmer sans sélection valide affiche une alerte avec la raison renvoyée par le plan de lots (signatureBatches) - Source : app.js:3511 - Test : signature-flow.tsx (toast raison signatureBatches)
- [x] Présentiel : la confirmation ouvre le cadre de signature au doigt de l'appli, aucun document n'est créé avant validation du dessin - Source : app.js:3516 - Test : e2e signature.spec
- [x] Par mail : un envoi par signataire ; chaque lot réussi retire ses lettres de la sélection - Source : app.js:3531 - Test : e2e signature.spec « par mail »
- [x] Par mail : une erreur 409 affiche le message serveur (préfixe « bon-worker 409 - » retiré) ou « Lettre déjà signée. » puis recharge Mes lettres - Source : app.js:3538 - Test : signature-flow.tsx (« Lettre déjà signée. »)
- [x] Par mail : autre échec, alerte « Échec de l'envoi à <email> : <message> » et on continue avec les lots suivants - Source : app.js:3542 - Test : signature-flow.tsx (toast métier, on continue)
- [x] Par mail : bilan « N lot(s) envoyé(s) : email (N lettres) · ... . » après rechargement de la liste - Source : app.js:3549 - Test : e2e signature.spec « lot envoyé »
- [x] Le cadre de signature affiche « Signataire : <nom> » quand le nom du signataire est connu - Source : app.js:3697 - Test : capture signature-cadre
- [ ] Le cadre de signature est un canevas haute résolution (devicePixelRatio plafonné à 3), trait de 2.6 px, bouts arrondis, jamais de pointillés - Source : app.js:3576 - Test :
- [x] À l'écran l'encre suit la couleur du thème (variable CSS --text, défaut #111) - Source : app.js:3568 - Test : capture signature-cadre (encre claire en sombre)
- [x] Le tracé est lissé en continu (courbes quadratiques entre milieux) ; un simple toucher dessine un point rond - Source : app.js:3595 - Test : signature_pad (courbes de Bézier)
- [ ] Les tracés sont mémorisés et redessinés après redimensionnement du cadre - Source : app.js:3585 - Test :
- [x] Le premier trait masque le texte indicatif du cadre (placeholder) ; « Effacer » vide les tracés et réaffiche le placeholder - Source : app.js:3627, app.js:3683 - Test : signature-flow.tsx (« Signez ici »)
- [ ] Export de la signature : PNG NOIR sur fond transparent, recadré sur le dessin avec marge 28, largeur 1200, ratio 2:1 exact centré, épaisseur max(4, 2.6 × échelle), indépendant du thème - Source : app.js:3668 - Test :
- [x] Le cadre de signature affiche un récapitulatif de chaque lettre, TOUT DÉPLIÉ et non repliable, une lettre sous l'autre - Source : app.js:3712 - Test : signature.spec « récapitulatif détaillé par lettre avant signature »
- [x] Récapitulatif : « Chargement du récapitulatif… » pendant le chargement, « Récapitulatif indisponible. » en cas d'échec global ; un échec individuel affiche une carte vide - Source : app.js:3715 - Test : recap-cards.tsx RecapCards (états loading / error / carte vide)
- [x] Carte de récap : titre « <numéro ou #id> - <date> », lignes Client, Destinataire, Projet/Projets (pluriel si virgule), Heures, Prestation (libellé - matériel · quantité unité) - Source : app.js:3735 - Test : signature.spec « récapitulatif détaillé par lettre avant signature »
- [x] Carte de récap : chaque tour affiche « chargement → déchargement » (nom · adresse, « - » si vide), le sens « Aller »/« Retour » discret, puis les marchandises « nom · quantité unité » - Source : app.js:3749 - Test : recap-cards.tsx RecapCard + capture signature-cadre
- [x] Carte de récap sans détail : « Aucun détail. » ; chaque carte a un bouton « Voir le PDF » - Source : app.js:3761 - Test : signature.spec « récapitulatif détaillé… » (Voir le PDF)
- [x] Valider sans avoir signé affiche « Merci de signer dans le cadre avant de valider. » - Source : app.js:3792 - Test : e2e signature.spec
- [x] Pendant l'enregistrement de la signature un indicateur « préparation » est affiché ; en cas d'échec alerte « Signature non enregistrée : <message> » et le cadre reste ouvert - Source : app.js:3796 - Test : signature-flow.tsx (Valider en chargement, « Signature enregistrée, finalisation… », cadre conservé si échec)
- [x] Signature réussie : lettres retirées de la sélection, cadre fermé, toast « Signature enregistrée. », rechargement de Mes lettres - Source : app.js:3805 - Test : e2e signature.spec
- [x] Bouton « Signer » sur l'écran lettre (signerCurrentLv) en plus du bouton de la liste - Source : app.js:5966 - Test : today-page.tsx
- [ ] Feuille « signature déjà en cours » : fermeture par bouton fermer, bouton annuler ou clic sur le fond - Source : app.js:5968 - Test :
- [x] « Renvoyer le lien » : renvoie le lien de signature, toast « Lien renvoyé au client. », ferme la feuille et recharge la lettre du jour ; erreur = alerte du message - Source : app.js:5974 - Test : signature-flow.tsx
- [x] « Recommencer » : confirmation « Annuler la signature en cours et recommencer ? », annule la signature, recharge, sélectionne uniquement cette lettre et rouvre le choix de signataire - Source : app.js:5979 - Test : signature-flow.tsx
- [x] Cadre de signature : bouton retour (ferme sans signer), « Effacer », « Valider » - Source : app.js:5993 - Test : signature-flow.tsx
- [x] Clic sur le fond de la feuille de choix de signataire = fermeture sans signer - Source : app.js:6000 - Test : Sheet (Drawer/Dialog)

### Source : modules front/assets

- [x] L'export de la signature recadre le tracé sur sa boîte englobante avec une marge de 24 px, puis le centre dans un canevas de 1200 x 600 px (ratio 2:1 exact, mise à l'échelle « contain ») - Source : signature-pad.js:29 - Test : signature-pad.test + exportSignaturePng
- [x] La signature exportée est tracée en NOIR quel que soit le thème ; le rendu à l'écran garde la couleur du thème - Source : signature-pad.js:2 - Test : exportSignaturePng (#000000)
- [x] Un tracé vide (aucun point) donne une boîte englobante nulle et un export à l'échelle 1 sans recadrage - Source : signature-pad.js:18 - Test : signature-pad.test
- [x] Les lettres sélectionnées pour signature sont regroupées PAR contact signataire (une sélection multi-signataires n'est plus bloquée) - Source : signature-group.js:23 - Test : signature-group.test
- [x] Un groupe de signataire sans nom de contact s'affiche « Contact » ; une lettre sans numéro est listée « #<id> » - Source : signature-group.js:35 - Test : signature-group.test
- [x] Les lettres sans contact signataire (contact_id nul) sont listées à part (sansContact) et ne partent pas en signature - Source : signature-group.js:26 - Test : signature-group.test
- [x] Un e-mail de signataire est valide seulement s'il contient « @ » - Source : signature-group.js:13 - Test : signature-group.test
- [x] Aucun signataire coché : refus avec « Choisissez au moins un signataire. » - Source : signature-group.js:62 - Test : signature-group.test
- [x] Signataire coché sans e-mail (sur place comme par mail) : refus avec « Signataire sans e-mail : <noms séparés par , >. Renseignez-le d'abord. » - Source : signature-group.js:69 - Test : signature-group.test
- [x] Mode « sur_place » (présentiel) avec plus d'un signataire coché : refus avec « En présentiel, un seul signataire à la fois. » - Source : signature-group.js:73 - Test : signature-group.test
- [x] Mode « par_mail » : un lot (contactId, email, lvIds) est créé par signataire coché, plusieurs lots possibles - Source : signature-group.js:77 - Test : signature-group.test
- [x] Signature sur place : envoi des lettres et de l'image PNG de signature au worker (/signature/sur-place) ; par mail : /signature/par-mail ; annuler : /signature/cancel ; renvoyer : /signature/resend ; préchauffage : /signature/warm - Source : supabase-client.js:733 - Test : signature-flow.tsx (workerSignatureSurPlace / ParMail)

### Source : CHANGELOG / README / SPEC

- [ ] Bouton « Signer » (orange, texte anthracite) en bas de l'écran d'une lettre non signée, au-dessus de la barre d'onglets ; masqué sur une lettre signée - Source : CHANGELOG beta.33.1 / beta.33.6 - Test :
- [ ] Signature déjà en cours : « Signer » ouvre la feuille « Signature déjà en cours » (« Annuler et recommencer » / « Renvoyer le lien »), jamais de blocage 409 - Source : CHANGELOG beta.33.1 / beta.33 - Test :
- [ ] Feuille « Signer » (titre sans compteur) regroupant les lettres PAR signataire (nom, e-mail, nombre de lettres) - Source : CHANGELOG beta.23.2 / beta.24 - Test :
- [ ] Mode « Sur place (sur ce téléphone) » = un seul signataire (radio) ; mode « Par mail » = plusieurs signataires, un lot par signataire (icônes Lucide pen-line / mail) - Source : CHANGELOG beta.23.2 / beta.10 - Test :
- [ ] Une lettre sans contact ou dont le contact n'a pas d'e-mail est signalée et ne part pas - Source : CHANGELOG beta.23.2 - Test :
- [ ] La feuille n'envoie QUE les lettres du signataire choisi - Source : CHANGELOG beta.25 - Test :
- [ ] Choisir un signataire préchauffe seulement le cache PDF ; aucun document de signature créé par anticipation ; spinner seulement si attente > 300 ms - Source : CHANGELOG beta.25 - Test :
- [ ] Sur place : feuille plein écran dans l'appli (pas d'iframe Documenso) : récap, nom du signataire, grand cadre de signature au doigt haute résolution avec « Effacer » - Source : CHANGELOG beta.33 - Test :
- [x] Récap vérifiable AVANT le cadre : pour chaque lettre numéro, date, client, destinataire, projets, heures, prestations, chaque tour (chargement → livraison + marchandises, Aller / Retour) - Source : CHANGELOG beta.33.1 / beta.38 - Test : signature.spec « récapitulatif détaillé par lettre avant signature »
- [x] Plusieurs lettres dans le récap : cartes repliables, la première ouverte ; bouton « Voir le PDF » par lettre - Source : CHANGELOG beta.33.1 - Test : remplacé par app.js:3712 (tout déplié, non repliable) ; bouton « Voir le PDF » par carte
- [x] Mention sous le récap : « En signant, vous acceptez les lettres de voiture ci-dessus. » ; fort contraste lisible en plein soleil, clair et sombre - Source : CHANGELOG beta.33.1 - Test : signature.spec « récapitulatif détaillé… » + axe clair / sombre
- [ ] Rien n'est créé côté signature avant « Valider la signature » - Source : CHANGELOG beta.33 / beta.33.1 - Test :
- [ ] À la validation : PNG envoyé, « Signature enregistrée », fermeture de la feuille, la lettre affiche « Signée - enregistrement… » - Source : CHANGELOG beta.33 - Test :
- [ ] Échec définitif (après 3 tentatives) : la lettre revient « à signer » avec le bandeau « Signature non enregistrée - à refaire » - Source : CHANGELOG beta.33 - Test :
- [ ] Mode mail : statut « En attente du client » avec actions « Renvoyer le lien » et « Annuler la signature » - Source : CHANGELOG beta.33 - Test :
- [ ] Ménage : sur place non terminée > 15 min -> lettre « à signer » ; mode mail > 7 j -> annulation sans mail - Source : CHANGELOG beta.33 - Test :
- [ ] Après signature, un seul mail KERLAM au contact (Cc contact@kerlam.fr) avec le PDF signé, objet « Lettres de voiture signées : <numéros> » ; aucun mail parasite - Source : CHANGELOG beta.25 / beta.26 - Test :
- [ ] Envoi en signature toujours déclenché manuellement par bouton, jamais automatiquement - Source : CHANGELOG beta.3 / SPEC.md:503 - Test :

## 25 Immuabilité après signature

### Source : app.js 1-3400 + index.html

- [ ] Lettre signée : pas de ligne d'article vide proposée - Source : app.js:2402 - Test :
- [ ] Lettre signée : « + Retour », suppression du retour et « + Ligne d'article » du retour masqués - Source : app.js:2436 - Test :
- [x] Lettre signée : boutons supprimer et signer cachés - Source : app.js:1789 - Test : e2e today.spec « lettre signée : immuable »
- [x] Lettre signée : projets non modifiables (alerte « Lettre signée : projets non modifiables. ») - Source : app.js:1377 - Test : today-page.tsx (bouton masqué + message 403/409)
- [ ] Lettre signée : aucune régénération du PDF hors ligne - Source : app.js:3110 - Test :

### Source : CHANGELOG / README / SPEC

- [x] Lettre signée figée : aucune modification possible (champs, tours, lignes, prestations, projets) - Source : SPEC.md:218 / CHANGELOG beta.29 - Test : e2e today.spec (champs désactivés) + use-lv-editor (aucune écriture)
- [x] « Signer » masqué / non sélectionnable pour une lettre signée ou en signature active ; pas de renvoi d'une lettre signée - Source : CHANGELOG beta.29 - Test : lv-list-logic.test isSignable + e2e today.spec
- [x] Lettre signée : pas de corbeille (liste, glissement, survol) - Source : CHANGELOG beta.21 - Test : swipe-actions.test + lv-row.tsx
- [ ] Photos ajoutables après signature (la lettre n'est pas modifiée), mais suppression de photo refusée sur lettre signée - Source : CHANGELOG beta.35 - Test :
- [ ] Undo impossible au-delà d'une signature - Source : SPEC.md:269 - Test :
- [x] Lettres signées incluses en lecture comme source de reprise du dernier chargement - Source : CHANGELOG beta.34 - Test : data.ts rpcDernierChargementLignes (seules les lettres supprimées exclues)

## 26 Mes documents

### Source : app.js 1-3400 + index.html

- [x] Écran « Mes documents » : liste, « Aucun document. », bouton « Ajouter un document » - Source : index.html:460 - Test : e2e documents.spec + captures documents-*
- [x] Mes documents accessibles depuis Réglages, le menu et l'écran de connexion hors ligne - Source : index.html:691 - Test : e2e reglages.spec + documents.spec « hors session »
- [x] Types : Permis de conduire, Carte conducteur (chronotachygraphe), Carte CQC (FCO/FIMO), CACES, Autre - Source : index.html:712 - Test : documents-page.tsx (DOC_TYPES) + capture documents-fiche
- [x] Type choisi à la création ; en modification il est affiché avec « Changer de type » soumis à confirmation - Source : index.html:708 - Test : documents-page.tsx (confirmation « Changer le type de ce document ? »)
- [x] « Libellé » (80 car. max) visible pour certains types - Source : index.html:721 - Test : documents-page.tsx (CACES / Autre)
- [x] Recto obligatoire, « Verso (facultatif) » retirable ; chaque face par « Photo », « Galerie » ou « PDF » - Source : index.html:725 - Test : capture documents-fiche + e2e
- [x] Champs « Expiration (facultatif) » et « N° (facultatif) » (60 car. max) - Source : index.html:746 - Test : e2e documents.spec
- [x] Fiche document : état d'enregistrement et suppression (cachée pour un nouveau document) - Source : index.html:703 - Test : capture documents-fiche (« Enregistré »)
- [x] Visionneuse : recto et verso ensemble, zoom indépendant, suppression possible - Source : index.html:787 - Test : documents-page.tsx DocViewer/ZoomPane + e2e « Montrer »
- [x] Mes documents gère propriétaire et admin, erreurs en toast - Source : app.js:596 - Test : docs-store.ts (toasts) ; volet admin = fiche chauffeur (étape 2b)
- [x] Cache et file d'envoi des documents purgés à la déconnexion - Source : app.js:3149 - Test : documents-page.tsx onLogout(docsStore.purge)

### Source : app.js 3400-6673

- [x] Préchargement silencieux du cache hors ligne des documents personnels 1,5 s après l'ouverture de session - Source : app.js:6583 - Test : app-shell.tsx

### Source : modules front/assets

- [x] Types de documents : « Permis de conduire », « Carte conducteur (chronotachygraphe) », « Carte CQC (FCO/FIMO) », « CACES », « Autre » ; type inconnu affiché « Document » - Source : doc-store.js:16 - Test : doc-store.test
- [x] Aides sous les types : permis « Permis de conduire, recto et verso. » ; carte conducteur « Carte à puce du chronotachygraphe (temps de conduite). » ; CQC « Carte de qualification conducteur (CQC), délivrée après la FIMO / FCO. » ; CACES « Certificat de conduite d'engin (grue, chariot…) : précisez la catégorie. » ; Autre « Autre document (visite médicale…) : précisez un libellé. » - Source : doc-store.js:25 - Test : capture documents-fiche (TYPE_HINTS)
- [x] Titre de carte : « <type> <libellé> » (ex. « CACES R482 ») ; pour « Autre », le libellé libre ou « Autre document » - Source : doc-store.js:41 - Test : doc-store.test docTitle
- [x] Statut d'échéance : « expired » si date dépassée, « soon » si moins de 60 jours, « ok » sinon, aucun si pas de date ; calcul en jours entiers sur la date locale ; affichage seul, aucune notification ni rappel - Source : doc-store.js:57 - Test : doc-store.test expiryStatus
- [x] Dates de document affichées JJ/MM/AAAA - Source : doc-store.js:65 - Test : e2e documents.spec « Exp. 01/03/2027 »
- [x] Bucket « documents-chauffeurs », chemins u/<owner_id>/<doc_id>/<file_id>.jpg|pdf (+ .thumb.jpg pour les images) ; document d'une fiche chauffeur sans compte : c/<chauffeur_id>/… - Source : doc-store.js:72 - Test : doc-store.test filePath
- [x] Tri des documents : ordre des types (permis, carte conducteur, CQC, CACES, autre), puis titre (ordre alphabétique français), puis date de création - Source : doc-store.js:97 - Test : doc-store.test sortDocs
- [x] Cache local hors ligne des documents du SEUL propriétaire connecté (recto, verso, miniatures, PDF) pour les montrer lors d'un contrôle sans réseau ; seuls les fichiers manquants sont téléchargés - Source : doc-store.js:124 - Test : docs-store.ts (mergeDocs par propriétaire) + doc-store.test
- [x] La synchronisation du cache retire les documents disparus du serveur ou d'un autre propriétaire ; réseau coupé en cours : on garde ce qu'on a - Source : doc-store.js:127 - Test : doc-store.test syncCache
- [x] Liste affichée = cache + opérations en file (ajouts / modifications appliqués et marqués « pending », suppressions retirées), dans l'ordre d'ajout à la file - Source : doc-store.js:157 - Test : doc-store.test mergeDocs
- [x] À la déconnexion : dernier envoi de la file documents borné à 4 s, puis purge du cache documents ET de la file (rien ne reste pour l'utilisateur suivant), même hors ligne - Source : doc-store.js:184 - Test : docs-store.ts purge + doc-store.test purgeLocal
- [x] Écran « Mes documents » : cartes avec miniature(s), titre, « Exp. JJ/MM/AAAA », « N° <numéro> » et bouton « Montrer » ; message vide (#docs-empty) quand aucun document - Source : my-documents.js:180 - Test : capture documents-liste
- [x] Miniatures recto ET verso côte à côte sur la carte quand un verso existe ; un PDF s'affiche en icône fichier + « PDF » - Source : my-documents.js:188 - Test : documents-page.tsx DocCard
- [x] Pastille d'échéance discrète uniquement si expiré ou expire bientôt ; texte accessible masqué « (expiré) » / « (expire bientôt) » - Source : my-documents.js:149 - Test : capture documents-liste + texte masqué « (expire bientôt) »
- [x] Document en attente d'envoi : carte is-pending + icône horloge « En attente d'envoi » - Source : my-documents.js:208 - Test : documents-page.tsx (bordure pointillée + horloge)
- [x] Toucher la carte ouvre la feuille de modification ; « Montrer » ouvre la visionneuse plein écran (sans bouton supprimer) - Source : my-documents.js:282 - Test : e2e documents.spec
- [ ] Suppression depuis la liste : glisser la carte vers la gauche révèle « Corbeille » rouge (84 px) sur téléphone ; petite corbeille au survol sur ordinateur ; toujours confirmée par « Supprimer ce document ? » - Source : my-documents.js:226 - Test :
- [x] Supprimer un document retire d'abord ses opérations encore en file puis met en file une suppression (fonctionne hors ligne) - Source : my-documents.js:264 - Test : docs-store.ts remove
- [x] Ouverture de l'écran : affichage immédiat du local (cache + file), puis alignement sur le serveur ; hors ligne on reste sur le cache - Source : my-documents.js:104 - Test : docs-store.ts load
- [x] IndexedDB : cache « bon-docs-cache » (magasin docs), file « bon-docs-queue » (magasin queue) ; en démo suffixe « -demo » - Source : my-documents.js:55 - Test : docs-store.ts (STORAGE.indexedDb.docs*, -demo en démo)
- [x] Le propriétaire du cache est l'e-mail de l'utilisateur en minuscules - Source : my-documents.js:60 - Test : docs-store.ts setContext
- [x] Envoi refusé définitivement : « Document non envoyé : <message|refusé> » ; file inaccessible : « Stockage local indisponible. » - Source : my-documents.js:81 - Test : docs-store.ts onDrop + enqueue (« Stockage local indisponible. »)
- [x] Feuille d'ajout / modification sans bouton de validation : enregistrement immédiat (type, échéance, changement de champ) ou 700 ms après la frappe (libellé, numéro) ; fermeture = enregistrement des saisies en cours - Source : my-documents.js:434 - Test : documents-page.tsx change() (immédiat / 700 ms)
- [x] Nouveau document : type par défaut « permis », titre « Nouveau document : <type> », pastilles de type visibles avec aide courte - Source : my-documents.js:306 - Test : e2e documents.spec
- [x] Document existant : type verrouillé (pastilles masquées, type affiché, titre = titre du document) ; « Changer de type » demande « Changer le type de ce document ? » - Source : my-documents.js:351 - Test : documents-page.tsx
- [x] Champ libellé visible seulement pour CACES (« Catégorie (ex. R482 cat. A) ») et Autre (« Libellé ») ; vidé pour les autres types - Source : my-documents.js:369 - Test : documents-page.tsx
- [x] Un document n'est enregistré qu'à partir du moment où il a un recto ; un verso pris avant le recto est envoyé avec le premier enregistrement - Source : my-documents.js:398 - Test : documents-page.tsx persist (recto requis)
- [x] État d'enregistrement affiché : « Enregistrement… », puis « Enregistré » ou « Enregistré (envoi en attente) » hors ligne (« Non enregistré » en cas d'échec côté fiche chauffeur) - Source : my-documents.js:406 - Test : capture documents-fiche
- [x] Le verso peut être retiré (bouton de suppression de face, visible seulement si un verso existe) ; le recto non - Source : my-documents.js:465 - Test : documents-page.tsx (« Retirer le verso »)
- [x] Bouton « Supprimer » de la feuille masqué tant que le document n'existe pas ; suppression confirmée « Supprimer ce document ? » - Source : my-documents.js:343 - Test : documents-page.tsx (exists)
- [x] Chaque face propose appareil photo, galerie ou PDF ; le clic sur le champ fichier reste dans le geste utilisateur (iOS) - Source : my-documents.js:506 - Test : documents-page.tsx pick()
- [x] PDF limité à 10 Mo : au-delà « PDF trop volumineux (10 Mo maximum). » ; un PDF n'a pas de miniature - Source : my-documents.js:519 - Test : e2e documents.spec « PDF trop volumineux »
- [x] Image de document : passe toujours par le mode scanner ; image illisible : « Image illisible. » ; annulation du scanner = aucune face posée - Source : my-documents.js:524 - Test : e2e documents.spec (scanner à chaque image ; annulation = aucune face)
- [ ] Sans identifiant de profil (ni fiche), l'ajout de face échoue avec « Profil indisponible. » - Source : my-documents.js:448 - Test :
- [ ] Toucher l'aperçu d'une face dans la feuille l'ouvre en visionneuse - Source : my-documents.js:944 - Test :
- [x] Visionneuse : recto ET verso affichés ensemble, chacun avec son zoom ; titre = titre du document ; Échap ferme - Source : my-documents.js:690 - Test : documents.spec « ajout… Montrer » (zoom recto défilable)
- [ ] Visionneuse hors ligne sans fichier en cache : « Document indisponible hors ligne. » ; PDF non rendu : « Aperçu PDF indisponible. » - Source : my-documents.js:735 - Test :
- [x] Zoom pincé 1x à 6x, déplacement à un doigt une fois zoomé (ou toujours pour un PDF), double tape (< 300 ms) = 2,5x / retour, Ctrl+molette = zoom trackpad - Source : my-documents.js:767 - Test : documents-page.tsx ZoomPane (pincement, double toucher, zoom par taille) + documents.spec
- [ ] La file documents est relancée au retour du réseau, au retour au premier plan, au démarrage et toutes les 30 s s'il reste des envois - Source : my-documents.js:964 - Test :
- [ ] Pré-chargement silencieux du cache documents au démarrage (pour un contrôle sans réseau) - Source : my-documents.js:1026 - Test :
- [ ] À la déconnexion : visionneuse, feuille et liste hors ligne fermées ; dernier envoi seulement si en ligne ; purge cache + file - Source : my-documents.js:976 - Test :
- [ ] Fiche Chauffeur (admin) : section « Documents » avec « Chargement… », erreur « Documents indisponibles (réseau). », vide « Aucun document. », bouton « + Ajouter un document » ; envoi direct sérialisé, échec « Document non enregistré : <message|réseau> » - Source : my-documents.js:843 - Test :
- [ ] Fiche Chauffeur (admin) : échéances en lecture seule « Carte CQC : Exp. … » et « Carte conducteur : Exp. … » tirées de la date la plus lointaine des documents de ce type - Source : my-documents.js:884 - Test :
- [x] « Mes documents » filtre TOUJOURS sur son propre owner_id (un admin ne mélange pas ses documents avec ceux des chauffeurs) ; fiche chauffeur : owner_id OU chauffeur_id - Source : supabase-client.js:647 - Test : data.test « Mes documents d'un admin : seulement SES documents »
- [ ] Envoi idempotent d'une opération documents : fichiers téléversés sans écrasement (doublon ignoré), puis mise à jour de la ligne, sinon insertion ; suppression = suppression de la ligne ; URL signées valables 2 min - Source : supabase-client.js:661 - Test :

### Source : CHANGELOG / README / SPEC

- [ ] « Mes documents » accessible depuis Réglages, menu Plus et menu latéral - Source : CHANGELOG beta.36 - Test :
- [ ] Types : « Permis de conduire », « Carte conducteur (chronotachygraphe) », « Carte CQC (FCO/FIMO) », CACES (plusieurs, catégorie libre), Autre (libellé libre) - Source : CHANGELOG beta.38.2 / beta.36 - Test :
- [ ] Recto + verso facultatif ; date d'expiration et n° facultatifs - Source : CHANGELOG beta.36 - Test :
- [ ] Carte par document : miniature(s) recto et verso côte à côte, n°, date d'expiration, pastille discrète (orange < 60 j, rouge si expiré) ; aucun rappel ni notification - Source : CHANGELOG beta.36 / beta.38.2 - Test :
- [ ] Enregistrement immédiat, pas de bouton de validation ; ouvrir / fermer sans rien toucher n'enregistre rien ; « Enregistré » discret dans l'en-tête de la fenêtre - Source : CHANGELOG beta.36 / beta.38.2 - Test :
- [ ] À la création, la pastille de type choisie est sélectionnée ; en modification, le type est affiché (pas de pastilles) avec « Changer de type » sous confirmation - Source : CHANGELOG beta.38.2 - Test :
- [ ] Prise : appareil photo, galerie ou PDF (10 Mo max) - Source : CHANGELOG beta.36 - Test :
- [ ] « Montrer » : visionneuse plein écran (zoom pincé, double tape, PDF intégré), luminosité inchangée ; affiche recto et verso (côte à côte grand écran, l'un sous l'autre téléphone), zoom indépendant par face - Source : CHANGELOG beta.36 / beta.38.2 - Test :
- [ ] Suppression : téléphone = glisser la carte à gauche -> Corbeille rouge (aucune action automatique) ; ordinateur = petite corbeille au survol ; toujours confirmée « Supprimer ce document ? » ; petite corbeille dans l'en-tête de la fenêtre d'édition - Source : CHANGELOG beta.38.2 - Test :
- [ ] Ne PAS réintroduire : gros bouton rouge de suppression dans la fenêtre d'édition d'un document - Source : CHANGELOG beta.38.2 - Test :
- [ ] Documents conservés hors ligne (IndexedDB) pour être montrés sans réseau ; purgés à la déconnexion - Source : CHANGELOG beta.36 - Test :
- [ ] Visibles uniquement par leur propriétaire (et l'admin) ; « Mes documents » d'un admin ne montre que ses propres documents - Source : CHANGELOG beta.36 / beta.38.2 - Test :
- [ ] Un document ajouté par l'admin dans la fiche du chauffeur apparaît dans « Mes documents » du chauffeur - Source : CHANGELOG beta.38.1 - Test :
- [ ] Plafond de 40 documents par personne - Source : CHANGELOG beta.36 - Test :

## 27 Scanner de documents

### Source : app.js 1-3400 + index.html

- [x] Scanner « Recadrer le document » : quatre poignées, « Auto », « Pleine image », « Couleur » (défaut) / « N&B », « Annuler », « Valider » - Source : index.html:762 - Test : e2e documents.spec + capture documents-scanner
- [x] Indicateur « Traitement… » pendant le calcul - Source : index.html:770 - Test : scanner.tsx

### Source : modules front/assets

- [x] Mode scanner : coins détectés automatiquement (sinon coins par défaut), 4 poignées déplaçables bornées à l'image - Source : my-documents.js:580 - Test : scanner.tsx drag (bornes de l'image)
- [x] Boutons du scanner : Annuler, Valider, « Pleine image » (coins aux bords), « Auto » (redétection), modes couleur / N&B (aria-pressed) ; mode par défaut « couleur », conservé d'une prise à l'autre - Source : my-documents.js:626 - Test : scanner.tsx
- [x] Validation : « Traitement… » affiché, redressement de perspective, amélioration du contraste, JPEG qualité 0,85 sans EXIF + miniature 360 px (JPEG 0,75) - Source : my-documents.js:604 - Test : scanner.tsx validate + exportScan (JPEG 0,85, miniature 360)
- [x] Échec du recadrage : « Recadrage impossible : ajustez les coins. » et le scanner reste ouvert - Source : my-documents.js:622 - Test : scanner.tsx
- [x] Le scanner se redessine au redimensionnement de la fenêtre - Source : my-documents.js:658 - Test : scanner.tsx (resize)
- [x] Détection automatique des coins sur une image réduite à 256 px : fond = médiane d'une bande de 2 px en bordure, seuil d'Otsu (minimum 18), plus grande composante connexe - Source : doc-scanner.js:87 - Test : doc-scanner.test
- [x] Détection jugée non fiable (null -> ajustement manuel) si la zone détectée couvre moins de 12 % ou plus de 97 % de l'image, si l'image réduite fait moins de 16 px, ou si le quadrilatère couvre moins de 10 % de l'image - Source : doc-scanner.js:134 - Test : doc-scanner.test
- [x] Coins par défaut en cas d'échec de détection : retrait de 6 % sur chaque bord ; ordre haut-gauche, haut-droit, bas-droit, bas-gauche - Source : doc-scanner.js:20 - Test : doc-scanner.test defaultCorners
- [x] Sortie redressée : largeur / hauteur = plus grands côtés du quadrilatère, plus grand côté limité à 2000 px, jamais agrandie - Source : doc-scanner.js:168 - Test : doc-scanner.test outputSize
- [x] Coins alignés (homographie impossible) : erreur « Recadrage impossible (coins alignés). » - Source : doc-scanner.js:220 - Test : doc-scanner.test homography
- [x] Mode « couleur » : étirement des niveaux par canal entre les percentiles 1 % et 99 % - Source : doc-scanner.js:284 - Test : doc-scanner.test enhance
- [x] Mode « nb » : niveaux de gris, étirement entre percentiles 2 % et 90 %, courbe en S (fond blanchi, texte foncé) ; plage < 16 niveaux = pas d'étirement - Source : doc-scanner.js:264 - Test : doc-scanner.test enhance
- [x] Image source ramenée à 3000 px max avant recadrage (mémoire iOS), orientation EXIF appliquée - Source : doc-scanner.js:299 - Test : scanner-engine.ts fileToImageData (WORK_SIDE 3000, orientation EXIF)

### Source : CHANGELOG / README / SPEC

- [x] Mode scanner après chaque photo : 4 coins détectés automatiquement (sans dépendance), ajustables au doigt - Source : CHANGELOG beta.36 - Test : e2e documents.spec
- [x] Bouton « Pleine image » (ignore la détection des coins) - Source : CHANGELOG beta.36 - Test : scanner.tsx
- [x] Redressement de perspective (homographie) - Source : CHANGELOG beta.36 - Test : doc-scanner.test warpPerspective
- [x] Contraste « Couleur » ou « N&B » - Source : CHANGELOG beta.36 - Test : scanner.tsx
- [x] Export JPEG ≤ 2000 px, EXIF retiré, pas de filigrane - Source : CHANGELOG beta.36 - Test : exportScan (toJpegBlob sans APP1)

## 28 Menu Plus

### Source : app.js 1-3400 + index.html

- [x] Bouton « Plus » ouvre le tiroir « Menu » (dialog modal, croix « Fermer ») - Source : index.html:615 - Test : e2e coquille.spec « menu Plus » (Drawer shadcn, fermeture par glisser / fond / Échap)
- [x] Tiroir : sélecteur Chauffeur/Bureau (rôle bureau seulement), liens selon le mode, « Mes documents », « Réglages », « Se déconnecter » - Source : index.html:627 - Test : capture menu-plus + e2e coquille.spec

### Source : app.js 3400-6673

- [x] Le menu Plus (tiroir) propose la déconnexion ; il se ferme avant d'ouvrir la confirmation - Source : app.js:6108 - Test : more-drawer.tsx + e2e coquille.spec

### Source : CHANGELOG / README / SPEC

- [x] Menu « Plus » : sélecteur Chauffeur | Bureau en haut (rôle bureau uniquement) - Source : CHANGELOG beta.8 - Test : capture menu-plus
- [x] Menu « Plus » contient « Mes documents » et « Se déconnecter » (avec feuille de confirmation) - Source : CHANGELOG beta.36 / beta.32 - Test : capture menu-plus
- [x] Ne PAS réintroduire : « Documents des chauffeurs » dans le menu Plus - Source : CHANGELOG beta.38.2 - Test : routes.ts (absent)

## 29 Installation de l'application

### Source : app.js 1-3400 + index.html

- [x] Bloc « Installer l'application » dans Réglages : texte et bouton « Installer l'appli » - Source : index.html:433 - Test : install.spec « Réglages : fiche d'aide adaptée… »
- [x] Feuille « Installer l'application » adaptée à l'appareil - Source : index.html:1056 - Test : install.spec « Réglages : fiche d'aide adaptée… »
- [ ] Manifest, icônes favicon et apple-touch-icon déclarés - Source : index.html:16 - Test :

### Source : modules front/assets

- [x] Zones d'installation (.js-install-zone) masquées si l'app tourne déjà installée (display-mode standalone ou navigator.standalone) ou après l'événement appinstalled - Source : install.js:168 - Test : install.spec « déjà installée (standalone) » + install-state.ts (appinstalled)
- [x] Invite native disponible (beforeinstallprompt, Android / ordinateur Chrome / Edge) : bouton « Installer l'appli » qui déclenche l'invite du navigateur ; invite consommée une seule fois puis libellés recalculés - Source : install.js:124 - Test : install-state.ts promptInstall (invite consommée une fois, useSyncExternalStore)
- [x] Sans invite native : le bouton ouvre une fiche d'aide « Installer l'application » (ou « Ouvrir dans Safari » pour un navigateur intégré iOS) avec les étapes numérotées exactes du cas détecté - Source : install.js:76 - Test : install.spec (Comment installer / Ouvrir dans Safari)
- [x] La fiche d'aide contient un dépliant « Autres appareils » listant 11 cas ; toucher un appareil affiche ses étapes sous la liste - Source : install.js:62 - Test : install.spec (11 cas, détail sous la liste)
- [x] Navigateur intégré iOS : bouton « Copier le lien » qui copie « https://bon.kerlam.fr/ » et affiche « Lien copié » (si presse-papiers refusé, le bouton affiche l'URL) - Source : install.js:96 - Test : install.spec « navigateur intégré iOS »
- [x] La fiche d'aide se ferme par sa croix ou un toucher sur le fond - Source : install.js:176 - Test : Sheet (Dialog / Drawer : croix, fond, Échap)
- [x] Détection d'OS : iPad iOS 13+ reconnu (UA Macintosh + plus d'1 point tactile) comme ipados ; ordre iOS, Android, macOS, Windows, Linux, autre - Source : install-detect.js:57 - Test : install-detect.test.ts
- [x] Navigateurs intégrés iOS reconnus et nommés : « Google (Gmail) », Facebook, Instagram, LINE, WhatsApp, Snapchat, LinkedIn, Outlook, Pinterest ; sinon « une autre application » - Source : install-detect.js:72 - Test : install-detect.test.ts + install.spec
- [x] Vrai Safari iOS = « Version/ » ET « Safari/ » présents ; Safari iOS version >= 26 utilise le guide iOS 26 (menu « ••• » puis « Partager ») - Source : install-detect.js:97 - Test : install-detect.test.ts
- [x] Correspondance des cas : Opera iOS = parcours Chrome iOS ; Chrome / Edge / autre Android avec invite = « android-native » ; Safari Mac >= 17 = « mac-safari » sinon « safari-old » ; Chrome / Edge ordinateur avec invite = « desktop-native » ; Opera ordinateur = Chrome ; Firefox ordinateur = non pris en charge ; inconnu = « unsupported » - Source : install-detect.js:122 - Test : install-detect.test.ts
- [x] Libellé du bouton : « Comment installer » par défaut ; « Ouvrir dans Safari » (navigateur intégré iOS) ; « Installer l'appli » (invite native) ; « Autres options » (Firefox ordinateur, Safari Mac ancien) - Source : install-detect.js:150 - Test : install-detect.test.ts + install.spec
- [x] Guide iOS 26 : « Toucher « ••• » », « Choisir « Partager » », « « Sur l'écran d'accueil » », « Laisser « Ouvrir comme app web » activé, puis « Ajouter » » + note sur le bouton Partager visible - Source : install-detect.js:151 - Test : install-detect.test.ts + install.spec (iOS 26)
- [x] Guide Safari iOS 16.4 à 18 : Partager, « Sur l'écran d'accueil », « Ajouter » - Source : install-detect.js:163 - Test : install-detect.ts CASES (copie de front/)
- [x] Chrome / Edge / Opera iOS : étapes Partager + recommandation « Pour un résultat optimal, Safari reste recommandé sur iPhone/iPad. » ; Firefox iOS : « Ouvrir bon.kerlam.fr dans Safari » - Source : install-detect.js:173 - Test : install-detect.ts CASES (copie de front/)
- [x] Navigateur intégré iOS : intro « Vous êtes dans le navigateur de <app>. L'ajout à l'écran d'accueil n'y est pas disponible. » + note « Vous pouvez aussi copier le lien et le coller dans Safari. » - Source : install-detect.js:371 - Test : install.spec « navigateur intégré iOS »
- [x] Guides Android : Chrome (menu « ⋮ », « Ajouter à l'écran d'accueil »), Edge (« Ajouter au téléphone »), Samsung Internet (« Ajouter la page à » puis « Écran d'accueil »), Firefox, Opera, autre navigateur (recommande Chrome et Edge) - Source : install-detect.js:226 - Test : install-detect.ts CASES + capture installation (Android - Chrome)
- [x] Mac Safari 14+ : « Menu « Fichier » → « Ajouter au Dock… » » ; Safari ancien : « Mettre à jour macOS (Sonoma 14 ou plus) » ou utiliser Chrome / Edge - Source : install-detect.js:282 - Test : install-detect.ts CASES (copie de front/)
- [x] Ordinateur Chrome : icône d'installation dans la barre d'adresse, sinon menu « ⋮ » → « Caster, enregistrer et partager » → « Installer la page en tant qu'application… » ; Edge : « … » → « Applications » - Source : install-detect.js:301 - Test : install-detect.ts CASES + capture installation bureau
- [x] Firefox ordinateur : « Firefox pour ordinateur n'installe pas les applications web. » + « Utilisez Chrome ou Edge pour installer » ou favoris (Ctrl+D) - Source : install-detect.js:319 - Test : install-detect.ts CASES (copie de front/)
- [x] Pictogrammes SVG inline (CSP : aucun style ni gestionnaire inline) ; textes échappés HTML - Source : install-detect.js:4 - Test : install-help.tsx (icônes lucide React, aucun innerHTML ni style inline)

### Source : CHANGELOG / README / SPEC

- [x] Bouton adaptatif : « Installer l'appli » si invite native (beforeinstallprompt) disponible, sinon « Comment installer » ; masqué si déjà installée (display-mode: standalone / navigator.standalone) - Source : CHANGELOG beta.5 / beta.4 - Test : install-button.tsx + install.spec
- [ ] Détection OS + navigateur + version : n'affiche que les étapes de l'appareil courant, dépliant « autres appareils » - Source : CHANGELOG beta.5 - Test :
- [x] Cas iOS 26 Safari (« ••• » -> Partager), iOS 16.4–18 Safari, iOS Chrome/Edge/Firefox, navigateur intégré iOS (« Ouvrir dans Safari » + copier le lien), Android (invite native sinon étapes), Mac Safari 17+ (Fichier -> Ajouter au Dock), Chrome/Edge ordinateur, navigateurs anciens (pas d'installation -> Chrome/Edge ou mise à jour) - Source : CHANGELOG beta.5 - Test : install-detect.test.ts + install.spec
- [ ] Pictos SVG inline proches de l'interface réelle, libellés FR exacts - Source : CHANGELOG beta.5 - Test :
- [ ] Page autonome /installer/ (appareil courant en tête + tous les appareils), liée en pied de page ; pages /confidentialite/ et /conditions/ - Source : CHANGELOG beta.5 / beta.4 - Test :
- [ ] Manifest : name « Lettre de Voiture KERLAM », short_name « LV KERLAM » (seule exception autorisée à « LV »), apple-mobile-web-app-title et application-name alignés, theme_color orange - Source : CHANGELOG beta.5 / beta.8 / beta.4 - Test :
- [ ] Icônes : favicon.svg (+ png 16/32), apple-touch-icon.png, icon-192/512, icon-maskable-512 - Source : CHANGELOG beta.4 - Test :

## 30 Règles transverses (libellés, CI, accessibilité, thème)

### Source : app.js 1-3400 + index.html

- [x] Pluriel : « N singulier » si N <= 1, sinon pluriel - Source : app.js:820 - Test : lv-list-logic.test plur
- [x] Tout texte injecté en HTML est échappé (& < > " ') - Source : app.js:824 - Test : React (échappement natif, aucun innerHTML)
- [ ] Puce d'échéance : « Expiré (date) » rouge, « Dans N j (date) » orange sur surface (jamais texte orange nu), sinon date verte - Source : app.js:705 - Test :
- [x] Icônes Lucide en SVG, jamais d'emoji (check-no-emoji) - Source : app.js:3318 - Test : lucide-react partout
- [x] Pas de tiret cadratin dans les libellés d'adresse (séparateur « · ») - Source : app.js:1470 - Test : today-logic.test adresseLabel
- [x] Toast global role status / aria-live polite avec action facultative - Source : index.html:882 - Test : sonner (notify.ts)
- [x] Feuilles modales en role dialog, aria-modal, titre référencé ; boutons icônes avec aria-label - Source : index.html:661 - Test : Sheet (Drawer/Dialog) + axe e2e
- [ ] Viewport viewport-fit=cover et interactive-widget=resizes-content ; color-scheme light dark - Source : index.html:5 - Test :
- [x] Données via la façade data.js, mode démo `?demo=1` transparent - Source : app.js:7 - Test : src/lib/api/data.ts + data.test
- [ ] Assets versionnés par `?v=382` - Source : index.html:39 - Test :
- [x] Langue du document « fr » - Source : index.html:2 - Test : index.html lang="fr"

### Source : app.js 3400-6673

- [ ] Toast : message seul disparaît après 4000 ms ; avec bouton d'action, après 8000 ms ; un nouveau toast remplace le précédent et relance le minuteur - Source : app.js:4173 - Test :
- [x] Toast avec action : cliquer l'action masque le toast puis exécute l'action (ex. Annuler) - Source : app.js:4166 - Test : e2e mes-lv.spec « Annuler »
- [x] Thème : choix par boutons radio (auto/clair/sombre) dans Réglages, appliqué au démarrage depuis la valeur stockée - Source : app.js:6078 - Test : e2e coquille.spec thème (Réglages)
- [ ] Bouton thème de l'en-tête fait tourner auto → clair → sombre → auto - Source : app.js:6085 - Test :
- [x] Mode démo : paramètre ?role=chauffeur|bureau|admin force les rôles (admin = bureau + chauffeur + admin) - Source : app.js:6550 - Test : auth-logic.test demoForcedRoles
- [ ] Classes body has-bureau / has-chauffeur / has-admin selon les rôles (pilotent l'affichage) - Source : app.js:6559 - Test :
- [x] Mode démo : deep-links ?demo=1&screen=aujourdhui|mes-lv|tableau-de-bord|reglages|mes-documents|tour|site-picker… (site-picker ouvre le choix du chargement du 1er tour) - Source : app.js:6602 - Test : routes.test « écrans de démo »
- [x] Mode démo : ?theme=clair|sombre force le thème par-dessus la préférence stockée - Source : app.js:6640 - Test : theme.test

### Source : modules front/assets

- [x] Libellés de statut : preparee « Préparée », en_cours « En cours », cloturee « Clôturée », a_signer « À signer », envoyee et en_attente_signature « En attente de signature », signee « Signée », facturee « Facturée », annulee « Annulée » ; jamais de code brut affiché (code inconnu : affiché tel quel) - Source : status-labels.js:7 - Test : status-labels.test
- [ ] La classe CSS de la pastille de statut reste le code brut (badge-<code>) pour la couleur - Source : status-labels.js:24 - Test :
- [ ] Contrôle CI : chaque champ de FORM_FIELD_KEYS (18 clés) doit avoir un texte d'aide ; clé inconnue ignorée sans erreur ; initialisation idempotente après chaque rendu - Source : tooltips.js:57 - Test :
- [ ] Accessibilité combobox : role combobox, aria-autocomplete list, aria-expanded, aria-controls, aria-activedescendant ; liste role listbox ; options role option, aria-selected sur la valeur courante ; libellé du select reporté sur le champ - Source : combobox.js:198 - Test :
- [x] Paramètres de démo : ?screen=<écran> ouvre un écran donné, ?theme=clair|sombre force le thème (autre valeur ignorée) - Source : data.js:24 - Test : app-shell.test « ?screen= »
- [x] Mode démo : les écritures (autosave, création) persistent en mémoire le temps de l'onglet sans jamais toucher le réseau - Source : data.js:34 - Test : e2e today.spec « créée à la première saisie »

### Source : CHANGELOG / README / SPEC

- [x] Aucun émoji dans le front : icônes Lucide uniquement (sauf logo Google et logo texte KERLAM) - contrôle CI check-no-emoji - Source : CHANGELOG beta.7 - Test : lucide-react (contrôle CI à repointer vers web/)
- [ ] Aucun mot « LV » isolé dans un libellé visible (texte, aria-label, title, placeholder, chaînes JS) : « lettre(s) de voiture » en toutes lettres ; exceptions short_name « LV KERLAM » et numéros KER-xxxxx - contrôle CI check-no-lv - Source : CHANGELOG beta.8 - Test :
- [x] Le mot « expéditeur » n'apparaît jamais dans le front - contrôle CI check-no-expediteur - Source : CHANGELOG beta.12 - Test : aucune occurrence dans web/src (libellés)
- [x] Jamais de texte blanc sur orange : texte anthracite sur orange (contraste AA 5.57) - Source : CHANGELOG beta.3 / beta.21 - Test : tokens.test « jamais blanc » + BrandButton
- [x] L'orange n'est jamais utilisé comme texte sur fond clair (réservé surfaces, logo, icônes) ; alertes = surface orange + texte anthracite - Source : SPEC.md:480 / front/README.md:109 - Test : tokens.css --brand-text (5,69:1)
- [x] #808080 jamais utilisé pour du texte courant (réservé logo / filets / accents) ; texte secondaire #595959 - Source : CHANGELOG beta.4 - Test : tokens.test
- [ ] Palette : orange #FD8008, orange foncé #D46B06 (hover), gris marque #808080, gris texte #595959, anthracite #2B2B2B - Source : CHANGELOG beta.4 - Test :
- [x] Police Sarpanch 900 réservée au logo KERLAM (interdite ailleurs, y compris chiffres et numéros KER) - contrôle CI check-sarpanch - Source : CHANGELOG beta.11 / beta.14 / beta.5 - Test : logo.tsx seul (font-logo)
- [x] Logo : « KER » #808080, « LAM » #FD8008, identiques clair et sombre ; police préchargée, précachée SW, font-display: block (jamais de repli Arial) - Source : CHANGELOG beta.4 / beta.14 - Test : tokens.test « charte »
- [x] Aucun bouton « Enregistrer » dans l'appli - Source : SPEC.md:260 - Test : autosave partout (aucun bouton « Enregistrer »)
- [ ] Aucun code de statut brut affiché à l'écran (contrôle CI captures) - Source : CHANGELOG beta.9 - Test :
- [ ] Dates au format JJ/MM/AAAA partout (locale fr-FR, fuseau Europe/Paris), heures 24 h HH:MM - Source : CHANGELOG beta.9 / beta.14 / beta.22 - Test :
- [ ] Aucun débordement horizontal à 320/360/375/390/393/430 px (minmax(0,1fr), min-width:0, overflow-x: clip sur html/body) - Source : CHANGELOG beta.22.2 / beta.5 - Test :
- [ ] Zones tactiles ≥ 44 px - Source : CHANGELOG beta.5 / beta.22 - Test :
- [x] Mode sombre automatique (prefers-color-scheme) avec choix Auto / Clair / Sombre ; tous les écrans vérifiés clair + sombre - Source : SPEC.md:371 / CHANGELOG beta.4 - Test : e2e coquille.spec + axe sombre sur chaque écran
- [ ] Chiffres en police système, chiffres tabulaires pour les colonnes numériques - Source : CHANGELOG beta.5 / SPEC.md:367 - Test :
- [x] Accord singulier / pluriel FR partout (lettres, unités, jours, heures), jamais « (s) » - Source : CHANGELOG beta.12 / beta.13 - Test : lv-list-logic.test plur
- [ ] CSP stricte : aucun style= ni onclick= inline ; img-src autorise blob: et https://api.kerlam.fr - Source : CHANGELOG beta.4 / beta.35 - Test :
- [x] Aucun CDN au runtime : supabase-js et pdf.js embarqués localement - Source : front/README.md:3 / CHANGELOG beta.21 - Test : supabase-js npm (bundle) ; pdf.js non utilisé
- [ ] Coordonnées GPS jamais imprimées sur le PDF (seule l'adresse textuelle) - Source : SPEC.md:134 - Test :

## Non couvert et pourquoi (état au 05/12/2026, fin de l'étape 2a)

Bilan : 715 cases cochées sur 1046, 331 non cochées. Une case non cochée ne veut
pas dire « absente » : environ un tiers sont des doublons (même règle vue dans
`app.js` et dans le CHANGELOG) ou des règles déjà codées mais pas encore couvertes
par un test nommé. Les cases restantes se rangent ainsi.

### A. Décision prise par Manu, écart volontaire avec front/
- Pile « Annuler » de l'en-tête et Ctrl/Cmd+Z (sections 03, 21, 23, 25 : environ
  20 cases). Remplacées par le toast « Supprimé · Annuler » après chaque
  suppression (tour, ligne, prestation, brouillon). Pas d'annulation champ par
  champ.
- Libellés avec tiret cadratin de front/ (titres de guide d'installation, titre
  du récapitulatif « numéro - date ») : tiret simple, selon la règle de rédaction
  de Manu.
- Récap de signature : les cartes repliables de beta.33.1 sont remplacées par
  des cartes toutes dépliées, comme le fait `app.js:3712` aujourd'hui.

### B. Hors du périmètre de l'étape 2a (serveur, worker, bureau, admin)
- Contenu du PDF officiel produit par le worker (section 22 : adresse KERLAM,
  quantités, Aller / Retour, signataire, pas de filigrane) et numérotation
  KER-##### (section 08) : c'est le serveur qui les fait, le front React ne fait
  qu'afficher.
- Ménage des signatures, mail après signature, 3 tentatives (section 24),
  purge de la corbeille après 30 jours (section 21), droits RLS sur les
  documents et plafond de 40 documents (section 26), session Supabase et
  rattachement par e-mail (section 01) : côté Supabase ou worker.
- Écrans bureau ou admin : réglages bureau, tableau de bord bureau, fiche
  chauffeur admin (sections 03, 06, 26). Ils sont prévus à l'étape 2b.
- Page statique `/installer/` et pages `/confidentialite/`, `/conditions/` :
  elles restent servies par front/. Le front React les met en lien.

### C. Mécanismes de front/ remplacés par l'outillage React (pas d'équivalent ligne à ligne)
- Mise à jour de l'appli (section 05 : `?v=NN`, `app-rev`, empreinte du HTML,
  anti-boucle `bon_update_*`, garde-fou anti page blanche) : remplacée par
  vite-plugin-pwa (précache versionné) et `app-update-prompt`. Il faut décider
  quelles protections reprendre à la bascule (voir DECISIONS à venir).
- Classes `body.mode-*`, `has-*`, `data-route`, select natif caché sous le
  combobox, `badge-<code>` (sections 03, 23, 30) : détails d'implémentation du
  DOM vanilla, sans objet en React.
- CSP stricte « aucun style= » (section 30) : motion pose des styles en ligne.
  Il faudra l'arbitrer avant la bascule (`style-src` avec nonce ou
  `'unsafe-inline'` limité aux styles).

### D. Spécifique iOS / clavier virtuel, non vérifiable en headless
- Barre d'onglets masquée à l'ouverture du clavier, `visualViewport`, défilement
  au-dessus du clavier, fermeture du clavier par toucher ou défilement, feuilles
  plein écran calées sur le clavier (sections 03, 16, 23 : environ 20 cases).
  En partie codé (Entrée ferme le clavier, champs en 16 px, `enterKeyHint`), mais
  il faut le valider sur un iPhone réel.
- Barre d'état iOS, encoche, `viewport-fit=cover` (sections 03, 30) : à
  vérifier sur un appareil.

### E. Fonctionnel côté chauffeur encore à faire (mis à jour à l'étape 2b)
- Faits à l'étape 2b : sites groupés par société, repli des tours, PDF hors
  ligne régénéré, mémoire de la dernière unité, zoom recto / verso (pincement,
  zone agrandie défilable), « Préparation du document… ».
- Reste : livraison du nouveau tour reprise de la dernière livraison quand le
  précédent finit sur un site permanent (section 16) ; instantané
  « today-snapshot » et reprise hors ligne de la lettre du jour (section 04) ;
  préchauffage du cache PDF au choix du signataire (section 24).
- Scanner : sur la photo en biais de test, front/ ne détecte rien (le document à
  bandes sombres se coupe en morceaux). Le moteur web réunit les morceaux et
  suit le document (test doc-scanner-fixture.test.ts) : écart volontaire.

### F. Codé, mais sans test nommé (à cocher après vérification)
- Feuille « Activer Face ID » après connexion par code, feuille « Projets du
  bon », inversion ⇅, bouton « Retour chargé » : ces fonctions existent et ont
  des tests e2e partiels, mais pas de test dédié qui cite la règle.

### Photos : règle de filigrane de Manu (05/12/2026, écart voulu avec front/)
- [x] Deux actions distinctes « Prendre une photo » et « Importer » (Avant / Après chacune) ; l'origine suit la photo jusqu'au filigrane et dans la file hors ligne - Source : décision Manu - Test : photos.spec « filigrane : origine de la photo »
- [x] Photo prise : date/heure et GPS de l'EXIF, sinon horloge de l'appareil et géolocalisation du navigateur - Source : décision Manu - Test : exif.test + photos.spec « prise avec position autorisée »
- [x] Photo importée : aucune donnée du navigateur, seulement la date (DateTimeOriginal) et le GPS contenus dans le fichier ; aucune demande de position - Source : décision Manu - Test : exif.test « import » + photos.spec « import »
- [x] Autorisation : demande du navigateur sur le geste « Prendre une photo » avec l'explication « pour inscrire le lieu sur la photo » ; si refusée, fiche « Position non autorisée » (iPhone/Safari, Android/Chrome, ordinateur), une fois par session, sans bloquer la photo - Source : décision Manu - Test : photos.spec « prise sans autorisation »
- [x] Lecteur EXIF maison (JPEG APP1, petit / gros-boutiste, refs N/S/E/W, tolérant PNG / sans EXIF / tronqué) ; l'EXIF reste retiré du fichier envoyé - Source : décision Manu - Test : exif.test « lecteur EXIF maison »

## Chantier numérotation (décisions Manu 07/12/2026) - écarts voulus avec front/

- [x] Numéro attribué à l'ouverture (api.ouvrir_bon), plus de « Brouillon » ; hors ligne « Numéro attribué à la connexion » - Test : today.spec « nouvelle lettre : numérotée dès l'ouverture »
- [x] Date différente du jour en orange + bouton « Aujourd'hui » - Test : today.spec « date qui n'est pas celle du jour »
- [x] « Terminer le bon » (à signer, rien envoyé) et « Rouvrir pour corriger » - Test : today.spec « Terminer le bon »
- [x] Plus de corbeille : « Annuler » avec motif et précision, onglet « Annulées » - Test : mes-lv.spec « annuler une lettre »
- [x] Dernière mesure (unité + quantité) au choix de l'article - Test : tours.spec « Dernière mesure »
- [x] Doublons : « Pas un doublon » et paires écartées rétablissables (bureau) - Test : bureau-clients-sites.spec « Pas un doublon »

## Écart assumé - page Aujourd'hui en fiche repliable (piste D, Manu 07/12/2026)

front/ empile toute la fiche (date, camion, client, projets, contact,
destinataire, horaires, prestations) au-dessus des tours, avec « Signer » dans la
barre du bas. La version React (validée par Manu, « ok » aux 4 choix) :
- [x] Fiche du bon repliable : résumé en 4 lignes (Client, Camion, Contact,
  Date · horaires) avec « Modifier » ; dépliée le matin (aucun tour), si la date
  n'est pas celle du jour ou s'il manque un champ ; repliée au premier tour
  (jamais pendant la saisie) ; repliée à la réouverture si complète avec un tour.
  Lecture seule : « Détails ». Test : e2e fiche.spec, today-logic.test.
- [x] Horaires ET Prestations dans la fiche (Manu 08/12/2026 ; ligne
  « Prestations » dans le résumé replié). Test : e2e fiche.spec.
- [x] Champ obligatoire manquant : « à renseigner » dans le résumé, rouge après
  une tentative de signature ou de fin ; l'action déplie la fiche, fait défiler
  et donne le focus au champ (les liens du bandeau « À compléter » aussi ; leurs
  ancres de front/ ne correspondaient plus aux champs). « Terminer le bon » est
  désormais refusé tant qu'un champ obligatoire manque. Test : e2e fiche.spec.
- [x] Barre du bas : « Terminer le bon » + « Signer », même SANS tour (comme
  front/ : les tours ne bloquent jamais la signature ; 0044 pour terminer) ;
  « Ajouter un tour » dans l'en-tête des Tours ; « Annuler la lettre » dans le
  menu « ⋯ ». Test : e2e fiche.spec « bon sans tour », today.spec.
- [x] Anciens tours repliés en une ligne (« A → B · quantité »), seul le dernier
  ouvert ; un toucher déplie. Test : e2e tours.spec « reprise… ».
- [x] Ordinateur (≥ 1024 px) : deux colonnes, fiche toujours dépliée à gauche,
  tours puis prestations à droite, « Ajouter un tour » en tête des Tours. Test :
  e2e fiche.spec « ordinateur ».
- [x] Rien de flottant (Manu 08/12/2026) : « Terminer le bon » / « Signer » en
  fin de page (section « Fin du bon ») ; sélection de Mes lettres au-dessus de
  la liste. Écart assumé avec front/ (barres fixes). Test : e2e
  rien-de-flottant.spec, fiche.spec, mes-lv.spec.
- [x] Terminer sans les infos, signer avec (Manu 08/12/2026) : « Terminer le
  bon » jamais refusé (information « Il manquera … pour signer. ») ; « Signer »
  vérifie la liste de la bêta, y compris en signature groupée depuis Mes
  lettres (lettre incomplète écartée et signalée « à compléter », comme le
  bandeau de front/) ; bon terminé incomplet : « Rouvrir pour corriger » dans
  le bandeau. Test : e2e fiche.spec, completeness.test.
- [x] Lettre envoyée en signature : relue tout de suite, lecture seule, état
  « Envoyée en signature le … à … », « Relancer ou annuler » ; un seul envoi
  par double toucher. CORRIGE un défaut de front/ (incident KER-03016 du
  08/12/2026). Test : e2e envoi-signature.spec.
- [x] Signature plantée : « Annuler la demande » (suivi de signature, bouton
  direct si envoi / enregistrement en suspens), bon verrouillé en base pendant
  la signature (0045), un seul envoi (worker). Test : SQL test_verrou_signature,
  worker test_signature, e2e envoi-signature.
- [x] Documents : type « AIPR » (0046). Test : SQL test_beta36, Vitest doc-store.
- [x] Passe impeccable : tours repliés sur une ligne, « Modifier » client /
  contact sur la ligne du libellé, ajouts en texte orange, « Tout sélectionner »
  dans la barre. Test : e2e tours.spec, projets-contact.spec, mes-lv.spec.
- [x] Bon envoyé : « Terminer » (bon suivant, rien modifié) + « Relancer ou
  annuler » à la place de « Terminer » / « Signer ». Test : e2e envoi-signature.
- [x] Échelle typographique unique (impeccable) et barre du bas sans pastille.
  Test : inventaire-polices (relevé), captures-polices.
- [x] Visionneuse unique (reprise de kertec.fr) : documents (recto / verso),
  photos des lignes, PDF des lettres ; partage / téléchargement de l'original,
  jamais d'onglet. Test : e2e visionneuse.spec, documents.spec, photos.spec, mes-lv.spec.

## Écart voulu - navigation chauffeur (Manu 08/12/2026)

- [x] Barre du bas : Bon, Liste, Documents, Réglages ; plus de « … » - Test : coquille.spec « barre du bas : mobile seulement ; chauffeur = … »
- [x] Page « Bon » (ex-« Aujourd'hui »), page « Liste » (ex-« Mes lettres de voiture ») - Test : coquille.spec, today.spec
- [x] Documents seulement dans l'onglet (retirés de Réglages) - Test : reglages.spec
- [x] Anneau de focus au clavier seulement - Test : focus-toucher.spec

## Écart voulu - listes et documents (Manu 08/12/2026, nuit)

- [x] Lettres : glisser vers la gauche, plus de « ⋮ » - Test : glisser-tactile.spec
- [x] Documents : toucher = visionneuse, glisser = Modifier / Supprimer - Test : glisser-tactile.spec, documents.spec
- [x] Écran d'un document dans la page, un bouton par face - Test : documents.spec

## Écarts voulus du 09 au 10/12/2026 (bascule, PDF, Signer, filtre, documents, téléchargement)

- [x] bon.kerlam.fr sert l'interface React à la racine depuis la bascule du 09/12/2026 ; lien de partage public `partage.html` à la racine - Test : partage.spec « cocher, créer le lien 1 h… » (forme du lien)
- [x] PDF de la lettre : maquette v12 validée par Manu (logo vectoriel, tours numérotés, articles une ligne chacun, miniatures de photos, signature sous le nom) - Test : worker test_pdf_v12.py
- [x] Panneau « Signer » : un bloc par signataire, « Sur place » et « Par mail » côte à côte, un toucher envoie, sans dialogue ; sans e-mail : « E-mail manquant » - Test : signature-flow.test « un bloc par signataire… », « « Par mail » : un toucher envoie… »
- [x] Liste : filtre des états en liste déroulante à cases (KERTEC), au moins un choix, mémorisé par compte ; une lettre cochée qui sort de la liste est décochée - Test : mes-lv.spec « filtre des états… », « filtre : une lettre cochée… »
- [x] Documents d'entreprise et de clients (0052) sous les documents personnels, lecture seule, hors réseau, albums feuilletés - Test : documents-partages.spec « sections repliables… », « hors réseau… »
- [x] Attestation de louageur d'un autre chauffeur jamais lisible (0053, base + fichiers + stockage) - Test : supabase test_0053 « chauffeur A lit sa propre attestation, pas celle de B »
- [x] Partie Clients = seul dossier du client du bon en cours ; aucune partie Clients sans bon en cours ou sans client ; même règle hors réseau - Test : documents-bon-courant.spec « client A, puis B, puis bon sans client », « onglet Bon jamais ouvert… », « hors réseau… » ; doc-partages.test
- [x] Section Partages tout en bas, repliée par défaut, nombre affiché, dépliage mémorisé - Test : documents-bon-courant.spec « tout en bas, repliée par défaut… »
- [x] Partage : documents d'entreprise et du client du bon cochables, rien d'un autre client ; page publique : album feuilletable - Test : documents-bon-courant.spec « entreprise et dossier du client du bon… », « page publique… » ; worker test_partage.py
- [x] Vignette d'un PDF = sa 1re page (chauffeur et bureau) - Test : documents-bon-courant.spec « vignettes des PDF = 1re page »
- [x] « Télécharger » : téléchargement direct sur ordinateur (Mac, Windows), feuille de partage sur iPhone / iPad / Android, inconnu = téléchargement ; « Ce document » et « Tous » - Test : file-delivery.test ; visionneuse.spec « ordinateur Mac (Safari)… », « ordinateur Windows (Chrome)… », « iPad… », « mobile avec partage de fichiers… »

## Scanner de documents (10/12/2026, soir) : parcours normal

- [x] Recto, verso, Remplacer : écran de prise de vue dans l'appli (photo, lampe si l'appareil l'annonce, Photothèque, Fichiers ; icônes seules + « i »), puis cadrage (coins détectés, loupe, zoom, pivot ; icônes seules + « i »), puis enregistrement habituel ; caméra refusée ou absente : message en français et choix d'une photo ou d'un fichier - Test : scanner-essai-entrees.spec « chauffeur seul, sans aucun réglage… », « prise de vue : 4 boutons… », « cadrage : icônes seules… » ; scanner-essai.spec ; documents.spec
- [x] Plus d'interrupteur « Nouveau scanner (essai) » dans Réglages - Test : scanner-essai.spec « Réglages : plus d'interrupteur… »
- [x] Sortie aux proportions du format du type (permis, carte conducteur, carte CQC : carte ; AIPR, Autre, documents partagés : A4 ; CACES : A4 ou bande 210 × 99), même photo en biais, « Pivoter » respecté - Test : format-document.test ; scanner-format.spec
- [x] Photo d'origine (avant cadrage) déposée en sauvegarde côté serveur, au chemin de la face, illisible dans l'appli ; hors réseau : envoyée après la face ; PDF : aucune - Test : originaux.test, doc-store.test, data.test ; scanner-originaux.spec ; CI « Stockage - originaux (0055) »

## Règle des bons (11/12/2026, migration 0056 non appliquée)

- [x] « Valider » à la place de « Terminer » (barre de fin, confirmation, bon envoyé ou signé) - Test : regle-bons.spec « bouton Valider » ; fiche.spec ; today.spec
- [x] Valider refusé sans client ou sans date (message, fiche ouverte sur le champ), accepté sans tour ni contact - Test : regle-bons.spec ; completeness.test manquePourValider ; test_0056 valider_exige_client_et_date
- [x] Ouverture : bon en cours le plus ancien, même d'un autre jour et avec tours ; aucun bon neuf le lendemain ; date inchangée signalée en orange - Test : regle-bons.spec « le lendemain » ; test_0056
- [x] Bon préparé par le bureau : dans la liste, jamais ouvert d'office - Test : test_0056 bon_prepare_par_le_bureau

## Démarrage sur réseau faible ou absent (13/12/2026)

- [x] Écran de démarrage (logo, « Ouverture… ») visible tout de suite, clair et sombre - Test : demarrage-reseau.spec
- [x] Configuration gardée sur le téléphone : ouverture immédiate quand le serveur ne répond pas, et hors réseau - Test : demarrage-reseau.spec « appli déjà installée… »
- [x] Au-delà de 6 s : « réseau lent » et « Réessayer », jamais d'effacement ; effacement seulement sur une vraie erreur de fichier - Test : boot-guard.test ; demarrage-reseau.spec
- [x] Session, profil et ouverture du bon : 6 s au plus, puis données du téléphone ; aucun bon créé en plus - Test : session.test ; use-lv-editor.test ; delai-demarrage.test
- [x] iPhone en mode avion, appli déjà ouverte avec réseau, jeton expiré : onglet Bon en moins de 7 s, jamais déconnecté, aucun bon créé ; rien de connu : « Pas de réseau » et « Réessayer » - Test : hors-reseau-iphone.spec (WebKit et Chromium) ; session.test ; delai-demarrage.test

## Bon sur le téléphone (13/12/2026, migration 0057 non appliquée)

- [x] Bon en cours complet (fiche, tours, lignes) sans réseau, après fermeture de l'appli - Test : bon-sur-telephone.spec ; bon-local.test
- [x] Création, modification, suppression de tours et de lignes sans réseau, envoyées au retour sans doublon - Test : bon-sur-telephone.spec ; bon-local.test « rejeu en double »
- [x] Valider sans réseau, bon suivant provisoire, rattachement dans l'ordre - Test : bon-sur-telephone.spec ; bon-local.test
- [x] Le chauffeur a raison sur le bureau - Test : bon-sur-telephone.spec ; bon-local.test
- [x] Saisie refusée mise de côté et dite en clair, jamais bloquante - Test : bon-sur-telephone.spec ; bon-local.test ; outbox.test
- [x] Saisies jamais envoyées sous un autre compte - Test : bon-sur-telephone.spec ; bon-local.test ; outbox.test
- [x] Un seul écran actif - Test : bon-sur-telephone.spec
- [x] Envoi en signature refusé sans réseau - Test : bon-sur-telephone.spec ; sign-launcher.test
