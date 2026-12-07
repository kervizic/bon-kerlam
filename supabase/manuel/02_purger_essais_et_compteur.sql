-- ============================================================================
-- À EXÉCUTER MANUELLEMENT APRÈS VALIDATION DE MANU - JAMAIS AUTOMATIQUEMENT
-- (hors de supabase/migrations : apply.py ne le voit pas).
--
-- Mise en service réelle : efface TOUTES les lettres d'essai et leurs données
-- (tours, lignes, photos, prestations, liens projets, caches et file PDF, travaux
-- de signature, mémoire des mesures) puis remet le compteur KER à 3000.
-- Les référentiels (clients, contacts, projets, sites, articles, camions,
-- chauffeurs, utilisateurs) et le journal d'audit sont CONSERVÉS.
--
-- Prérequis : sauvegarde complète vérifiée ; inventaire 01_lister_essais.sql
-- montré à Manu et validé ; plus personne ne saisit.
--
-- Lettres SIGNÉES : le verrou d'immuabilité (0027) n'agit que sur les
-- MODIFICATIONS (statut, référence Documenso), pas sur la suppression : elles
-- sont effacées comme les autres. Leurs PDF archivés (bucket lettres-signees)
-- sont mis dans la file de purge des fichiers (bon.storage_purge, traitée par le
-- worker). Les documents côté DOCUMENSO ne sont PAS touchés par ce script : ils
-- restent dans le compte Documenso (suppression éventuelle par l'API ou
-- l'interface Documenso, décision à part).
--
-- Garde-fou : refuse de tourner sans
--   SET bon.purge_essais = 'CONFIRME';
-- dans la même session. Une seule transaction : en cas d'erreur, rien n'est fait.
-- ============================================================================

BEGIN;

DO $$
BEGIN
  IF current_setting('bon.purge_essais', true) IS DISTINCT FROM 'CONFIRME' THEN
    RAISE EXCEPTION 'Purge refusée : faire d''abord SET bon.purge_essais = ''CONFIRME''; (après validation de Manu)';
  END IF;
END $$;

-- Fichiers des PDF signés -> file de purge (le worker les supprime du stockage).
INSERT INTO bon.storage_purge (bucket, path)
SELECT 'lettres-signees', signed_pdf_path
  FROM bon.lettres_voiture
 WHERE signed_pdf_path IS NOT NULL;

-- Travaux de signature (tableau d'identifiants, sans clé étrangère).
DELETE FROM bon.signature_jobs;

-- Lettres : cascade sur tours, lignes, photos (leurs fichiers partent dans la
-- file de purge par le déclencheur de 0033), prestations, liens projets,
-- cache et file de rendu PDF.
DELETE FROM bon.lettres_voiture;

-- Mémoire des mesures apprise pendant les essais.
DELETE FROM bon.derniere_unite;

-- Compteur : la première lettre réelle sera KER-03000.
UPDATE bon.lv_counter SET next_value = 3000 WHERE id = 1;

-- Contrôles (doivent afficher 0 / 0 / 3000).
SELECT (SELECT count(*) FROM bon.lettres_voiture) AS lettres,
       (SELECT count(*) FROM bon.tours)           AS tours,
       (SELECT next_value FROM bon.lv_counter WHERE id = 1) AS compteur;

COMMIT;
