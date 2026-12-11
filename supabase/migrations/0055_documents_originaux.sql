-- @migration:     0055_documents_originaux
-- @description:   (Manu 10/12/2026, « on peut garder aussi la photo d'origine en backup ? »,
--                 « stockage en BDD uniquement pas sur le tel », « backup que pur les
--                 developeur », « Attaché au doc que le chquffeur voit »)
--                 Photo d'origine (avant cadrage) gardée en sauvegarde côté serveur.
--                 Stockage privé « documents-originaux », même chemin que le fichier
--                 cadré. Dépôt seul pour l'appli ; aucune lecture, liste, modification
--                 ni suppression pour aucun rôle de l'appli (lecture technique par la
--                 clé de service). Supprimé avec la face ou le document (bon.storage_purge).
-- @role:          superuser
-- @transactional: true
-- @baseline:      false
-- @down:          voir supabase/down/0055_down.sql

-- 1. Dépôt autorisé seulement pour une face qui EXISTE ENCORE en base, par un ayant droit.
-- Résultat toujours vrai ou faux (jamais inconnu), y compris sans session.
CREATE OR REPLACE FUNCTION bon.doc_original_ok(p_name text) RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = bon, pg_temp AS $$
  SELECT COALESCE(CASE
    WHEN COALESCE(p_name, '') ~ '^u/[0-9]{1,18}/[0-9a-f-]{36}/[0-9a-f-]{36}\.jpg$' THEN
      (bon.doc_chauffeur_path_owner(p_name) = bon.my_user_id() OR COALESCE(bon.is_admin(), false))
      AND EXISTS (SELECT 1 FROM bon.documents_chauffeur d WHERE p_name IN (d.recto_path, d.verso_path))
    WHEN COALESCE(p_name, '') ~ '^c/[0-9]{1,18}/[0-9a-f-]{36}/[0-9a-f-]{36}\.jpg$' THEN
      COALESCE(bon.is_admin(), false)
      AND EXISTS (SELECT 1 FROM bon.documents_chauffeur d WHERE p_name IN (d.recto_path, d.verso_path))
    WHEN COALESCE(p_name, '') ~ '^d/[0-9a-f-]{36}/[0-9a-f-]{36}\.jpg$' THEN
      COALESCE(bon.is_bureau(), false)
      AND EXISTS (SELECT 1 FROM bon.documents_partages_fichiers f WHERE f.path = p_name)
    ELSE false END, false)
$$;
REVOKE ALL ON FUNCTION bon.doc_original_ok(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION bon.doc_original_ok(text) TO authenticated, service_role;

-- 2. Stockage privé, JPEG seul, 10 Mo.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'storage') THEN
    -- Tolérant (comme 0052) : sur une pile neuve, l'API de stockage n'a pas encore ajouté
    -- ses colonnes ; le stockage est alors à créer par l'API Storage.
    BEGIN
      INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
        VALUES ('documents-originaux', 'documents-originaux', false, 10485760, ARRAY['image/jpeg'])
        ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = 10485760,
                                       allowed_mime_types = ARRAY['image/jpeg'];
    EXCEPTION WHEN OTHERS THEN
      RAISE NOTICE 'Stockage documents-originaux non créé (%) : à créer via l''API Storage.', SQLERRM;
    END;
    DROP POLICY IF EXISTS documents_originaux_insert ON storage.objects;
    CREATE POLICY documents_originaux_insert ON storage.objects FOR INSERT TO authenticated
      WITH CHECK (bucket_id = 'documents-originaux' AND bon.doc_original_ok(name));
    -- Volontairement AUCUNE policy SELECT / UPDATE / DELETE : refus pour tous les rôles de l'appli.
  END IF;
END $$;

-- 3. Suppression liée : quand une face ou un fichier d'album part, son original part aussi.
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
  INSERT INTO bon.storage_purge (bucket, path)
    SELECT 'documents-originaux', p FROM unnest(v_old) AS p WHERE p ~ '\.jpg$' AND p !~ '\.thumb\.jpg$';
  RETURN NULL;
END $function$;

CREATE OR REPLACE FUNCTION bon.trg_documents_partages_fichiers_purge() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'bon', 'pg_temp' AS $function$
BEGIN
  INSERT INTO bon.storage_purge (bucket, path) SELECT 'documents-entreprise', p FROM unnest(bon.doc_chauffeur_objects(OLD.path)) AS p;
  INSERT INTO bon.storage_purge (bucket, path) SELECT 'documents-originaux', OLD.path WHERE OLD.path ~ '\.jpg$';
  RETURN NULL;
END $function$;

NOTIFY pgrst, 'reload schema';
