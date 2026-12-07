-- @migration:     0040_terminer_rouvrir_bon
-- @description:   (numérotation, décision Manu 07/12/2026) « Terminer le bon » :
--                 clôt la saisie SANS rien envoyer ; la lettre passe au statut
--                 EXISTANT « a_signer » (déjà accepté par le worker pour la
--                 signature, seule ou groupée) et le chauffeur peut ouvrir un
--                 nouveau bon (bon.ouvrir_bon ne rouvre que les lettres
--                 « en_cours »). Conditions : lettre en cours (ou préparée), au
--                 moins un tour, non supprimée. « Rouvrir » (correction) : remet
--                 une lettre « a_signer » en « en_cours », seulement si aucune
--                 signature n'est engagée (pas de document Documenso, pas
--                 d'enregistrement en cours). Chauffeur : ses lettres ;
--                 bureau : toutes. Aucun nouveau statut. Additive, rejouable.
-- @role:          superuser
-- @transactional: true
-- @baseline:      false
-- @down:          voir supabase/down/0040_down.sql

CREATE OR REPLACE FUNCTION bon.lv_terminer(p_lv_id bigint) RETURNS jsonb
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = bon, pg_temp AS $$
DECLARE
  v_lv bon.lettres_voiture;
BEGIN
  SELECT * INTO v_lv FROM bon.lettres_voiture WHERE id = p_lv_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Lettre introuvable: %', p_lv_id;
  END IF;
  IF NOT (bon.is_bureau() OR lower(v_lv.owner_email) = lower(bon.current_actor())) THEN
    RAISE EXCEPTION 'Action non autorisée' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF v_lv.deleted_at IS NOT NULL OR v_lv.statut NOT IN ('en_cours', 'preparee') THEN
    RAISE EXCEPTION 'Seule une lettre en cours peut être terminée (statut actuel : %)', v_lv.statut;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM bon.tours t WHERE t.lv_id = p_lv_id AND t.deleted_at IS NULL) THEN
    RAISE EXCEPTION 'Une lettre sans tour ne peut pas être terminée';
  END IF;
  UPDATE bon.lettres_voiture SET statut = 'a_signer' WHERE id = p_lv_id;
  RETURN jsonb_build_object('lv_id', p_lv_id, 'numero', v_lv.numero, 'statut', 'a_signer');
END $$;

CREATE OR REPLACE FUNCTION bon.lv_rouvrir(p_lv_id bigint) RETURNS jsonb
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = bon, pg_temp AS $$
DECLARE
  v_lv bon.lettres_voiture;
BEGIN
  SELECT * INTO v_lv FROM bon.lettres_voiture WHERE id = p_lv_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Lettre introuvable: %', p_lv_id;
  END IF;
  IF NOT (bon.is_bureau() OR lower(v_lv.owner_email) = lower(bon.current_actor())) THEN
    RAISE EXCEPTION 'Action non autorisée' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF v_lv.statut <> 'a_signer' THEN
    RAISE EXCEPTION 'Seule une lettre « à signer » peut être rouverte (statut actuel : %)', v_lv.statut;
  END IF;
  IF v_lv.documenso_document_id IS NOT NULL OR v_lv.signature_job_state IS NOT NULL THEN
    RAISE EXCEPTION 'Signature engagée : annulez d''abord l''envoi en signature';
  END IF;
  UPDATE bon.lettres_voiture SET statut = 'en_cours' WHERE id = p_lv_id;
  RETURN jsonb_build_object('lv_id', p_lv_id, 'numero', v_lv.numero, 'statut', 'en_cours');
END $$;

REVOKE ALL ON FUNCTION bon.lv_terminer(bigint), bon.lv_rouvrir(bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bon.lv_terminer(bigint), bon.lv_rouvrir(bigint)
  TO authenticated, service_role;

CREATE OR REPLACE FUNCTION api.lv_terminer(p_lv_id bigint) RETURNS jsonb
  LANGUAGE sql AS $$ SELECT bon.lv_terminer(p_lv_id) $$;
CREATE OR REPLACE FUNCTION api.lv_rouvrir(p_lv_id bigint) RETURNS jsonb
  LANGUAGE sql AS $$ SELECT bon.lv_rouvrir(p_lv_id) $$;
GRANT EXECUTE ON FUNCTION api.lv_terminer(bigint), api.lv_rouvrir(bigint)
  TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
