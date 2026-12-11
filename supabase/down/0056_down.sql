-- down 0056_regle_bon_ouvert : rend bon.ouvrir_bon (texte de 0039) et bon.lv_terminer
-- (texte de 0044), retire bon.date_paris. Aucune donnée touchée.
CREATE OR REPLACE FUNCTION bon.ouvrir_bon(
    p_chauffeur_id bigint DEFAULT NULL, p_nouvelle boolean DEFAULT false)
  RETURNS jsonb
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = bon, pg_temp AS $$
DECLARE
  v_ch      bigint := COALESCE(p_chauffeur_id, bon.my_chauffeur_id());
  v_email   text;
  v_camion  bigint;
  v_lv      bon.lettres_voiture;
  v_last    bon.lettres_voiture;
  v_source  text;
BEGIN
  IF v_ch IS NULL THEN
    RAISE EXCEPTION 'Aucune fiche chauffeur pour ce compte'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF NOT (bon.is_bureau() OR v_ch = COALESCE(bon.my_chauffeur_id(), -1)) THEN
    RAISE EXCEPTION 'Ouverture du bon non autorisée'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  SELECT email, camion_id INTO v_email, v_camion FROM bon.chauffeurs WHERE id = v_ch;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Chauffeur introuvable: %', v_ch;
  END IF;

  -- Un seul appel à la fois par chauffeur (deux appareils, double clic).
  PERFORM pg_advisory_xact_lock(hashtext('bon.ouvrir_bon'), v_ch::integer);

  -- 1. Lettre préparée par le bureau pour aujourd'hui.
  IF NOT p_nouvelle THEN
    SELECT * INTO v_lv FROM bon.lettres_voiture
     WHERE chauffeur_id = v_ch AND preparee = true
       AND date_etablissement = CURRENT_DATE
       AND deleted_at IS NULL AND statut IN ('preparee', 'en_cours')
     ORDER BY created_at DESC LIMIT 1;
    IF FOUND THEN
      v_source := 'preparee';
    END IF;
  END IF;

  -- 2. Lettre en cours AVEC tours, datée d'aujourd'hui.
  IF v_source IS NULL AND NOT p_nouvelle THEN
    SELECT lv.* INTO v_lv FROM bon.lettres_voiture lv
     WHERE lv.chauffeur_id = v_ch AND lv.deleted_at IS NULL
       AND lv.statut = 'en_cours'
       AND lv.date_etablissement = CURRENT_DATE
       AND EXISTS (SELECT 1 FROM bon.tours t WHERE t.lv_id = lv.id AND t.deleted_at IS NULL)
     ORDER BY lv.created_at DESC LIMIT 1;
    IF FOUND THEN
      v_source := 'en_cours';
    END IF;
  END IF;

  -- Pré-remplissage : dernière lettre du chauffeur (hors annulées), comme bon.prefill.
  IF v_source IS NULL THEN
    -- 3. Bon vierge (aucun tour), quelle que soit sa date.
    SELECT lv.* INTO v_lv FROM bon.lettres_voiture lv
     WHERE lv.chauffeur_id = v_ch AND lv.deleted_at IS NULL
       AND lv.statut = 'en_cours' AND lv.preparee = false
       AND NOT EXISTS (SELECT 1 FROM bon.tours t WHERE t.lv_id = lv.id AND t.deleted_at IS NULL)
     ORDER BY lv.created_at DESC LIMIT 1;
    IF FOUND THEN
      v_source := 'vierge';   -- rendu tel quel, aucune remise à jour
    END IF;
  END IF;

  -- 4. Nouveau bon, numéroté par le déclencheur de création.
  IF v_source IS NULL THEN
    SELECT * INTO v_last FROM bon.lettres_voiture
     WHERE chauffeur_id = v_ch AND deleted_at IS NULL AND statut <> 'annulee'
     ORDER BY date_etablissement DESC, created_at DESC LIMIT 1;
    INSERT INTO bon.lettres_voiture
      (date_etablissement, chauffeur_id, owner_email, camion_id,
       client_id, projet_id, contact_id, statut, heures)
    VALUES
      (CURRENT_DATE, v_ch, COALESCE(v_email, bon.current_actor()),
       COALESCE(v_last.camion_id, v_camion),
       v_last.client_id, v_last.projet_id, v_last.contact_id,
       'en_cours', bon.dernieres_heures(v_ch))
    RETURNING * INTO v_lv;
    v_source := 'nouveau';
    -- Projets du dernier bon, seulement ceux du client repris (projets attachés au client).
    IF v_last.id IS NOT NULL AND v_last.client_id IS NOT NULL THEN
      INSERT INTO bon.lv_projets (lv_id, projet_id)
      SELECT v_lv.id, lp.projet_id
        FROM bon.lv_projets lp
        JOIN bon.projets p ON p.id = lp.projet_id
       WHERE lp.lv_id = v_last.id AND p.client_id = v_last.client_id
      ON CONFLICT DO NOTHING;
    END IF;
  END IF;

  -- Lettre ancienne sans numéro (créée avant cette migration) : numérotée ici.
  IF v_lv.numero IS NULL THEN
    PERFORM bon.attribuer_numero(v_lv.id);
    SELECT * INTO v_lv FROM bon.lettres_voiture WHERE id = v_lv.id;
  END IF;

  RETURN to_jsonb(v_lv) || jsonb_build_object('source', v_source);
END $$;
REVOKE ALL ON FUNCTION bon.ouvrir_bon(bigint, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bon.ouvrir_bon(bigint, boolean) TO authenticated, service_role;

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

DROP FUNCTION IF EXISTS bon.date_paris(timestamptz);
DELETE FROM meta.schema_migrations WHERE version = '0056_regle_bon_ouvert';
NOTIFY pgrst, 'reload schema';
