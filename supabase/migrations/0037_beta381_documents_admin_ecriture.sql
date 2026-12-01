-- @migration:     0037_beta381_documents_admin_ecriture
-- @description:   (beta.38.1) « Documents » dans la fiche Chauffeur : l'admin peut
--                 AJOUTER / MODIFIER les documents personnels d'un chauffeur (0034 :
--                 lecture + suppression seulement). Propriétaire inchangé (le
--                 document reste à l'utilisateur, owner_id immuable) ; bureau sans
--                 rôle admin toujours refusé ; anon refusé. RPC admin pour retrouver
--                 le compte (utilisateur) d'une fiche chauffeur par son e-mail.
--                 Additive, rejouable, down fourni.
-- @role:          superuser
-- @transactional: true
-- @baseline:      false
-- @down:          voir supabase/down/0037_down.sql

-- 1. Table : INSERT / UPDATE par le propriétaire OU l'admin (SELECT / DELETE déjà).
DROP POLICY IF EXISTS documents_chauffeur_insert ON bon.documents_chauffeur;
CREATE POLICY documents_chauffeur_insert ON bon.documents_chauffeur FOR INSERT TO authenticated
  WITH CHECK (owner_id = bon.my_user_id() OR bon.is_admin());

DROP POLICY IF EXISTS documents_chauffeur_update ON bon.documents_chauffeur;
CREATE POLICY documents_chauffeur_update ON bon.documents_chauffeur FOR UPDATE TO authenticated
  USING (owner_id = bon.my_user_id() OR bon.is_admin())
  WITH CHECK (owner_id = bon.my_user_id() OR bon.is_admin());

-- 2. Compte d'une fiche chauffeur (même e-mail, insensible à la casse). Admin seul :
--    vide pour tout autre rôle. Un chauffeur sans compte n'a pas de documents.
CREATE OR REPLACE FUNCTION api.documents_compte_chauffeur(p_chauffeur_id bigint)
  RETURNS TABLE (owner_id bigint, nom text, email text, actif boolean)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = bon, pg_temp AS $$
  SELECT u.id, u.nom, u.email, u.actif
    FROM bon.chauffeurs c
    JOIN bon.utilisateurs u ON lower(btrim(u.email)) = lower(btrim(c.email))
   WHERE c.id = p_chauffeur_id AND c.email IS NOT NULL AND bon.is_admin()
   ORDER BY u.id
   LIMIT 1
$$;
REVOKE ALL ON FUNCTION api.documents_compte_chauffeur(bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION api.documents_compte_chauffeur(bigint) TO authenticated;

-- 3. Storage : dépôt d'un fichier dans le dossier d'un autre propriétaire = admin.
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
      RAISE NOTICE 'Policy storage documents_chauffeurs_insert non posée (%) : à (re)créer au déploiement.', SQLERRM;
    END;
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
