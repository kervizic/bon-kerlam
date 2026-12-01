-- @migration:     0038_beta382_documents_fiche_chauffeur
-- @description:   (beta.38.2) Documents rattachés à une FICHE CHAUFFEUR sans compte de
--                 connexion (ex. un chauffeur qui n'a pas accès à l'appli) : colonne
--                 documents_chauffeur.chauffeur_id ; un document appartient SOIT à un
--                 compte (owner_id, inchangé) SOIT à une fiche (chauffeur_id). Fichiers
--                 de fiche : c/<chauffeur_id>/<doc>/<fichier>. RLS : propriétaire avec
--                 compte comme avant ; documents de fiche = admin seul ; bureau sans
--                 admin et anon refusés. Additive, rejouable, down fourni (garde-fou).
-- @role:          superuser
-- @transactional: true
-- @baseline:      false
-- @down:          voir supabase/down/0038_down.sql

-- 1. Colonne + propriétaire unique (compte XOR fiche).
ALTER TABLE bon.documents_chauffeur
  ADD COLUMN IF NOT EXISTS chauffeur_id bigint REFERENCES bon.chauffeurs(id) ON DELETE CASCADE;
ALTER TABLE bon.documents_chauffeur ALTER COLUMN owner_id DROP NOT NULL;
CREATE INDEX IF NOT EXISTS documents_chauffeur_fiche_idx ON bon.documents_chauffeur (chauffeur_id)
  WHERE chauffeur_id IS NOT NULL;

-- 2. Chemins : fiche (c/<id>/…) en plus des comptes (u/<id>/…).
CREATE OR REPLACE FUNCTION bon.doc_chauffeur_path_fiche(p_name text) RETURNS bigint
  LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN p_name ~ '^c/[0-9]{1,18}/[0-9a-f-]{36}/[0-9a-f-]{36}(\.thumb\.jpg|\.jpg|\.pdf)$'
    THEN split_part(p_name, '/', 2)::bigint END
$$;
GRANT EXECUTE ON FUNCTION bon.doc_chauffeur_path_fiche(text) TO authenticated, service_role;

-- 3. Cohérence (remplace la version 0034) : propriétaire unique, immuable ; chemins
--    selon le propriétaire ; plafond 40 documents par compte OU par fiche.
CREATE OR REPLACE FUNCTION bon.trg_documents_chauffeur_check() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = bon, pg_temp AS $$
DECLARE
  v_n int;
  v_prefix text;
BEGIN
  -- Document de fiche : jamais de compte propriétaire (le défaut owner_id = moi est annulé).
  IF NEW.chauffeur_id IS NOT NULL THEN
    NEW.owner_id := NULL;
  END IF;
  IF NEW.owner_id IS NULL AND NEW.chauffeur_id IS NULL THEN
    RAISE EXCEPTION 'Document sans propriétaire.' USING ERRCODE = 'check_violation';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NEW.owner_id IS DISTINCT FROM OLD.owner_id OR NEW.id IS DISTINCT FROM OLD.id
       OR NEW.chauffeur_id IS DISTINCT FROM OLD.chauffeur_id THEN
      RAISE EXCEPTION 'Propriétaire ou identifiant non modifiable.' USING ERRCODE = 'check_violation';
    END IF;
    NEW.created_at := OLD.created_at;
    NEW.updated_at := now();
  END IF;
  NEW.libelle := nullif(btrim(NEW.libelle), '');
  NEW.numero := nullif(btrim(NEW.numero), '');
  v_prefix := CASE WHEN NEW.chauffeur_id IS NOT NULL THEN 'c/' || NEW.chauffeur_id ELSE 'u/' || NEW.owner_id END;
  IF NEW.recto_path IS NULL
     OR NEW.recto_path !~ ('^' || v_prefix || '/' || NEW.id::text || '/[0-9a-f-]{36}\.(jpg|pdf)$')
     OR (NEW.verso_path IS NOT NULL
         AND NEW.verso_path !~ ('^' || v_prefix || '/' || NEW.id::text || '/[0-9a-f-]{36}\.(jpg|pdf)$'))
     OR NEW.verso_path = NEW.recto_path THEN
    RAISE EXCEPTION 'Chemin de document incohérent.' USING ERRCODE = 'check_violation';
  END IF;
  IF TG_OP = 'INSERT' THEN
    PERFORM pg_advisory_xact_lock(hashtextextended('documents_chauffeur:' || v_prefix, 0));
    SELECT count(*) INTO v_n FROM bon.documents_chauffeur
     WHERE (NEW.chauffeur_id IS NOT NULL AND chauffeur_id = NEW.chauffeur_id)
        OR (NEW.chauffeur_id IS NULL AND owner_id = NEW.owner_id);
    IF v_n >= 40 THEN
      RAISE EXCEPTION 'Maximum 40 documents par personne.' USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END $$;

-- 4. Vue api (SELECT * figé) : recréée pour exposer chauffeur_id.
CREATE OR REPLACE VIEW api.documents_chauffeur WITH (security_invoker = true) AS
  SELECT * FROM bon.documents_chauffeur;

-- 5. RLS : inchangée dans sa forme (owner_id = moi OR admin). Un document de fiche
--    (owner_id NULL) n'est donc visible / modifiable que par l'admin.

-- 6. Storage : dépôt dans c/<fiche>/… = admin seul.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'storage') THEN
    BEGIN
      DROP POLICY IF EXISTS documents_chauffeurs_insert ON storage.objects;
      CREATE POLICY documents_chauffeurs_insert ON storage.objects FOR INSERT TO authenticated
        WITH CHECK (bucket_id = 'documents-chauffeurs' AND (
          (bon.doc_chauffeur_path_owner(name) IS NOT NULL
            AND (bon.doc_chauffeur_path_owner(name) = bon.my_user_id() OR bon.is_admin()))
          OR (bon.doc_chauffeur_path_fiche(name) IS NOT NULL AND bon.is_admin())));
      DROP POLICY IF EXISTS documents_chauffeurs_select ON storage.objects;
      CREATE POLICY documents_chauffeurs_select ON storage.objects FOR SELECT TO authenticated
        USING (bucket_id = 'documents-chauffeurs'
          AND (bon.doc_chauffeur_path_owner(name) = bon.my_user_id() OR bon.is_admin()));
    EXCEPTION WHEN OTHERS THEN
      RAISE NOTICE 'Policies storage documents-chauffeurs non posées (%) : à (re)créer au déploiement.', SQLERRM;
    END;
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
