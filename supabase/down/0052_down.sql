-- down 0052_documents_partages : retire les documents d'entreprise et de clients.
-- ATTENTION : supprime les lignes (sauvegarde avant application obligatoire). Les objets
-- du bucket « documents-entreprise » ne sont PAS effacés ici (privé, plus référencé) :
-- à vider via l'API Storage si besoin.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'storage') THEN
    BEGIN
      DROP POLICY IF EXISTS documents_entreprise_select ON storage.objects;
      DROP POLICY IF EXISTS documents_entreprise_insert ON storage.objects;
    EXCEPTION WHEN OTHERS THEN
      RAISE NOTICE 'Policies storage documents-entreprise non retirées (%).', SQLERRM;
    END;
  END IF;
END $$;
DROP VIEW IF EXISTS api.documents_partages_fichiers;
DROP VIEW IF EXISTS api.documents_partages;
DROP TABLE IF EXISTS bon.documents_partages_fichiers;
DROP TABLE IF EXISTS bon.documents_partages;
DROP FUNCTION IF EXISTS bon.trg_documents_partages_fichiers_purge();
DROP FUNCTION IF EXISTS bon.trg_documents_partages_fichiers_check();
DROP FUNCTION IF EXISTS bon.trg_documents_partages_check();
DROP FUNCTION IF EXISTS bon.doc_partage_objet_ok(text);
DROP FUNCTION IF EXISTS bon.client_effectif(bigint);
DROP FUNCTION IF EXISTS bon.doc_partage_path_ok(text, uuid);
DELETE FROM meta.schema_migrations WHERE version = '0052_documents_partages';
NOTIFY pgrst, 'reload schema';
