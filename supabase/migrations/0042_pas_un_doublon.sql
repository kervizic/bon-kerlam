-- @migration:     0042_pas_un_doublon
-- @description:   (décision Manu 07/12/2026) « Pas un doublon » : table des paires
--                 écartées (clients, sites), exclues des vues api.doublons_clients
--                 et api.doublons_sites (définitions de 0022 à l'identique + filtre).
--                 Réservé au BUREAU (écarter, rétablir, lister). Une paire est
--                 rangée (plus petit id, plus grand id) : l'ordre de saisie est
--                 indifférent. Additive, rejouable.
-- @role:          superuser
-- @transactional: true
-- @baseline:      false
-- @down:          voir supabase/down/0042_down.sql

CREATE TABLE IF NOT EXISTS bon.doublons_ecartes (
  type        text   NOT NULL CHECK (type IN ('client', 'site')),
  id_min      bigint NOT NULL,
  id_max      bigint NOT NULL,
  par         text   DEFAULT bon.current_actor(),
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (type, id_min, id_max),
  CHECK (id_min < id_max)
);
ALTER TABLE bon.doublons_ecartes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS doublons_ecartes_select ON bon.doublons_ecartes;
CREATE POLICY doublons_ecartes_select ON bon.doublons_ecartes FOR SELECT TO authenticated
  USING (bon.is_member());
GRANT SELECT ON bon.doublons_ecartes TO authenticated, service_role;
-- Écriture uniquement par les fonctions ci-dessous (bureau).

-- Vues de 0022, avec exclusion des paires écartées.
CREATE OR REPLACE VIEW api.doublons_clients WITH (security_invoker = true) AS
  SELECT a.id AS id_a, a.raison_sociale AS nom_a,
         b.id AS id_b, b.raison_sociale AS nom_b,
         (a.siren IS NOT NULL AND a.siren = b.siren)              AS meme_siren,
         similarity(a.raison_sociale, b.raison_sociale)           AS score_nom,
         EXISTS (SELECT 1 FROM bon.client_adresses xa
                   JOIN bon.client_adresses xb ON lower(trim(xa.adresse)) = lower(trim(xb.adresse))
                  WHERE xa.client_id = a.id AND xb.client_id = b.id
                    AND COALESCE(xa.adresse,'') <> '')             AS meme_adresse
    FROM bon.clients a
    JOIN bon.clients b ON a.id < b.id
   WHERE a.merged_into_id IS NULL AND b.merged_into_id IS NULL
     AND a.actif AND b.actif
     AND ( (a.siren IS NOT NULL AND a.siren = b.siren)
        OR similarity(a.raison_sociale, b.raison_sociale) >= 0.45 )
     AND NOT EXISTS (SELECT 1 FROM bon.doublons_ecartes x
                      WHERE x.type = 'client' AND x.id_min = a.id AND x.id_max = b.id);
GRANT SELECT ON api.doublons_clients TO authenticated, service_role;

-- Paires de sites actifs : nom proche, OU GPS proches (< 120 m),
-- OU adresse identique. Exclut les sites déjà rattachés à la même société.
CREATE OR REPLACE VIEW api.doublons_sites WITH (security_invoker = true) AS
  SELECT a.id AS id_a, a.nom AS nom_a, b.id AS id_b, b.nom AS nom_b,
         similarity(a.nom, b.nom) AS score_nom,
         CASE WHEN a.lat IS NOT NULL AND b.lat IS NOT NULL
              THEN bon.haversine_m(a.lat, a.lon, b.lat, b.lon) END AS distance_m,
         (lower(trim(COALESCE(a.adresse,''))) = lower(trim(COALESCE(b.adresse,'')))
          AND COALESCE(a.adresse,'') <> '')                        AS meme_adresse
    FROM bon.sites a
    JOIN bon.sites b ON a.id < b.id
   WHERE a.merged_into_id IS NULL AND b.merged_into_id IS NULL
     AND a.statut = 'actif' AND b.statut = 'actif'
     AND COALESCE(a.societe_id, -1) <> COALESCE(b.societe_id, -2)
     AND ( similarity(a.nom, b.nom) >= 0.45
        OR (lower(trim(COALESCE(a.adresse,''))) = lower(trim(COALESCE(b.adresse,'')))
            AND COALESCE(a.adresse,'') <> '')
        OR (a.lat IS NOT NULL AND b.lat IS NOT NULL
            AND bon.haversine_m(a.lat, a.lon, b.lat, b.lon) < 120) )
     AND NOT EXISTS (SELECT 1 FROM bon.doublons_ecartes x
                      WHERE x.type = 'site' AND x.id_min = a.id AND x.id_max = b.id);
GRANT SELECT ON api.doublons_sites TO authenticated, service_role;

-- Écarter / rétablir une paire (bureau seulement).
CREATE OR REPLACE FUNCTION bon.doublon_ecarter(p_type text, p_id_a bigint, p_id_b bigint)
  RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = bon, pg_temp AS $$
BEGIN
  IF NOT bon.is_bureau() THEN
    RAISE EXCEPTION 'Réservé au bureau' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_type NOT IN ('client', 'site') OR p_id_a IS NULL OR p_id_b IS NULL OR p_id_a = p_id_b THEN
    RAISE EXCEPTION 'Paire invalide';
  END IF;
  INSERT INTO bon.doublons_ecartes (type, id_min, id_max)
  VALUES (p_type, least(p_id_a, p_id_b), greatest(p_id_a, p_id_b))
  ON CONFLICT DO NOTHING;
  RETURN jsonb_build_object('type', p_type, 'id_min', least(p_id_a, p_id_b), 'id_max', greatest(p_id_a, p_id_b), 'ecartee', true);
END $$;

CREATE OR REPLACE FUNCTION bon.doublon_retablir(p_type text, p_id_a bigint, p_id_b bigint)
  RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = bon, pg_temp AS $$
BEGIN
  IF NOT bon.is_bureau() THEN
    RAISE EXCEPTION 'Réservé au bureau' USING ERRCODE = 'insufficient_privilege';
  END IF;
  DELETE FROM bon.doublons_ecartes
   WHERE type = p_type AND id_min = least(p_id_a, p_id_b) AND id_max = greatest(p_id_a, p_id_b);
  RETURN jsonb_build_object('type', p_type, 'id_min', least(p_id_a, p_id_b), 'id_max', greatest(p_id_a, p_id_b), 'ecartee', false);
END $$;
REVOKE ALL ON FUNCTION bon.doublon_ecarter(text, bigint, bigint), bon.doublon_retablir(text, bigint, bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bon.doublon_ecarter(text, bigint, bigint), bon.doublon_retablir(text, bigint, bigint)
  TO authenticated, service_role;

-- API : actions + liste des paires écartées (avec les noms, pour « rétablir »).
CREATE OR REPLACE FUNCTION api.doublon_ecarter(p_type text, p_id_a bigint, p_id_b bigint)
  RETURNS jsonb LANGUAGE sql AS $$ SELECT bon.doublon_ecarter(p_type, p_id_a, p_id_b) $$;
CREATE OR REPLACE FUNCTION api.doublon_retablir(p_type text, p_id_a bigint, p_id_b bigint)
  RETURNS jsonb LANGUAGE sql AS $$ SELECT bon.doublon_retablir(p_type, p_id_a, p_id_b) $$;
GRANT EXECUTE ON FUNCTION api.doublon_ecarter(text, bigint, bigint), api.doublon_retablir(text, bigint, bigint)
  TO authenticated, service_role;

CREATE OR REPLACE VIEW api.doublons_ecartes WITH (security_invoker = true) AS
  SELECT x.type, x.id_min, x.id_max, x.par, x.created_at,
         CASE x.type WHEN 'client' THEN ca.raison_sociale ELSE sa.nom END AS nom_min,
         CASE x.type WHEN 'client' THEN cb.raison_sociale ELSE sb.nom END AS nom_max
    FROM bon.doublons_ecartes x
    LEFT JOIN bon.clients ca ON x.type = 'client' AND ca.id = x.id_min
    LEFT JOIN bon.clients cb ON x.type = 'client' AND cb.id = x.id_max
    LEFT JOIN bon.sites   sa ON x.type = 'site'   AND sa.id = x.id_min
    LEFT JOIN bon.sites   sb ON x.type = 'site'   AND sb.id = x.id_max;
GRANT SELECT ON api.doublons_ecartes TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
