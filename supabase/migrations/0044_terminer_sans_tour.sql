-- @migration:     0044_terminer_sans_tour
-- @description:   (Manu 08/12/2026) Un bon SANS tour peut être terminé (journée
--                 en régie : fiche + prestations, aucun tour), comme il pouvait
--                 déjà être signé (spec de départ, beta.21.1 : les tours ne
--                 bloquent jamais la signature). Retire seulement l'exigence
--                 « au moins un tour » de bon.lv_terminer (0040) ; tout le
--                 reste est identique (droits, statut en_cours / préparée,
--                 passage à « a_signer »). Un bon terminé sort de la règle du
--                 bon vierge de bon.ouvrir_bon (statut en_cours seulement) : le
--                 chauffeur obtient un bon neuf à l'ouverture suivante.
--                 Aucune donnée modifiée. Rejouable.
-- @role:          superuser
-- @transactional: true
-- @baseline:      false
-- @down:          voir supabase/down/0044_down.sql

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
  UPDATE bon.lettres_voiture SET statut = 'a_signer' WHERE id = p_lv_id;
  RETURN jsonb_build_object('lv_id', p_lv_id, 'numero', v_lv.numero, 'statut', 'a_signer');
END $$;

NOTIFY pgrst, 'reload schema';
