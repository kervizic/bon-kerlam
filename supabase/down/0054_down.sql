-- down 0054_utilisateurs_roles : retire roles de la vue api.utilisateurs (définition de 0051).
-- Une vue ne perd pas de colonne par CREATE OR REPLACE : on la recrée, avec les mêmes droits.
-- Aucune donnée touchée.
DROP VIEW IF EXISTS api.utilisateurs;
CREATE VIEW api.utilisateurs WITH (security_invoker = true) AS
  SELECT utilisateurs.id, utilisateurs.email, utilisateurs.role, utilisateurs.nom, utilisateurs.auth_uid,
         utilisateurs.actif, utilisateurs.created_at, utilisateurs.updated_at, utilisateurs.exclu_statistiques
    FROM bon.utilisateurs;
ALTER VIEW api.utilisateurs OWNER TO postgres;
REVOKE ALL ON api.utilisateurs FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON api.utilisateurs TO authenticated;
GRANT SELECT ON api.utilisateurs TO service_role;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'bon_worker') THEN
    GRANT SELECT ON api.utilisateurs TO bon_worker;
  END IF;
END $$;
DELETE FROM meta.schema_migrations WHERE version = '0054_utilisateurs_roles';
NOTIFY pgrst, 'reload schema';
