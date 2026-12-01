-- down 0037_beta381_documents_admin_ecriture : l'admin repasse en lecture +
-- suppression (état 0034). Les documents déjà ajoutés par l'admin sont conservés
-- (ils appartiennent au chauffeur, qui les voit et les gère dans « Mes documents »).

DROP POLICY IF EXISTS documents_chauffeur_insert ON bon.documents_chauffeur;
CREATE POLICY documents_chauffeur_insert ON bon.documents_chauffeur FOR INSERT TO authenticated
  WITH CHECK (owner_id = bon.my_user_id());

DROP POLICY IF EXISTS documents_chauffeur_update ON bon.documents_chauffeur;
CREATE POLICY documents_chauffeur_update ON bon.documents_chauffeur FOR UPDATE TO authenticated
  USING (owner_id = bon.my_user_id()) WITH CHECK (owner_id = bon.my_user_id());

DROP FUNCTION IF EXISTS api.documents_compte_chauffeur(bigint);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'storage') THEN
    BEGIN
      DROP POLICY IF EXISTS documents_chauffeurs_insert ON storage.objects;
      CREATE POLICY documents_chauffeurs_insert ON storage.objects FOR INSERT TO authenticated
        WITH CHECK (bucket_id = 'documents-chauffeurs'
          AND bon.doc_chauffeur_path_owner(name) = bon.my_user_id());
    EXCEPTION WHEN OTHERS THEN
      RAISE NOTICE 'Policy storage documents_chauffeurs_insert non restaurée (%).', SQLERRM;
    END;
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
