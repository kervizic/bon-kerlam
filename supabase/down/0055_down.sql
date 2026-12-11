-- down 0055_documents_originaux : retire le dépôt des originaux et rend aux déclencheurs de
-- suppression leur texte d'avant (0034 / 0052). Aucune donnée de l'appli touchée.
-- Le stockage « documents-originaux » et ses objets sont laissés en place (privés,
-- illisibles par l'appli) : le stockage protège la suppression en SQL ; à vider puis
-- supprimer par l'API Storage, sur décision de Manu.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'storage') THEN
    DROP POLICY IF EXISTS documents_originaux_insert ON storage.objects;
  END IF;
END $$;
CREATE OR REPLACE FUNCTION bon.trg_documents_chauffeur_purge() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'bon', 'pg_temp' AS $function$
DECLARE v_old text[] := '{}'::text[];
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_old := bon.doc_chauffeur_objects(OLD.recto_path) || bon.doc_chauffeur_objects(OLD.verso_path);
  ELSE
    IF OLD.recto_path IS DISTINCT FROM NEW.recto_path THEN v_old := v_old || bon.doc_chauffeur_objects(OLD.recto_path); END IF;
    IF OLD.verso_path IS DISTINCT FROM NEW.verso_path THEN v_old := v_old || bon.doc_chauffeur_objects(OLD.verso_path); END IF;
  END IF;
  INSERT INTO bon.storage_purge (bucket, path) SELECT 'documents-chauffeurs', p FROM unnest(v_old) AS p;
  RETURN NULL;
END $function$;
CREATE OR REPLACE FUNCTION bon.trg_documents_partages_fichiers_purge() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'bon', 'pg_temp' AS $function$
BEGIN
  INSERT INTO bon.storage_purge (bucket, path) SELECT 'documents-entreprise', p FROM unnest(bon.doc_chauffeur_objects(OLD.path)) AS p;
  RETURN NULL;
END $function$;
DROP FUNCTION IF EXISTS bon.doc_original_ok(text);
DELETE FROM meta.schema_migrations WHERE version = '0055_documents_originaux';
NOTIFY pgrst, 'reload schema';
