-- down 0051_exclu_statistiques : fonction de compteurs remise à l'identique de 0050, vue
-- api.utilisateurs sans la colonne, colonne retirée. Aucune lettre touchée.
CREATE OR REPLACE FUNCTION api.usages_habituels(p_chauffeur_id bigint DEFAULT NULL)
  RETURNS TABLE(client_id bigint, type text, ref_id bigint, nb_chauffeur bigint, nb_tous bigint)
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = bon, pg_temp
AS $$
  WITH appelant AS (
    -- Même règle que bon.me() : compte actif avec au moins un rôle.
    SELECT u.roles FROM bon.utilisateurs u
     WHERE lower(u.email) = lower(bon.current_actor()) AND u.actif AND cardinality(u.roles) > 0
     LIMIT 1
  ), ref AS (
    SELECT CASE
             WHEN p_chauffeur_id IS NOT NULL AND 'bureau' = ANY(COALESCE((SELECT roles FROM appelant), '{}'::text[])) THEN p_chauffeur_id
             ELSE (SELECT ch.id FROM bon.chauffeurs ch
                    WHERE lower(ch.email) = lower(bon.current_actor()) ORDER BY ch.id LIMIT 1)
           END AS id
  ), lv AS (
    SELECT l.id, l.client_id, l.chauffeur_id, l.contact_id, l.projet_id
      FROM bon.lettres_voiture l
     WHERE l.deleted_at IS NULL AND l.statut <> 'annulee' AND l.client_id IS NOT NULL
       AND EXISTS (SELECT 1 FROM appelant)
  ), u AS (
    SELECT lv.client_id, 'chargement'::text AS type, t.site_chargement_id AS ref_id, lv.chauffeur_id
      FROM lv JOIN bon.tours t ON t.lv_id = lv.id AND t.deleted_at IS NULL
     WHERE t.site_chargement_id IS NOT NULL
    UNION ALL
    SELECT lv.client_id, 'dechargement', t.site_dechargement_id, lv.chauffeur_id
      FROM lv JOIN bon.tours t ON t.lv_id = lv.id AND t.deleted_at IS NULL
     WHERE t.site_dechargement_id IS NOT NULL
    UNION ALL
    SELECT lv.client_id, 'contact', lv.contact_id, lv.chauffeur_id FROM lv WHERE lv.contact_id IS NOT NULL
    UNION ALL
    SELECT lv.client_id, 'projet', p.projet_id, lv.chauffeur_id
      FROM lv JOIN (SELECT lp.lv_id, lp.projet_id FROM bon.lv_projets lp
                    UNION SELECT l2.id, l2.projet_id FROM bon.lettres_voiture l2 WHERE l2.projet_id IS NOT NULL) p
        ON p.lv_id = lv.id
    UNION ALL
    SELECT lv.client_id, 'client', lv.client_id, lv.chauffeur_id FROM lv
  )
  SELECT u.client_id, u.type, u.ref_id,
         count(*) FILTER (WHERE u.chauffeur_id = (SELECT id FROM ref)) AS nb_chauffeur,
         count(*) AS nb_tous
    FROM u
   GROUP BY u.client_id, u.type, u.ref_id
$$;

DROP VIEW api.utilisateurs;
CREATE VIEW api.utilisateurs WITH (security_invoker = true) AS
  SELECT utilisateurs.id, utilisateurs.email, utilisateurs.role, utilisateurs.nom, utilisateurs.auth_uid, utilisateurs.actif, utilisateurs.created_at, utilisateurs.updated_at
    FROM bon.utilisateurs;
ALTER VIEW api.utilisateurs OWNER TO postgres;
GRANT SELECT, INSERT, UPDATE, DELETE ON api.utilisateurs TO authenticated;
GRANT SELECT ON api.utilisateurs TO service_role, bon_worker;

ALTER TABLE bon.utilisateurs DROP COLUMN IF EXISTS exclu_statistiques;
DELETE FROM meta.schema_migrations WHERE version = '0051_exclu_statistiques';
NOTIFY pgrst, 'reload schema';
