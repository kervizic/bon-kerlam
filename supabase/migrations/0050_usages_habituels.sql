-- @migration:     0050_usages_habituels
-- @description:   (Manu 09/12/2026 : « toujours les plus utilisés dans la liste », « les plus
--                 utilisés par le chauffeur pour le client », « sur tous les bons de ce client »,
--                 « mutualiser par client les chauffeurs ») Fonction de COMPTEURS en lecture
--                 seule : pour chaque client, nombre d'usages des sites de chargement / de
--                 déchargement, contacts, projets (et des clients eux-mêmes), pour le chauffeur
--                 de référence (nb_chauffeur) et pour tous les chauffeurs (nb_tous). Ne renvoie
--                 JAMAIS le contenu d'une lettre : seulement (client, type, identifiant, deux
--                 nombres). Lettres supprimées et annulées exclues ; adresses sans site jamais
--                 comptées. Chauffeur de référence : celui de l'appelant ; un compte bureau
--                 peut demander celui d'une lettre (p_chauffeur_id). ADDITIVE : aucune table,
--                 vue ni fonction existante modifiée.
-- @role:          superuser
-- @transactional: true
-- @baseline:      false
-- @down:          voir supabase/down/0050_down.sql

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

ALTER FUNCTION api.usages_habituels(bigint) OWNER TO postgres;
REVOKE ALL ON FUNCTION api.usages_habituels(bigint) FROM PUBLIC;
REVOKE ALL ON FUNCTION api.usages_habituels(bigint) FROM anon;
GRANT EXECUTE ON FUNCTION api.usages_habituels(bigint) TO authenticated;

NOTIFY pgrst, 'reload schema';
