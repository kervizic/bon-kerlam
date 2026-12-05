# Décisions (front React web/)

## Scanner de documents : moteur maison conservé (Manu, 05/12/2026)

- Essai jscanify + OpenCV.js (@techstark/opencv-js 5.0.0-release.1) : morceau de 15,6 Mo (3,95 Mo gzip), plus de 5 s de chargement à la première ouverture, détection en échec dans l'appli sur l'image de test (initialisation du module Emscripten), et le paquet npm jscanify tire un module natif (`canvas`).
- Banc d'essai hors appli (11 images, dont 10 photos jscanify) : jscanify 10/11 bons contours, maison 7/11, 40 à 130 ms par image pour les deux.
- Décision : on garde le scanner maison porté de front/ (détection, 4 coins ajustables, « Pleine image », 3000 px de travail). Rien d'OpenCV ni de jscanify dans les dépendances, le bundle ou le service worker.
