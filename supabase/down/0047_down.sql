-- down 0047_partage_documents : retire le partage par QR / lien (aucune autre table
-- touchée ; les documents et leurs fichiers ne sont pas concernés).
DROP TABLE IF EXISTS bon.partages_journal;
DROP TABLE IF EXISTS bon.partages_documents;
DELETE FROM meta.schema_migrations WHERE version = '0047_partage_documents';
