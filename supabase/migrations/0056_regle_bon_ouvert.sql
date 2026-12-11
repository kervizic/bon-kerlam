-- @migration:     0056_regle_bon_ouvert
-- @description:   (Manu 11/12/2026) « A la place de terminer on met vailder. Et tant
--                 qu'on a pas cliqué sur valider ou signer pas de nouveaux bon meme si
--                 on change de jours. », « on retombe indéfiniment sur le meme bon tant
--                 qu'il n'est pas signe ou validé », « 2 bons ouvert, il faut valider le
--                 plus ancien », « pas possible de valider sans client date. Ok sans
--                 contact complet ou tour. »
--                 1. bon.ouvrir_bon : rend le bon « en cours » le PLUS ANCIEN du
--                    chauffeur (création), quelle que soit sa date, avec ou sans tour ;
--                    un bon préparé par le bureau n'est plus ouvert d'office (il reste
--                    dans la liste) ; un nouveau bon n'est créé que s'il n'y a aucun bon
--                    en cours, daté du jour à l'heure de Paris (bon.date_paris). Le
--                    paramètre p_nouvelle est conservé pour l'API mais ne crée plus de
--                    bon en plus. La date d'un bon n'est jamais modifiée ici.
--                 2. bon.lv_terminer (« Valider ») : exige un client et une date ; sans
--                    contact ni tour : accepté (inchangé).
--                 Verrou par chauffeur, droits et numérotation inchangés.
--                 Aucune donnée modifiée. Rejouable.
-- @role:          superuser
-- @transactional: true
-- @baseline:      false
-- @down:          voir supabase/down/0056_down.sql

-- 0. « Aujourd'hui » à l'heure de Paris (la base tourne en heure universelle).
CREATE OR REPLACE FUNCTION bon.date_paris(p_instant timestamptz DEFAULT now()) RETURNS date
  LANGUAGE sql STABLE AS $$ SELECT (p_instant AT TIME ZONE 'Europe/Paris')::date $$;
GRANT EXECUTE ON FUNCTION bon.date_paris(timestamptz) TO authenticated, service_role;

-- 1. Ouvrir mon bon.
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

  -- 1. Bon en cours le plus ancien (hors bons préparés par le bureau), quelle que
  --    soit sa date, avec ou sans tour : rendu tel quel, date jamais modifiée.
  SELECT lv.* INTO v_lv FROM bon.lettres_voiture lv
   WHERE lv.chauffeur_id = v_ch AND lv.deleted_at IS NULL
     AND lv.statut = 'en_cours' AND lv.preparee = false
   ORDER BY lv.created_at ASC, lv.id ASC LIMIT 1;
  IF FOUND THEN
    v_source := CASE WHEN EXISTS (SELECT 1 FROM bon.tours t WHERE t.lv_id = v_lv.id AND t.deleted_at IS NULL)
                     THEN 'en_cours' ELSE 'vierge' END;
  END IF;

  -- 2. Aucun bon en cours : nouveau bon, daté du jour (Paris), numéroté par le
  --    déclencheur de création. Pré-remplissage : dernière lettre (hors annulées).
  IF v_source IS NULL THEN
    SELECT * INTO v_last FROM bon.lettres_voiture
     WHERE chauffeur_id = v_ch AND deleted_at IS NULL AND statut <> 'annulee'
     ORDER BY date_etablissement DESC, created_at DESC LIMIT 1;
    INSERT INTO bon.lettres_voiture
      (date_etablissement, chauffeur_id, owner_email, camion_id,
       client_id, projet_id, contact_id, statut, heures)
    VALUES
      (bon.date_paris(), v_ch, COALESCE(v_email, bon.current_actor()),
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

  -- Lettre ancienne sans numéro (créée avant 0039) : numérotée ici.
  IF v_lv.numero IS NULL THEN
    PERFORM bon.attribuer_numero(v_lv.id);
    SELECT * INTO v_lv FROM bon.lettres_voiture WHERE id = v_lv.id;
  END IF;

  RETURN to_jsonb(v_lv) || jsonb_build_object('source', v_source);
END $$;
REVOKE ALL ON FUNCTION bon.ouvrir_bon(bigint, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bon.ouvrir_bon(bigint, boolean) TO authenticated, service_role;

-- 2. « Valider » (ex « Terminer ») : client et date obligatoires ; contact et tours facultatifs.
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
    RAISE EXCEPTION 'Seule une lettre en cours peut être validée (statut actuel : %)', v_lv.statut;
  END IF;
  IF v_lv.client_id IS NULL THEN
    RAISE EXCEPTION 'Client obligatoire pour valider le bon' USING ERRCODE = 'check_violation';
  END IF;
  IF v_lv.date_etablissement IS NULL THEN
    RAISE EXCEPTION 'Date obligatoire pour valider le bon' USING ERRCODE = 'check_violation';
  END IF;
  UPDATE bon.lettres_voiture SET statut = 'a_signer' WHERE id = p_lv_id;
  RETURN jsonb_build_object('lv_id', p_lv_id, 'numero', v_lv.numero, 'statut', 'a_signer');
END $$;

NOTIFY pgrst, 'reload schema';
