-- @migration:     0052_documents_partages
-- @description:   Documents d'ENTREPRISE et de CLIENTS (accord de Manu, 10/12/2026) : licences de
--                 transport (un ALBUM de fichiers feuilletés dans la visionneuse), DUER, récépissé
--                 de transport de déchets ; dossiers clients (chartes, protocoles de sécurité, plans
--                 de prévention, conditions d'accès, attestations de louageur rattachées à un
--                 chauffeur ET à un client). Lecture : tout compte actif (chauffeur ou bureau) ;
--                 écriture : bureau seul. Stockage privé « documents-entreprise » comme les
--                 documents chauffeur ; objets retirés via la file bon.storage_purge (0033).
--                 Additive, rejouable, sans impact sur les lettres, le PDF ni les mails.
-- @role:          superuser
-- @transactional: true
-- @baseline:      false
-- @down:          voir supabase/down/0052_down.sql

-- 1. Documents ---------------------------------------------------------------------
-- portee = 'entreprise' (licences, DUER, récépissé…) ou 'client' (dossier d'un client).
-- Modèle indépendant du menu : il servira tel quel au futur « Entreprise > Documents ».
CREATE TABLE IF NOT EXISTS bon.documents_partages (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  portee         text NOT NULL CHECK (portee IN ('entreprise', 'client')),
  client_id      bigint REFERENCES bon.clients(id) ON DELETE CASCADE,
  chauffeur_id   bigint REFERENCES bon.chauffeurs(id) ON DELETE SET NULL,
  type           text NOT NULL CHECK (type IN (
                   'licence_transport', 'duer', 'recepisse_dechets',
                   'charte', 'protocole_securite', 'plan_prevention', 'acces_site',
                   'attestation_louageur', 'autre')),
  libelle        text CHECK (libelle IS NULL OR char_length(libelle) <= 80),
  date_document  date,
  expiration     date,
  created_by     text NOT NULL DEFAULT bon.current_actor(),
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  -- Un document de client a un client ; un document d'entreprise n'en a pas.
  CONSTRAINT documents_partages_client_ck CHECK ((portee = 'client') = (client_id IS NOT NULL)),
  -- Types d'entreprise / types de client.
  CONSTRAINT documents_partages_type_ck CHECK (
    (portee = 'entreprise' AND type IN ('licence_transport', 'duer', 'recepisse_dechets', 'autre'))
    OR (portee = 'client' AND type IN ('charte', 'protocole_securite', 'plan_prevention', 'acces_site',
                                       'attestation_louageur', 'autre'))),
  -- Le chauffeur ne sert qu'aux attestations de louageur (« affilier à un chauffeur et un client »).
  CONSTRAINT documents_partages_chauffeur_ck CHECK (chauffeur_id IS NULL OR type = 'attestation_louageur'),
  -- « Autre » : un libellé est obligatoire.
  CONSTRAINT documents_partages_libelle_ck CHECK (type <> 'autre' OR libelle IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS documents_partages_client_idx ON bon.documents_partages (client_id);

-- 2. Fichiers (album) : un document = 1..30 fichiers, dans l'ordre de feuilletage. -----
-- Chemin storage : d/<document_id>/<uuid fichier>.jpg|pdf (+ .thumb.jpg pour une image).
CREATE TABLE IF NOT EXISTS bon.documents_partages_fichiers (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id  uuid NOT NULL REFERENCES bon.documents_partages(id) ON DELETE CASCADE,
  ordre        integer NOT NULL DEFAULT 0 CHECK (ordre >= 0),
  path         text NOT NULL UNIQUE,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS documents_partages_fichiers_doc_idx
  ON bon.documents_partages_fichiers (document_id, ordre);

CREATE OR REPLACE FUNCTION bon.doc_partage_path_ok(p_path text, p_doc uuid)
  RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT p_path IS NOT NULL AND p_path ~ ('^d/' || p_doc::text || '/[0-9a-f-]{36}\.(jpg|pdf)$')
$$;
-- Chemin valide d'un objet du bucket (fichier ou miniature).
CREATE OR REPLACE FUNCTION bon.doc_partage_objet_ok(p_name text)
  RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT p_name ~ '^d/[0-9a-f-]{36}/[0-9a-f-]{36}(\.thumb\.jpg|\.jpg|\.pdf)$'
$$;
GRANT EXECUTE ON FUNCTION bon.doc_partage_path_ok(text, uuid), bon.doc_partage_objet_ok(text)
  TO authenticated, service_role;

-- 3. Cohérence -----------------------------------------------------------------------
CREATE OR REPLACE FUNCTION bon.trg_documents_partages_check() RETURNS trigger
  LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.id IS DISTINCT FROM OLD.id THEN
      RAISE EXCEPTION 'Identifiant non modifiable.' USING ERRCODE = 'check_violation';
    END IF;
    NEW.created_at := OLD.created_at;
    NEW.created_by := OLD.created_by;
    NEW.updated_at := now();
  END IF;
  NEW.libelle := nullif(btrim(NEW.libelle), '');
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_documents_partages_check ON bon.documents_partages;
CREATE TRIGGER trg_documents_partages_check BEFORE INSERT OR UPDATE ON bon.documents_partages
  FOR EACH ROW EXECUTE FUNCTION bon.trg_documents_partages_check();

CREATE OR REPLACE FUNCTION bon.trg_documents_partages_fichiers_check() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = bon, pg_temp AS $$
DECLARE
  v_n int;
BEGIN
  IF TG_OP = 'UPDATE' AND (NEW.document_id IS DISTINCT FROM OLD.document_id OR NEW.path IS DISTINCT FROM OLD.path) THEN
    RAISE EXCEPTION 'Fichier non déplaçable : seul son ordre change.' USING ERRCODE = 'check_violation';
  END IF;
  IF NOT bon.doc_partage_path_ok(NEW.path, NEW.document_id) THEN
    RAISE EXCEPTION 'Chemin de fichier incohérent.' USING ERRCODE = 'check_violation';
  END IF;
  IF TG_OP = 'INSERT' THEN
    PERFORM pg_advisory_xact_lock(hashtextextended('documents_partages_fichiers' || NEW.document_id::text, 0));
    SELECT count(*) INTO v_n FROM bon.documents_partages_fichiers WHERE document_id = NEW.document_id;
    IF v_n >= 30 THEN
      RAISE EXCEPTION 'Maximum 30 fichiers par document.' USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  -- Le document « change » quand son album change (cache hors ligne des chauffeurs).
  UPDATE bon.documents_partages SET updated_at = now() WHERE id = NEW.document_id;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_documents_partages_fichiers_check ON bon.documents_partages_fichiers;
CREATE TRIGGER trg_documents_partages_fichiers_check BEFORE INSERT OR UPDATE ON bon.documents_partages_fichiers
  FOR EACH ROW EXECUTE FUNCTION bon.trg_documents_partages_fichiers_check();

-- 4. Fichier retiré (directement ou par cascade du document / du client) : objets en file
--    de purge (worker, bon.storage_purge de 0033). ------------------------------------
CREATE OR REPLACE FUNCTION bon.trg_documents_partages_fichiers_purge() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = bon, pg_temp AS $$
BEGIN
  INSERT INTO bon.storage_purge (bucket, path)
    SELECT 'documents-entreprise', p FROM unnest(bon.doc_chauffeur_objects(OLD.path)) AS p;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS trg_documents_partages_fichiers_purge ON bon.documents_partages_fichiers;
CREATE TRIGGER trg_documents_partages_fichiers_purge AFTER DELETE ON bon.documents_partages_fichiers
  FOR EACH ROW EXECUTE FUNCTION bon.trg_documents_partages_fichiers_purge();

-- 5. RLS : lecture = tout compte actif ; écriture = bureau. anon : rien. -------------
ALTER TABLE bon.documents_partages ENABLE ROW LEVEL SECURITY;
ALTER TABLE bon.documents_partages_fichiers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON bon.documents_partages, bon.documents_partages_fichiers FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON bon.documents_partages, bon.documents_partages_fichiers TO authenticated;
GRANT SELECT ON bon.documents_partages, bon.documents_partages_fichiers TO service_role;

DROP POLICY IF EXISTS documents_partages_select ON bon.documents_partages;
CREATE POLICY documents_partages_select ON bon.documents_partages FOR SELECT TO authenticated
  USING (bon.is_member());
DROP POLICY IF EXISTS documents_partages_write ON bon.documents_partages;
CREATE POLICY documents_partages_write ON bon.documents_partages FOR ALL TO authenticated
  USING (bon.is_bureau()) WITH CHECK (bon.is_bureau());

DROP POLICY IF EXISTS documents_partages_fichiers_select ON bon.documents_partages_fichiers;
CREATE POLICY documents_partages_fichiers_select ON bon.documents_partages_fichiers FOR SELECT TO authenticated
  USING (bon.is_member());
DROP POLICY IF EXISTS documents_partages_fichiers_write ON bon.documents_partages_fichiers;
CREATE POLICY documents_partages_fichiers_write ON bon.documents_partages_fichiers FOR ALL TO authenticated
  USING (bon.is_bureau()) WITH CHECK (bon.is_bureau());

-- 6. API -----------------------------------------------------------------------------
-- client_effectif_id : client conservé après une fusion (bon.fusionner_clients ne supprime
-- jamais un client, il pose merged_into_id) -> le dossier suit le client conservé.
-- Fonction (corps en texte, sans dépendance figée sur bon.clients : les scripts inverses
-- antérieurs restent exécutables) et non jointure : la vue reste modifiable automatiquement
-- (une vue avec jointure refuse INSERT / UPDATE / DELETE).
CREATE OR REPLACE FUNCTION bon.client_effectif(p_client bigint) RETURNS bigint
  LANGUAGE sql STABLE AS
  'SELECT COALESCE((SELECT c.merged_into_id FROM bon.clients c WHERE c.id = p_client), p_client)';
GRANT EXECUTE ON FUNCTION bon.client_effectif(bigint) TO authenticated, service_role;

CREATE OR REPLACE VIEW api.documents_partages WITH (security_invoker = true) AS
  SELECT d.id, d.portee, d.client_id,
         bon.client_effectif(d.client_id) AS client_effectif_id,
         d.chauffeur_id, d.type, d.libelle, d.date_document, d.expiration,
         d.created_by, d.created_at, d.updated_at
    FROM bon.documents_partages d;
ALTER VIEW api.documents_partages OWNER TO postgres;
REVOKE ALL ON api.documents_partages FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON api.documents_partages TO authenticated;
GRANT SELECT ON api.documents_partages TO service_role;

CREATE OR REPLACE VIEW api.documents_partages_fichiers WITH (security_invoker = true) AS
  SELECT id, document_id, ordre, path, created_at FROM bon.documents_partages_fichiers;
ALTER VIEW api.documents_partages_fichiers OWNER TO postgres;
REVOKE ALL ON api.documents_partages_fichiers FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON api.documents_partages_fichiers TO authenticated;
GRANT SELECT ON api.documents_partages_fichiers TO service_role;

-- 7. Bucket privé + policies Storage (tolérant : absent en test SQL pur) ------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'storage') THEN
    BEGIN
      INSERT INTO storage.buckets (id, name, public)
        VALUES ('documents-entreprise', 'documents-entreprise', false)
        ON CONFLICT (id) DO NOTHING;
    EXCEPTION WHEN OTHERS THEN
      RAISE NOTICE 'Bucket documents-entreprise non créé (%) : à créer via l''API Storage.', SQLERRM;
    END;
    BEGIN
      UPDATE storage.buckets
         SET public = false, file_size_limit = 10485760,
             allowed_mime_types = ARRAY['image/jpeg', 'application/pdf']
       WHERE id = 'documents-entreprise';
    EXCEPTION WHEN OTHERS THEN
      RAISE NOTICE 'Limites du bucket documents-entreprise non posées (%).', SQLERRM;
    END;
    BEGIN
      DROP POLICY IF EXISTS documents_entreprise_select ON storage.objects;
      CREATE POLICY documents_entreprise_select ON storage.objects FOR SELECT TO authenticated
        USING (bucket_id = 'documents-entreprise' AND bon.is_member());
      DROP POLICY IF EXISTS documents_entreprise_insert ON storage.objects;
      CREATE POLICY documents_entreprise_insert ON storage.objects FOR INSERT TO authenticated
        WITH CHECK (bucket_id = 'documents-entreprise' AND bon.is_bureau() AND bon.doc_partage_objet_ok(name));
      -- Pas d'UPDATE ni de DELETE client : suppression par le worker (service_role)
      -- via la file bon.storage_purge.
    EXCEPTION WHEN OTHERS THEN
      RAISE NOTICE 'Policies storage documents-entreprise non posées (%) : à (re)créer au déploiement.', SQLERRM;
    END;
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
