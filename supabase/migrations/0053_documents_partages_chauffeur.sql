-- @migration:     0053_documents_partages_chauffeur
-- @description:   (Manu 10/12/2026, « Je vois aussi les docs des autres chauffeurs ? »)
--                 Un document partagé LIÉ À UN CHAUFFEUR (attestation de louageur) n'est
--                 lisible que par CE chauffeur et par le bureau ; un document sans
--                 chauffeur reste lisible par tout compte actif (inchangé).
--                 Même règle sur la ligne, sur ses fichiers et sur les objets du bucket
--                 « documents-entreprise » (donc aussi sur les liens signés).
--                 Compte -> fiche chauffeur : même e-mail, insensible à la casse et aux
--                 espaces (règle des documents chauffeur, 0037). Chauffeur sans compte :
--                 ne voit rien (il n'a pas de session).
--                 Écriture inchangée (bureau seul, 0052). 0052 n'est pas modifiée.
-- @role:          superuser
-- @transactional: true
-- @baseline:      false
-- @down:          voir supabase/down/0053_down.sql

-- 1. Règle de lecture ---------------------------------------------------------------
-- Résultat toujours vrai ou faux (jamais inconnu), y compris sans session.
-- SECURITY DEFINER : lit bon.chauffeurs quel que soit le droit de l'appelant.
CREATE OR REPLACE FUNCTION bon.doc_partage_lisible(p_chauffeur bigint) RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = bon, pg_temp AS $$
  SELECT COALESCE(bon.is_bureau(), false)
      OR (COALESCE(bon.is_member(), false) AND (
            p_chauffeur IS NULL
            OR EXISTS (SELECT 1 FROM bon.chauffeurs c
                        WHERE c.id = p_chauffeur AND c.email IS NOT NULL
                          AND lower(btrim(c.email)) = lower(btrim(bon.current_actor())))))
$$;

-- Fichiers d'un document : lisibles si le document l'est.
CREATE OR REPLACE FUNCTION bon.doc_partage_doc_lisible(p_doc uuid) RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = bon, pg_temp AS $$
  SELECT EXISTS (SELECT 1 FROM bon.documents_partages d
                  WHERE d.id = p_doc AND bon.doc_partage_lisible(d.chauffeur_id))
$$;

-- Objet du bucket (d/<document>/<fichier>[.thumb].jpg|pdf) : bureau, ou document lisible.
-- CASE : l'identifiant n'est converti que si le chemin est bien formé.
CREATE OR REPLACE FUNCTION bon.doc_partage_objet_lisible(p_name text) RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = bon, pg_temp AS $$
  SELECT COALESCE(bon.is_bureau(), false)
      OR CASE WHEN COALESCE(p_name, '') ~ '^d/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/'
              THEN bon.doc_partage_doc_lisible(substring(p_name from 3 for 36)::uuid)
              ELSE false END
$$;

REVOKE ALL ON FUNCTION bon.doc_partage_lisible(bigint), bon.doc_partage_doc_lisible(uuid),
  bon.doc_partage_objet_lisible(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION bon.doc_partage_lisible(bigint), bon.doc_partage_doc_lisible(uuid),
  bon.doc_partage_objet_lisible(text) TO authenticated, service_role;

-- 2. Tables ---------------------------------------------------------------------------
DROP POLICY IF EXISTS documents_partages_select ON bon.documents_partages;
CREATE POLICY documents_partages_select ON bon.documents_partages FOR SELECT TO authenticated
  USING (bon.doc_partage_lisible(chauffeur_id));

DROP POLICY IF EXISTS documents_partages_fichiers_select ON bon.documents_partages_fichiers;
CREATE POLICY documents_partages_fichiers_select ON bon.documents_partages_fichiers FOR SELECT TO authenticated
  USING (bon.doc_partage_doc_lisible(document_id));

-- 3. Stockage (tolérant : absent en test SQL pur) ------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'storage') THEN
    BEGIN
      DROP POLICY IF EXISTS documents_entreprise_select ON storage.objects;
      CREATE POLICY documents_entreprise_select ON storage.objects FOR SELECT TO authenticated
        USING (bucket_id = 'documents-entreprise' AND bon.doc_partage_objet_lisible(name));
    EXCEPTION WHEN OTHERS THEN
      RAISE EXCEPTION 'Policy storage documents-entreprise non posée : %', SQLERRM;
    END;
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
