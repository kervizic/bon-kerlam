-- down 0038_beta382_documents_fiche_chauffeur : retire les documents de FICHE chauffeur.
-- GARDE-FOU : échoue s'il existe des documents de fiche (ils seraient perdus) : les
-- supprimer d'abord (DELETE -> file de purge storage) sur décision explicite.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM bon.documents_chauffeur WHERE chauffeur_id IS NOT NULL) THEN
    RAISE EXCEPTION 'down 0038 refusé : des documents sont rattachés à des fiches chauffeur';
  END IF;
END $$;

-- 1. Contrôle : version 0034.
CREATE OR REPLACE FUNCTION bon.trg_documents_chauffeur_check() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = bon, pg_temp AS $$
DECLARE
  v_n int;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.owner_id IS DISTINCT FROM OLD.owner_id OR NEW.id IS DISTINCT FROM OLD.id THEN
      RAISE EXCEPTION 'Propriétaire ou identifiant non modifiable.' USING ERRCODE = 'check_violation';
    END IF;
    NEW.created_at := OLD.created_at;
    NEW.updated_at := now();
  END IF;
  NEW.libelle := nullif(btrim(NEW.libelle), '');
  NEW.numero := nullif(btrim(NEW.numero), '');
  IF NOT bon.doc_chauffeur_path_ok(NEW.recto_path, NEW.owner_id, NEW.id)
     OR (NEW.verso_path IS NOT NULL AND NOT bon.doc_chauffeur_path_ok(NEW.verso_path, NEW.owner_id, NEW.id))
     OR NEW.verso_path = NEW.recto_path THEN
    RAISE EXCEPTION 'Chemin de document incohérent.' USING ERRCODE = 'check_violation';
  END IF;
  IF TG_OP = 'INSERT' THEN
    PERFORM pg_advisory_xact_lock(hashtextextended('documents_chauffeur', NEW.owner_id));
    SELECT count(*) INTO v_n FROM bon.documents_chauffeur WHERE owner_id = NEW.owner_id;
    IF v_n >= 40 THEN
      RAISE EXCEPTION 'Maximum 40 documents par personne.' USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END $$;


-- 2. Storage : policies 0037.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'storage') THEN
    BEGIN
      DROP POLICY IF EXISTS documents_chauffeurs_insert ON storage.objects;
      CREATE POLICY documents_chauffeurs_insert ON storage.objects FOR INSERT TO authenticated
        WITH CHECK (bucket_id = 'documents-chauffeurs'
          AND bon.doc_chauffeur_path_owner(name) IS NOT NULL
          AND (bon.doc_chauffeur_path_owner(name) = bon.my_user_id() OR bon.is_admin()));
    EXCEPTION WHEN OTHERS THEN
      RAISE NOTICE 'Policy storage non restaurée (%).', SQLERRM;
    END;
  END IF;
END $$;

-- 3. Colonne (la vue api en dépend : recréée après).
DROP VIEW IF EXISTS api.documents_chauffeur;
DROP INDEX IF EXISTS bon.documents_chauffeur_fiche_idx;
ALTER TABLE bon.documents_chauffeur DROP COLUMN IF EXISTS chauffeur_id;
ALTER TABLE bon.documents_chauffeur ALTER COLUMN owner_id SET NOT NULL;
DROP FUNCTION IF EXISTS bon.doc_chauffeur_path_fiche(text);
CREATE OR REPLACE VIEW api.documents_chauffeur WITH (security_invoker = true) AS
  SELECT * FROM bon.documents_chauffeur;
ALTER VIEW api.documents_chauffeur OWNER TO postgres;
REVOKE ALL ON api.documents_chauffeur FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON api.documents_chauffeur TO authenticated;
GRANT SELECT ON api.documents_chauffeur TO service_role;

NOTIFY pgrst, 'reload schema';
