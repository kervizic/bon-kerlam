-- down 0042_pas_un_doublon : vues de 0022 à l'identique, puis retrait de la table
-- et des fonctions (les paires écartées sont perdues : elles réapparaissent).
DROP VIEW IF EXISTS api.doublons_ecartes;
DROP FUNCTION IF EXISTS api.doublon_ecarter(text, bigint, bigint);
DROP FUNCTION IF EXISTS api.doublon_retablir(text, bigint, bigint);
DROP FUNCTION IF EXISTS bon.doublon_ecarter(text, bigint, bigint);
DROP FUNCTION IF EXISTS bon.doublon_retablir(text, bigint, bigint);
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
        OR similarity(a.raison_sociale, b.raison_sociale) >= 0.45 );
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
            AND bon.haversine_m(a.lat, a.lon, b.lat, b.lon) < 120) );
GRANT SELECT ON api.doublons_sites TO authenticated, service_role;
DROP TABLE IF EXISTS bon.doublons_ecartes;
NOTIFY pgrst, 'reload schema';
