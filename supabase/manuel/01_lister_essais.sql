-- ============================================================================
-- LECTURE SEULE - Inventaire des données d'essai avant la mise en service
-- (chantier numérotation, décision Manu 07/12/2026). Ne modifie rien.
-- À lancer AVEC ACCORD, résultats à montrer à Manu avant 02_purger_essais_et_compteur.sql.
-- ============================================================================

-- 1. Lettres par statut (avec / sans numéro, en corbeille ou non).
SELECT statut,
       (numero IS NOT NULL)   AS numerotee,
       (deleted_at IS NOT NULL) AS en_corbeille,
       count(*), min(numero) AS premier, max(numero) AS dernier,
       min(date_etablissement) AS du, max(date_etablissement) AS au
  FROM bon.lettres_voiture
 GROUP BY 1, 2, 3
 ORDER BY 1, 2, 3;

-- 2. Détail des brouillons (sans numéro) et de la corbeille.
SELECT id, numero, statut, date_etablissement, chauffeur_id, owner_email, client_id,
       deleted_at, deleted_par, created_at
  FROM bon.lettres_voiture
 WHERE numero IS NULL OR deleted_at IS NOT NULL
 ORDER BY created_at;

-- 3. Lettres SIGNÉES (PDF archivé et document Documenso associés).
SELECT id, numero, date_etablissement, signed_pdf_path, documenso_document_id, signature_sent_at
  FROM bon.lettres_voiture
 WHERE statut = 'signee'
 ORDER BY numero;

-- 4. Volumes rattachés (supprimés en cascade avec les lettres).
SELECT (SELECT count(*) FROM bon.tours)          AS tours,
       (SELECT count(*) FROM bon.tour_lignes)    AS lignes,
       (SELECT count(*) FROM bon.ligne_photos)   AS photos,
       (SELECT count(*) FROM bon.lv_prestations) AS prestations,
       (SELECT count(*) FROM bon.lv_projets)     AS liens_projets,
       (SELECT count(*) FROM bon.lv_pdf_cache)   AS pdf_en_cache,
       (SELECT count(*) FROM bon.signature_jobs) AS travaux_signature,
       (SELECT count(*) FROM bon.derniere_unite) AS memoires_mesure;

-- 5. Lettres liées à un projet d'un autre client que le leur.
SELECT lv.id, lv.numero, lv.statut, lv.client_id, p.id AS projet_id, p.nom, p.client_id AS client_du_projet
  FROM bon.lv_projets lp
  JOIN bon.lettres_voiture lv ON lv.id = lp.lv_id
  JOIN bon.projets p ON p.id = lp.projet_id
 WHERE lv.client_id IS DISTINCT FROM p.client_id
 ORDER BY lv.id;

-- 6. Compteur actuel.
SELECT next_value FROM bon.lv_counter WHERE id = 1;

-- 7. Référentiels PAR CRÉATEUR (décision Manu 07/12/2026 : garder ce qu'il a
--    créé, effacer ce qui a été créé pour les essais). Pour chaque créateur :
--    nombre de fiches et nombre de lettres qui s'y rattachent. Manu valide la
--    liste des créateurs (ou des fiches) à effacer avant 02_purger_essais_et_compteur.sql.
SELECT 'client' AS type, coalesce(lower(c.created_by), '(inconnu)') AS createur,
       count(*) AS fiches,
       (SELECT count(*) FROM bon.lettres_voiture lv
         WHERE lv.client_id IN (SELECT id FROM bon.clients x WHERE coalesce(lower(x.created_by), '(inconnu)') = coalesce(lower(c.created_by), '(inconnu)'))
            OR lv.destinataire_client_id IN (SELECT id FROM bon.clients x WHERE coalesce(lower(x.created_by), '(inconnu)') = coalesce(lower(c.created_by), '(inconnu)'))) AS lettres_liees
  FROM bon.clients c GROUP BY 2
UNION ALL
SELECT 'contact', coalesce(lower(ct.created_by), '(inconnu)'), count(*),
       (SELECT count(*) FROM bon.lettres_voiture lv
         WHERE lv.contact_id IN (SELECT id FROM bon.contacts x WHERE coalesce(lower(x.created_by), '(inconnu)') = coalesce(lower(ct.created_by), '(inconnu)')))
  FROM bon.contacts ct GROUP BY 2
UNION ALL
SELECT 'projet', coalesce(lower(p.created_by), '(inconnu)'), count(*),
       (SELECT count(DISTINCT lp.lv_id) FROM bon.lv_projets lp
         WHERE lp.projet_id IN (SELECT id FROM bon.projets x WHERE coalesce(lower(x.created_by), '(inconnu)') = coalesce(lower(p.created_by), '(inconnu)')))
  FROM bon.projets p GROUP BY 2
UNION ALL
SELECT 'site', coalesce(lower(s.created_by), '(inconnu)'), count(*),
       (SELECT count(DISTINCT t.lv_id) FROM bon.tours t
         WHERE t.site_chargement_id IN (SELECT id FROM bon.sites x WHERE coalesce(lower(x.created_by), '(inconnu)') = coalesce(lower(s.created_by), '(inconnu)'))
            OR t.site_dechargement_id IN (SELECT id FROM bon.sites x WHERE coalesce(lower(x.created_by), '(inconnu)') = coalesce(lower(s.created_by), '(inconnu)')))
  FROM bon.sites s GROUP BY 2
ORDER BY 1, 2;

-- 8. Détail des fiches (pour une validation fiche par fiche si besoin).
SELECT 'client' AS type, id, raison_sociale AS nom, created_by FROM bon.clients
UNION ALL SELECT 'contact', id, nom, created_by FROM bon.contacts
UNION ALL SELECT 'projet', id, coalesce(nom, adresse), created_by FROM bon.projets
UNION ALL SELECT 'site', id, nom, created_by FROM bon.sites
ORDER BY 1, 4, 2;
