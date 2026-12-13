-- @migration:     0057_bon_sur_telephone
-- @description:   (Manu 13/12/2026) Le chauffeur travaille une journée sans réseau, puis
--                 tout remonte sans doublon.
--                 1. Colonne client_uid (uuid, facultative) sur bon.tours et
--                    bon.tour_lignes, unique quand elle est renseignée. Aucune donnée
--                    existante modifiée.
--                 2. Créations idempotentes api.creer_tour / api.creer_ligne : un même
--                    client_uid rejoué rend la ligne déjà créée, sans doublon. Droits
--                    identiques à la RLS (bon.lv_modifiable) et verrou de signature
--                    (bon.lv_verrou_message) vérifiés explicitement ; seules les colonnes
--                    fournies (liste blanche) sont fixées, les autres gardent leur
--                    défaut ; les déclencheurs existants s'appliquent.
--                 3. bon.lv_terminer idempotent : un bon déjà « a_signer » rend le même
--                    résultat qu'une validation réussie. Le reste est identique à 0056.
--                 4. Le bureau ne peut pas annuler le bon EN COURS d'un chauffeur
--                    (bon.lv_supprimer, bon.lv_supprimer_lot : le lot entier est refusé).
--                    Le propriétaire garde l'annulation de son bon ; autres statuts
--                    inchangés.
--                 5. Saisies mises de côté : table bon.saisies_refusees (lecture bureau ou
--                    propriétaire, aucune écriture directe), api.signaler_saisie_refusee,
--                    vue api.saisies_refusees.
--                 6. bon.signature_autorisee (pour le worker, service_role seul).
--                 Rejouable.
-- @role:          superuser
-- @transactional: true
-- @baseline:      false
-- @down:          voir supabase/down/0057_down.sql

-- 1. Identifiant posé par le téléphone ---------------------------------------------
ALTER TABLE bon.tours ADD COLUMN IF NOT EXISTS client_uid uuid;
ALTER TABLE bon.tour_lignes ADD COLUMN IF NOT EXISTS client_uid uuid;
CREATE UNIQUE INDEX IF NOT EXISTS tours_client_uid_key
  ON bon.tours (client_uid) WHERE client_uid IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS tour_lignes_client_uid_key
  ON bon.tour_lignes (client_uid) WHERE client_uid IS NOT NULL;

-- 2. Créations idempotentes ----------------------------------------------------------
-- Fonction SECURITY DEFINER : la RLS ne s'applique pas et le verrou de signature (0045)
-- ne vise que les rôles de l'appli. Les deux sont donc vérifiés ici, à l'identique.
CREATE OR REPLACE FUNCTION bon.creer_tour(p_client_uid uuid, p_champs jsonb) RETURNS jsonb
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = bon, pg_temp AS $$
DECLARE
  v_blanche text[] := ARRAY[
    'lv_id', 'heure_depart', 'gps_lat', 'gps_lon', 'site_chargement_id',
    'site_dechargement_id', 'expediteur', 'destinataire', 'chargement_adresse',
    'chargement_lat', 'chargement_lon', 'dechargement_adresse', 'dechargement_lat',
    'dechargement_lon', 'projet_id', 'avec_retour'];
  v_champs jsonb := COALESCE(p_champs, '{}'::jsonb);
  v_rec    bon.tours;
  v_row    bon.tours;
  v_cols   text;
  v_vals   text;
  v_msg    text;
BEGIN
  IF p_client_uid IS NULL THEN
    RAISE EXCEPTION 'Identifiant de saisie obligatoire' USING ERRCODE = 'null_value_not_allowed';
  END IF;
  IF jsonb_typeof(v_champs) <> 'object' THEN
    RAISE EXCEPTION 'Champs du tour invalides' USING ERRCODE = 'invalid_parameter_value';
  END IF;

  -- Déjà créé (saisie rejouée) : rendu tel quel.
  SELECT * INTO v_row FROM bon.tours WHERE client_uid = p_client_uid;
  IF FOUND THEN
    IF NOT bon.lv_visible(v_row.lv_id) THEN
      RAISE EXCEPTION 'Création du tour non autorisée' USING ERRCODE = 'insufficient_privilege';
    END IF;
    RETURN to_jsonb(v_row);
  END IF;

  -- Droits : exactement la policy tours_insert (0004).
  v_rec := jsonb_populate_record(NULL::bon.tours, v_champs);
  IF NOT bon.lv_modifiable(v_rec.lv_id) THEN
    RAISE EXCEPTION 'Création du tour non autorisée' USING ERRCODE = 'insufficient_privilege';
  END IF;
  -- Verrou de signature (0045), comme pour une insertion directe par l'appli.
  v_msg := bon.lv_verrou_message(v_rec.lv_id);
  IF v_msg IS NOT NULL THEN
    RAISE EXCEPTION '%', v_msg USING ERRCODE = 'check_violation';
  END IF;

  -- Seules les colonnes fournies de la liste blanche ; les autres gardent leur défaut.
  SELECT string_agg(quote_ident(k), ', ' ORDER BY k),
         string_agg('r.' || quote_ident(k), ', ' ORDER BY k)
    INTO v_cols, v_vals
    FROM jsonb_object_keys(v_champs) AS j(k)
   WHERE k = ANY (v_blanche);

  BEGIN
    EXECUTE format(
      'INSERT INTO bon.tours (%s client_uid) SELECT %s $2 '
      'FROM jsonb_populate_record(NULL::bon.tours, $1) AS r RETURNING *',
      COALESCE(v_cols || ', ', ''), COALESCE(v_vals || ', ', ''))
      INTO v_row USING v_champs, p_client_uid;
  EXCEPTION WHEN unique_violation THEN
    -- Course : le même client_uid vient d'être créé par un autre appel.
    SELECT * INTO v_row FROM bon.tours WHERE client_uid = p_client_uid;
    IF NOT FOUND THEN
      RAISE;
    END IF;
  END;
  RETURN to_jsonb(v_row);
END $$;
REVOKE ALL ON FUNCTION bon.creer_tour(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION bon.creer_tour(uuid, jsonb) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION bon.creer_ligne(p_client_uid uuid, p_champs jsonb) RETURNS jsonb
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = bon, pg_temp AS $$
DECLARE
  v_blanche text[] := ARRAY['tour_id', 'article_id', 'quantite', 'unite', 'sens'];
  v_champs  jsonb := COALESCE(p_champs, '{}'::jsonb);
  v_rec     bon.tour_lignes;
  v_row     bon.tour_lignes;
  v_lv_id   bigint;
  v_cols    text;
  v_vals    text;
  v_msg     text;
BEGIN
  IF p_client_uid IS NULL THEN
    RAISE EXCEPTION 'Identifiant de saisie obligatoire' USING ERRCODE = 'null_value_not_allowed';
  END IF;
  IF jsonb_typeof(v_champs) <> 'object' THEN
    RAISE EXCEPTION 'Champs de la ligne invalides' USING ERRCODE = 'invalid_parameter_value';
  END IF;

  -- Déjà créée (saisie rejouée) : rendue telle quelle.
  SELECT * INTO v_row FROM bon.tour_lignes WHERE client_uid = p_client_uid;
  IF FOUND THEN
    IF NOT bon.lv_visible(bon.tour_lv(v_row.tour_id)) THEN
      RAISE EXCEPTION 'Création de la ligne non autorisée' USING ERRCODE = 'insufficient_privilege';
    END IF;
    RETURN to_jsonb(v_row);
  END IF;

  -- Droits : exactement la policy lignes_insert (0004).
  v_rec := jsonb_populate_record(NULL::bon.tour_lignes, v_champs);
  v_lv_id := bon.tour_lv(v_rec.tour_id);
  IF NOT bon.lv_modifiable(v_lv_id) THEN
    RAISE EXCEPTION 'Création de la ligne non autorisée' USING ERRCODE = 'insufficient_privilege';
  END IF;
  -- Verrou de signature (0045), comme pour une insertion directe par l'appli.
  v_msg := bon.lv_verrou_message(v_lv_id);
  IF v_msg IS NOT NULL THEN
    RAISE EXCEPTION '%', v_msg USING ERRCODE = 'check_violation';
  END IF;

  SELECT string_agg(quote_ident(k), ', ' ORDER BY k),
         string_agg('r.' || quote_ident(k), ', ' ORDER BY k)
    INTO v_cols, v_vals
    FROM jsonb_object_keys(v_champs) AS j(k)
   WHERE k = ANY (v_blanche);

  BEGIN
    EXECUTE format(
      'INSERT INTO bon.tour_lignes (%s client_uid) SELECT %s $2 '
      'FROM jsonb_populate_record(NULL::bon.tour_lignes, $1) AS r RETURNING *',
      COALESCE(v_cols || ', ', ''), COALESCE(v_vals || ', ', ''))
      INTO v_row USING v_champs, p_client_uid;
  EXCEPTION WHEN unique_violation THEN
    SELECT * INTO v_row FROM bon.tour_lignes WHERE client_uid = p_client_uid;
    IF NOT FOUND THEN
      RAISE;
    END IF;
  END;
  RETURN to_jsonb(v_row);
END $$;
REVOKE ALL ON FUNCTION bon.creer_ligne(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION bon.creer_ligne(uuid, jsonb) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION api.creer_tour(p_client_uid uuid, p_champs jsonb) RETURNS jsonb
  LANGUAGE sql AS $$ SELECT bon.creer_tour(p_client_uid, p_champs) $$;
CREATE OR REPLACE FUNCTION api.creer_ligne(p_client_uid uuid, p_champs jsonb) RETURNS jsonb
  LANGUAGE sql AS $$ SELECT bon.creer_ligne(p_client_uid, p_champs) $$;
REVOKE ALL ON FUNCTION api.creer_tour(uuid, jsonb), api.creer_ligne(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION api.creer_tour(uuid, jsonb), api.creer_ligne(uuid, jsonb)
  TO authenticated, service_role;

-- 3. « Valider » idempotent (texte de 0056 + bon déjà validé rendu tel quel) ---------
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
  -- Déjà validé (validation rejouée depuis le téléphone) : même résultat, rien ne change.
  IF v_lv.deleted_at IS NULL AND v_lv.statut = 'a_signer' THEN
    RETURN jsonb_build_object('lv_id', p_lv_id, 'numero', v_lv.numero, 'statut', 'a_signer');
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

-- 4. Le bon en cours d'un chauffeur n'est annulé que par lui (texte de 0049 + règle) -
CREATE OR REPLACE FUNCTION bon.lv_supprimer(p_lv_id bigint, p_categorie text DEFAULT NULL::text, p_motif text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'bon', 'pg_temp'
AS $function$
DECLARE
  v_actor text := bon.current_actor();
  v_lv    bon.lettres_voiture;
BEGIN
  SELECT * INTO v_lv FROM bon.lettres_voiture WHERE id = p_lv_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Lettre introuvable: %', p_lv_id;
  END IF;
  IF NOT (bon.is_bureau() OR lower(v_lv.owner_email) = lower(v_actor)) THEN
    RAISE EXCEPTION 'Annulation non autorisée';
  END IF;
  IF v_lv.statut = 'en_cours' AND lower(v_lv.owner_email) IS DISTINCT FROM lower(v_actor) THEN
    RAISE EXCEPTION 'Le bon en cours d''un chauffeur ne peut être annulé que par lui.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF v_lv.statut = 'signee' THEN
    RAISE EXCEPTION 'Lettre signée : annulation impossible';
  END IF;
  IF v_lv.statut = 'annulee' THEN
    RETURN jsonb_build_object('mode', 'annulee', 'lv_id', p_lv_id, 'numero', v_lv.numero, 'deja', true);
  END IF;

  UPDATE bon.lettres_voiture
     SET statut = 'annulee',
         annulation_motif = p_motif,
         annulee_at = now(),
         annulee_par = v_actor
   WHERE id = p_lv_id;
  RETURN jsonb_build_object('mode', 'annulee', 'lv_id', p_lv_id, 'numero', v_lv.numero);
END $function$;

CREATE OR REPLACE FUNCTION bon.lv_supprimer_lot(p_lv_ids bigint[], p_categorie text DEFAULT NULL::text, p_motif text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'bon', 'pg_temp'
AS $function$
DECLARE
  v_actor         text := bon.current_actor();
  v_id            bigint;
  v_lv            bon.lettres_voiture;
  v_annulee       int := 0;
  v_ignore_signee int := 0;
  v_ignore_autre  int := 0;
BEGIN
  IF p_lv_ids IS NOT NULL THEN
    -- Contrôle préalable : un bon en cours d'un autre que l'appelant, parmi ceux qu'il
    -- pourrait annuler, refuse TOUT le lot (aucune annulation partielle).
    IF EXISTS (
      SELECT 1 FROM bon.lettres_voiture lv
       WHERE lv.id = ANY (p_lv_ids)
         AND lv.deleted_at IS NULL
         AND lv.statut = 'en_cours'
         AND (bon.is_bureau() OR lower(lv.owner_email) = lower(v_actor))
         AND lower(lv.owner_email) IS DISTINCT FROM lower(v_actor)) THEN
      RAISE EXCEPTION 'Le bon en cours d''un chauffeur ne peut être annulé que par lui.'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
    FOREACH v_id IN ARRAY p_lv_ids LOOP
      SELECT * INTO v_lv FROM bon.lettres_voiture WHERE id = v_id;
      IF NOT FOUND
         OR NOT (bon.is_bureau() OR lower(v_lv.owner_email) = lower(v_actor))
         OR v_lv.statut = 'annulee' OR v_lv.deleted_at IS NOT NULL THEN
        v_ignore_autre := v_ignore_autre + 1;
        CONTINUE;
      END IF;
      IF v_lv.statut = 'signee' THEN
        v_ignore_signee := v_ignore_signee + 1;
        CONTINUE;
      END IF;
      UPDATE bon.lettres_voiture
         SET statut = 'annulee',
             annulation_motif = p_motif,
             annulee_at = now(),
             annulee_par = v_actor
       WHERE id = v_id;
      v_annulee := v_annulee + 1;
    END LOOP;
  END IF;
  RETURN jsonb_build_object('corbeille', 0, 'annulee', v_annulee,
                            'ignore_signee', v_ignore_signee, 'ignore_autre', v_ignore_autre);
END $function$;

-- 5. Saisies mises de côté -----------------------------------------------------------
-- lv_id sans clé étrangère : la saisie doit pouvoir être gardée même si la lettre
-- visée n'existe plus (c'est parfois la raison du refus).
CREATE TABLE IF NOT EXISTS bon.saisies_refusees (
  id          bigserial PRIMARY KEY,
  lv_id       bigint,
  owner_email text NOT NULL DEFAULT bon.current_actor(),
  op          jsonb NOT NULL,
  erreur      text,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS saisies_refusees_owner_idx ON bon.saisies_refusees (lower(owner_email));
CREATE INDEX IF NOT EXISTS saisies_refusees_lv_idx ON bon.saisies_refusees (lv_id);

ALTER TABLE bon.saisies_refusees ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON bon.saisies_refusees FROM PUBLIC, anon, authenticated;
GRANT SELECT ON bon.saisies_refusees TO authenticated, service_role;
DROP POLICY IF EXISTS saisies_refusees_select ON bon.saisies_refusees;
CREATE POLICY saisies_refusees_select ON bon.saisies_refusees FOR SELECT TO authenticated
  USING (bon.is_bureau() OR lower(owner_email) = lower(bon.current_actor()));

CREATE OR REPLACE FUNCTION bon.signaler_saisie_refusee(p_lv_id bigint, p_op jsonb, p_erreur text)
  RETURNS bigint
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = bon, pg_temp AS $$
DECLARE
  v_actor  text := bon.current_actor();
  v_texte  text;
  v_op     jsonb;
  v_id     bigint;
BEGIN
  IF v_actor IS NULL OR NOT bon.is_member() THEN
    RAISE EXCEPTION 'Action non autorisée' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_op IS NULL THEN
    RAISE EXCEPTION 'Saisie absente' USING ERRCODE = 'null_value_not_allowed';
  END IF;
  -- Taille bornée : au-delà de 20 000 caractères, seul un extrait est gardé.
  v_texte := p_op::text;
  IF char_length(v_texte) > 20000 THEN
    v_op := jsonb_build_object('tronque', true, 'taille', char_length(v_texte),
                               'extrait', left(v_texte, 19000));
    -- Extrait encore trop long une fois échappé (guillemets, caractères de contrôle).
    IF char_length(v_op::text) > 20000 THEN
      v_op := jsonb_build_object('tronque', true, 'taille', char_length(v_texte));
    END IF;
  ELSE
    v_op := p_op;
  END IF;
  INSERT INTO bon.saisies_refusees (lv_id, owner_email, op, erreur)
  VALUES (p_lv_id, v_actor, v_op, left(p_erreur, 500))
  RETURNING id INTO v_id;
  RETURN v_id;
END $$;
REVOKE ALL ON FUNCTION bon.signaler_saisie_refusee(bigint, jsonb, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION bon.signaler_saisie_refusee(bigint, jsonb, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION api.signaler_saisie_refusee(p_lv_id bigint, p_op jsonb, p_erreur text)
  RETURNS bigint
  LANGUAGE sql AS $$ SELECT bon.signaler_saisie_refusee(p_lv_id, p_op, p_erreur) $$;
REVOKE ALL ON FUNCTION api.signaler_saisie_refusee(bigint, jsonb, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION api.signaler_saisie_refusee(bigint, jsonb, text) TO authenticated, service_role;

CREATE OR REPLACE VIEW api.saisies_refusees WITH (security_invoker = true) AS
  SELECT s.id, s.lv_id, s.owner_email, s.op, s.erreur, s.created_at
    FROM bon.saisies_refusees s;
ALTER VIEW api.saisies_refusees OWNER TO postgres;
REVOKE ALL ON api.saisies_refusees FROM PUBLIC, anon;
GRANT SELECT ON api.saisies_refusees TO authenticated, service_role;

-- 6. Envoi en signature : un bon en cours ne part que par son chauffeur --------------
-- Appelée par le worker : vrai si la lettre n'est pas en cours, ou si p_email est son
-- propriétaire ou l'e-mail de sa fiche chauffeur. Lettre introuvable : faux.
CREATE OR REPLACE FUNCTION bon.signature_autorisee(p_lv_id bigint, p_email text) RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = bon, pg_temp AS $$
  SELECT COALESCE((
    SELECT lv.statut <> 'en_cours'
        OR lower(lv.owner_email) = lower(p_email)
        OR lower(c.email) = lower(p_email)
      FROM bon.lettres_voiture lv
      LEFT JOIN bon.chauffeurs c ON c.id = lv.chauffeur_id
     WHERE lv.id = p_lv_id), false)
$$;
REVOKE ALL ON FUNCTION bon.signature_autorisee(bigint, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION bon.signature_autorisee(bigint, text) TO service_role;

NOTIFY pgrst, 'reload schema';
