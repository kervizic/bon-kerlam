-- down 0048_civilite_chauffeur : vue api.chauffeurs remise à l'identique (sans civilité),
-- puis colonne retirée. Aucune autre donnée touchée.
DROP VIEW IF EXISTS api.chauffeurs;
CREATE VIEW api.chauffeurs WITH (security_invoker = true) AS
  SELECT chauffeurs.id, chauffeurs.nom, chauffeurs.tel, chauffeurs.email, chauffeurs.camion_id,
         chauffeurs.fco_echeance, chauffeurs.carte_echeance, chauffeurs.nav_app, chauffeurs.theme,
         chauffeurs.actif, chauffeurs.created_at, chauffeurs.updated_at
    FROM bon.chauffeurs;
ALTER VIEW api.chauffeurs OWNER TO postgres;
GRANT SELECT, INSERT, UPDATE, DELETE ON api.chauffeurs TO authenticated;
GRANT SELECT ON api.chauffeurs TO service_role;
ALTER TABLE bon.chauffeurs DROP COLUMN IF EXISTS civilite;
DELETE FROM meta.schema_migrations WHERE version = '0048_civilite_chauffeur';
NOTIFY pgrst, 'reload schema';
