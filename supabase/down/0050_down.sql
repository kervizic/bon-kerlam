-- down 0050_usages_habituels : retire la fonction de compteurs (aucune donnée touchée).
DROP FUNCTION IF EXISTS api.usages_habituels(bigint);
DELETE FROM meta.schema_migrations WHERE version = '0050_usages_habituels';
NOTIFY pgrst, 'reload schema';
