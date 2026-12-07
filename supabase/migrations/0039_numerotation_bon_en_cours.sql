-- @migration:     0039_numerotation_bon_en_cours
-- @description:   (numérotation, décision Manu 07/12/2026) Le numéro KER est
--                 attribué à la CRÉATION de toute lettre (chauffeur, bureau,
--                 lettre préparée), plus au premier tour. Fonction « ouvrir mon
--                 bon » (bon.ouvrir_bon / api.ouvrir_bon) : renvoie le bon en
--                 cours du chauffeur, numéroté, ou en crée un. Règle :
--                   1. lettre préparée par le bureau pour aujourd'hui (priorité) ;
--                   2. sinon lettre « en cours » AVEC tour(s) datée d'aujourd'hui ;
--                   3. sinon bon VIERGE (aucun tour) du chauffeur, quelle que soit
--                      sa date (même numéro) ; rouvert un autre jour, ses champs
--                      pré-remplis (camion, client, projet, contact) sont remis à
--                      jour depuis le pré-remplissage du jour ; sa date ne change
--                      pas (l'écran la signale) ;
--                   4. sinon NOUVEAU bon numéroté, pré-rempli.
--                 Une lettre en cours AVEC tours d'un jour précédent n'est pas
--                 rouverte (elle reste dans « Mes lettres »). « Nouvelle lettre »
--                 (p_nouvelle = true) saute 1 et 2 : elle rend le bon vierge s'il
--                 existe (un seul bon vierge par chauffeur), sinon en crée un.
--                 Verrou par chauffeur (deux appareils : un seul bon). Les
--                 lettres anciennes sans numéro reçoivent le leur à l'ouverture.
--                 L'ancien déclencheur « numéro au premier tour » reste : il ne
--                 renumérote jamais. Additive, rejouable.
-- @role:          superuser
-- @transactional: true
-- @baseline:      false
-- @down:          voir supabase/down/0039_down.sql

-- 1. Numéro suivant du compteur (même compteur et même format que 0002).
CREATE OR REPLACE FUNCTION bon.prochain_numero() RETURNS text
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = bon, pg_temp AS $$
DECLARE
  v_value integer;
BEGIN
  UPDATE bon.lv_counter
     SET next_value = next_value + 1
   WHERE id = 1
  RETURNING next_value - 1 INTO v_value;
  IF v_value IS NULL THEN
    RAISE EXCEPTION 'Compteur de numérotation absent (bon.lv_counter)';
  END IF;
  RETURN 'KER-' || to_char(v_value, 'FM00000');
END $$;
REVOKE ALL ON FUNCTION bon.prochain_numero() FROM PUBLIC;

-- 2. Numéro posé AVANT l'insertion : la ligne renvoyée (RETURNING, PostgREST)
--    porte déjà son numéro. Échec de l'insertion = compteur annulé avec elle
--    (même transaction) : pas de trou.
CREATE OR REPLACE FUNCTION bon.trg_lv_numero_creation() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = bon, pg_temp AS $$
BEGIN
  IF NEW.numero IS NULL THEN
    NEW.numero := bon.prochain_numero();
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_lv_numero_creation ON bon.lettres_voiture;
CREATE TRIGGER trg_lv_numero_creation
  BEFORE INSERT ON bon.lettres_voiture
  FOR EACH ROW EXECUTE FUNCTION bon.trg_lv_numero_creation();

-- 3. « Ouvrir mon bon ».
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
      v_source := 'vierge';
      IF v_lv.date_etablissement IS DISTINCT FROM CURRENT_DATE THEN
        SELECT * INTO v_last FROM bon.lettres_voiture
         WHERE chauffeur_id = v_ch AND deleted_at IS NULL
           AND id <> v_lv.id AND statut <> 'annulee'
         ORDER BY date_etablissement DESC, created_at DESC LIMIT 1;
        IF FOUND THEN
          UPDATE bon.lettres_voiture
             SET camion_id  = COALESCE(v_last.camion_id, v_camion),
                 client_id  = v_last.client_id,
                 projet_id  = v_last.projet_id,
                 contact_id = v_last.contact_id
           WHERE id = v_lv.id
          RETURNING * INTO v_lv;
        ELSIF v_camion IS NOT NULL THEN
          UPDATE bon.lettres_voiture SET camion_id = v_camion
           WHERE id = v_lv.id
          RETURNING * INTO v_lv;
        END IF;
      END IF;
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

-- 4. API (SECURITY INVOKER : les contrôles sont dans bon.ouvrir_bon).
CREATE OR REPLACE FUNCTION api.ouvrir_bon(
    p_chauffeur_id bigint DEFAULT NULL, p_nouvelle boolean DEFAULT false)
  RETURNS jsonb LANGUAGE sql AS $$ SELECT bon.ouvrir_bon(p_chauffeur_id, p_nouvelle) $$;
GRANT EXECUTE ON FUNCTION api.ouvrir_bon(bigint, boolean) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
