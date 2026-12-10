-- down 0053_documents_partages_chauffeur : revient aux règles de lecture de 0052
-- (tout compte actif lit tous les documents partagés, y compris ceux liés à un chauffeur).
-- Aucune donnée touchée.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'storage') THEN
    DROP POLICY IF EXISTS documents_entreprise_select ON storage.objects;
    CREATE POLICY documents_entreprise_select ON storage.objects FOR SELECT TO authenticated
      USING (bucket_id = 'documents-entreprise' AND bon.is_member());
  END IF;
END $$;
DROP POLICY IF EXISTS documents_partages_select ON bon.documents_partages;
CREATE POLICY documents_partages_select ON bon.documents_partages FOR SELECT TO authenticated
  USING (bon.is_member());
DROP POLICY IF EXISTS documents_partages_fichiers_select ON bon.documents_partages_fichiers;
CREATE POLICY documents_partages_fichiers_select ON bon.documents_partages_fichiers FOR SELECT TO authenticated
  USING (bon.is_member());
DROP FUNCTION IF EXISTS bon.doc_partage_objet_lisible(text);
DROP FUNCTION IF EXISTS bon.doc_partage_doc_lisible(uuid);
DROP FUNCTION IF EXISTS bon.doc_partage_lisible(bigint);
DELETE FROM meta.schema_migrations WHERE version = '0053_documents_partages_chauffeur';
NOTIFY pgrst, 'reload schema';
