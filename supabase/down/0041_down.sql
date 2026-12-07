-- down 0041_fin_corbeille : rétablit la corbeille (fonctions de 0017 et 0021, à l'identique).

-- Les lettres annulées entre-temps restent annulées.

CREATE OR REPLACE FUNCTION bon.lv_supprimer(
    p_lv_id bigint, p_categorie text DEFAULT NULL, p_motif text DEFAULT NULL)
  RETURNS jsonb
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = bon, pg_temp AS $$
DECLARE
  v_actor  text := bon.current_actor();
  v_lv     bon.lettres_voiture;
BEGIN
  SELECT * INTO v_lv FROM bon.lettres_voiture WHERE id = p_lv_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Lettre introuvable: %', p_lv_id;
  END IF;
  IF NOT (bon.is_bureau() OR lower(v_lv.owner_email) = lower(v_actor)) THEN
    RAISE EXCEPTION 'Suppression non autorisée';
  END IF;
  IF v_lv.statut = 'signee' THEN
    RAISE EXCEPTION 'Lettre signée : suppression impossible';
  END IF;

  IF v_lv.numero IS NULL THEN
    UPDATE bon.lettres_voiture
       SET deleted_at = now(), deleted_par = v_actor
     WHERE id = p_lv_id;
    RETURN jsonb_build_object('mode', 'corbeille', 'lv_id', p_lv_id);
  END IF;

  UPDATE bon.lettres_voiture
     SET statut = 'annulee',
         annulation_categorie = p_categorie,
         annulation_motif = p_motif,
         annulee_at = now(),
         annulee_par = v_actor
   WHERE id = p_lv_id;
  RETURN jsonb_build_object('mode', 'annulee', 'lv_id', p_lv_id, 'numero', v_lv.numero);
END $$;

GRANT EXECUTE ON FUNCTION bon.lv_supprimer(bigint, text, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION bon.lv_restaurer(p_lv_id bigint) RETURNS jsonb
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = bon, pg_temp AS $$
DECLARE
  v_actor text := bon.current_actor();
  v_lv    bon.lettres_voiture;
BEGIN
  SELECT * INTO v_lv FROM bon.lettres_voiture WHERE id = p_lv_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Lettre introuvable: %', p_lv_id;
  END IF;
  IF NOT (bon.is_bureau() OR lower(v_lv.owner_email) = lower(v_actor)) THEN
    RAISE EXCEPTION 'Restauration non autorisée';
  END IF;
  IF v_lv.deleted_at IS NULL THEN
    RETURN jsonb_build_object('restored', false, 'reason', 'pas à la corbeille');
  END IF;
  IF v_lv.deleted_at < now() - interval '30 days' THEN
    RAISE EXCEPTION 'Corbeille expirée (plus de 30 jours) : restauration impossible';
  END IF;
  UPDATE bon.lettres_voiture
     SET deleted_at = NULL, deleted_par = NULL
   WHERE id = p_lv_id;
  RETURN jsonb_build_object('restored', true, 'lv_id', p_lv_id);
END $$;

CREATE OR REPLACE FUNCTION bon.lv_supprimer_lot(
    p_lv_ids bigint[], p_categorie text DEFAULT NULL, p_motif text DEFAULT NULL)
  RETURNS jsonb
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = bon, pg_temp AS $$
DECLARE
  v_actor         text := bon.current_actor();
  v_id            bigint;
  v_lv            bon.lettres_voiture;
  v_corbeille     int := 0;
  v_annulee       int := 0;
  v_ignore_signee int := 0;
  v_ignore_autre  int := 0;
BEGIN
  IF p_lv_ids IS NULL THEN
    RETURN jsonb_build_object('corbeille', 0, 'annulee', 0,
                              'ignore_signee', 0, 'ignore_autre', 0);
  END IF;

  FOREACH v_id IN ARRAY p_lv_ids LOOP
    SELECT * INTO v_lv FROM bon.lettres_voiture WHERE id = v_id;
    IF NOT FOUND THEN
      v_ignore_autre := v_ignore_autre + 1;
      CONTINUE;
    END IF;
    IF NOT (bon.is_bureau() OR lower(v_lv.owner_email) = lower(v_actor)) THEN
      v_ignore_autre := v_ignore_autre + 1;
      CONTINUE;
    END IF;
    IF v_lv.statut = 'signee' THEN
      v_ignore_signee := v_ignore_signee + 1;
      CONTINUE;
    END IF;
    -- Déjà en corbeille / déjà annulée : on ne recompte pas (idempotent).
    IF v_lv.deleted_at IS NOT NULL OR v_lv.statut = 'annulee' THEN
      v_ignore_autre := v_ignore_autre + 1;
      CONTINUE;
    END IF;

    IF v_lv.numero IS NULL THEN
      UPDATE bon.lettres_voiture
         SET deleted_at = now(), deleted_par = v_actor
       WHERE id = v_id;
      v_corbeille := v_corbeille + 1;
    ELSE
      UPDATE bon.lettres_voiture
         SET statut = 'annulee',
             annulation_categorie = p_categorie,
             annulation_motif = p_motif,
             annulee_at = now(),
             annulee_par = v_actor
       WHERE id = v_id;
      v_annulee := v_annulee + 1;
    END IF;
  END LOOP;

  RETURN jsonb_build_object('corbeille', v_corbeille, 'annulee', v_annulee,
                            'ignore_signee', v_ignore_signee, 'ignore_autre', v_ignore_autre);
END $$;

GRANT EXECUTE ON FUNCTION bon.lv_supprimer_lot(bigint[], text, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION bon.purge_corbeille()
  RETURNS jsonb
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = bon, pg_temp AS $$
DECLARE
  v_ids bigint[];
BEGIN
  WITH victimes AS (
    DELETE FROM bon.lettres_voiture
     WHERE deleted_at IS NOT NULL
       AND deleted_at < now() - interval '30 days'
       AND numero IS NULL
       AND statut <> 'signee'
    RETURNING id
  )
  SELECT array_agg(id) INTO v_ids FROM victimes;

  v_ids := COALESCE(v_ids, ARRAY[]::bigint[]);
  IF array_length(v_ids, 1) IS NOT NULL THEN
    RAISE LOG 'bon.purge_corbeille: % brouillon(s) purgé(s): %', array_length(v_ids, 1), v_ids;
  END IF;
  RETURN jsonb_build_object('purged', array_length(v_ids, 1), 'ids', to_jsonb(v_ids));
END $$;

NOTIFY pgrst, 'reload schema';
