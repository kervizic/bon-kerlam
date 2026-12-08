-- down 0044_terminer_sans_tour : remet l'exigence « au moins un tour » de
-- bon.lv_terminer (corps identique à 0040). Les bons déjà terminés sans tour
-- restent « a_signer » (signables ou rouvrables).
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

NOTIFY pgrst, 'reload schema';
