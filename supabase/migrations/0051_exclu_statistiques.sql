-- @migration:     0051_exclu_statistiques
-- @description:   (Manu 09/12/2026 : « Tu peux vider du classement des adresses les infos de
--                 emmanuel kervizic ? C'est que du test ! ») Drapeau « exclu des statistiques »
--                 sur le compte (bon.utilisateurs.exclu_statistiques, modifiable par le bureau
--                 depuis la fiche Utilisateurs, comme les autres champs du compte) ; ajouté EN FIN
--                 de la vue api.utilisateurs (mêmes colonnes, même ordre, mêmes droits).
--                 api.usages_habituels (0050) remplacée : les lettres des comptes exclus ne
--                 comptent plus, pour personne. Aucune lettre supprimée ni modifiée.
--                 Compte n° 1 (Emmanuel KERVIZIC, comptes de test) marqué exclu.
-- @role:          superuser
-- @transactional: true
-- @baseline:      false
-- @down:          voir supabase/down/0051_down.sql

ALTER TABLE bon.utilisateurs ADD COLUMN IF NOT EXISTS exclu_statistiques boolean NOT NULL DEFAULT false;

CREATE OR REPLACE VIEW api.utilisateurs WITH (security_invoker = true) AS
  SELECT utilisateurs.id, utilisateurs.email, utilisateurs.role, utilisateurs.nom, utilisateurs.auth_uid, utilisateurs.actif, utilisateurs.created_at, utilisateurs.updated_at, utilisateurs.exclu_statistiques
    FROM bon.utilisateurs;

UPDATE bon.utilisateurs SET exclu_statistiques = true WHERE id = 1;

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
       -- 0051 : lettres des comptes « exclus des statistiques » (comptes de test) ignorées.
       AND NOT EXISTS (
         SELECT 1 FROM bon.utilisateurs x
          WHERE x.exclu_statistiques
            AND (lower(x.email) = lower(l.owner_email)
                 OR lower(x.email) = lower((SELECT ch.email FROM bon.chauffeurs ch WHERE ch.id = l.chauffeur_id))))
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

NOTIFY pgrst, 'reload schema';
