-- ============================================================================
-- À EXÉCUTER MANUELLEMENT APRÈS VALIDATION DE MANU - JAMAIS AUTOMATIQUEMENT
--
-- !! NE PAS EXÉCUTER EN L'ÉTAT (décisions de Manu du 07/12/2026, soir) !!
-- Ce script efface TOUTES les lettres et remet le compteur à 3000. Or Manu veut :
--   - garder TOUS les clients et TOUS les sites (purge_clients / purge_sites
--     restent vides) ;
--   - garder les contacts « romain » et « soudes » (vrais contacts) ;
--   - GARDER les lettres faites par JB et Guillaume : seules les lettres
--     d'essai (Manu, comptes de test) seront effacées.
-- À réécrire avant usage : effacement limité à une liste explicite de lettres
-- (par auteur et / ou ids, issue de l'inventaire par auteur en cours) ; et le
-- compteur ne pourra PAS repartir à 3000 si des numéros KER-03xxx gardés
-- existent (numéro unique) : nouvelle valeur à trancher avec Manu.
-- (hors de supabase/migrations : apply.py ne le voit pas).
--
-- Mise en service réelle : efface TOUTES les lettres d'essai et leurs données
-- (tours, lignes, photos, prestations, liens projets, caches et file PDF, travaux
-- de signature, mémoire des mesures) puis remet le compteur KER à 3000.
-- Référentiels (décision Manu 07/12/2026) : on GARDE ce qu'il a créé et on
-- n'efface QUE les clients / contacts / projets / sites d'une liste EXPLICITE
-- (rien par défaut), validée sur l'inventaire 01_lister_essais.sql (section 7) :
--   SET bon.purge_createurs = 'claude@kerlam.fr,essai@kerlam.fr';  -- e-mails
--   SET bon.purge_clients   = '12,15';                              -- et / ou ids
--   SET bon.purge_contacts  = '';  SET bon.purge_projets = '';  SET bon.purge_sites = '';
-- Un client n'est effacé que si TOUS ses contacts, projets et sites le sont
-- aussi (sinon la suppression en cascade emporterait des fiches gardées : la
-- purge s'arrête et rien n'est fait). Articles, camions, chauffeurs,
-- utilisateurs et journal d'audit : CONSERVÉS.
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

-- Référentiels d'essai : seulement la liste explicite (créateurs et / ou ids).
DO $$
DECLARE
  v_createurs text[] := ARRAY(SELECT lower(btrim(x)) FROM unnest(string_to_array(coalesce(current_setting('bon.purge_createurs', true), ''), ',')) x WHERE btrim(x) <> '');
  v_cl bigint[] := ARRAY(SELECT btrim(x)::bigint FROM unnest(string_to_array(coalesce(current_setting('bon.purge_clients', true), ''), ',')) x WHERE btrim(x) <> '');
  v_ct bigint[] := ARRAY(SELECT btrim(x)::bigint FROM unnest(string_to_array(coalesce(current_setting('bon.purge_contacts', true), ''), ',')) x WHERE btrim(x) <> '');
  v_pr bigint[] := ARRAY(SELECT btrim(x)::bigint FROM unnest(string_to_array(coalesce(current_setting('bon.purge_projets', true), ''), ',')) x WHERE btrim(x) <> '');
  v_si bigint[] := ARRAY(SELECT btrim(x)::bigint FROM unnest(string_to_array(coalesce(current_setting('bon.purge_sites', true), ''), ',')) x WHERE btrim(x) <> '');
  v_bloquant text;
BEGIN
  CREATE TEMP TABLE purge_clients  ON COMMIT DROP AS SELECT id FROM bon.clients  WHERE id = ANY(v_cl) OR lower(created_by) = ANY(v_createurs);
  CREATE TEMP TABLE purge_contacts ON COMMIT DROP AS SELECT id FROM bon.contacts WHERE id = ANY(v_ct) OR lower(created_by) = ANY(v_createurs);
  CREATE TEMP TABLE purge_projets  ON COMMIT DROP AS SELECT id FROM bon.projets  WHERE id = ANY(v_pr) OR lower(created_by) = ANY(v_createurs);
  CREATE TEMP TABLE purge_sites    ON COMMIT DROP AS SELECT id FROM bon.sites    WHERE id = ANY(v_si) OR lower(created_by) = ANY(v_createurs);

  -- Garde-fou : un client effacé ne doit rien emporter de gardé.
  SELECT string_agg(DISTINCT format('client %s', c.id), ', ') INTO v_bloquant
    FROM purge_clients c
   WHERE EXISTS (SELECT 1 FROM bon.contacts x WHERE x.client_id = c.id AND x.id NOT IN (SELECT id FROM purge_contacts))
      OR EXISTS (SELECT 1 FROM bon.projets  x WHERE x.client_id = c.id AND x.id NOT IN (SELECT id FROM purge_projets))
      OR EXISTS (SELECT 1 FROM bon.sites    x WHERE x.client_id = c.id AND x.id NOT IN (SELECT id FROM purge_sites));
  IF v_bloquant IS NOT NULL THEN
    RAISE EXCEPTION 'Purge refusée : % garde(nt) des contacts, projets ou sites conservés (les ajouter à la liste ou garder le client)', v_bloquant;
  END IF;

  DELETE FROM bon.contacts WHERE id IN (SELECT id FROM purge_contacts);
  DELETE FROM bon.projets  WHERE id IN (SELECT id FROM purge_projets);
  DELETE FROM bon.sites    WHERE id IN (SELECT id FROM purge_sites);
  DELETE FROM bon.clients  WHERE id IN (SELECT id FROM purge_clients);
  RAISE NOTICE 'Référentiels effacés : % clients, % contacts, % projets, % sites',
    (SELECT count(*) FROM purge_clients), (SELECT count(*) FROM purge_contacts),
    (SELECT count(*) FROM purge_projets), (SELECT count(*) FROM purge_sites);
END $$;

-- Compteur : la première lettre réelle sera KER-03000.
UPDATE bon.lv_counter SET next_value = 3000 WHERE id = 1;

-- Contrôles (doivent afficher 0 / 0 / 3000).
SELECT (SELECT count(*) FROM bon.lettres_voiture) AS lettres,
       (SELECT count(*) FROM bon.tours)           AS tours,
       (SELECT next_value FROM bon.lv_counter WHERE id = 1) AS compteur;

COMMIT;
