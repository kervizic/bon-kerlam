-- down 0057_bon_sur_telephone : rend bon.lv_terminer (texte de 0056), bon.lv_supprimer et
-- bon.lv_supprimer_lot (textes de 0049), retire les créations idempotentes, les saisies
-- mises de côté (table, vue, fonctions), bon.signature_autorisee, les index et les
-- colonnes client_uid. Les saisies mises de côté et les client_uid sont PERDUS.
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

DROP VIEW IF EXISTS api.saisies_refusees;
DROP FUNCTION IF EXISTS api.signaler_saisie_refusee(bigint, jsonb, text);
DROP FUNCTION IF EXISTS bon.signaler_saisie_refusee(bigint, jsonb, text);
DROP TABLE IF EXISTS bon.saisies_refusees;
DROP FUNCTION IF EXISTS bon.signature_autorisee(bigint, text);
DROP FUNCTION IF EXISTS api.creer_tour(uuid, jsonb);
DROP FUNCTION IF EXISTS api.creer_ligne(uuid, jsonb);
DROP FUNCTION IF EXISTS bon.creer_tour(uuid, jsonb);
DROP FUNCTION IF EXISTS bon.creer_ligne(uuid, jsonb);
DROP INDEX IF EXISTS bon.tours_client_uid_key;
DROP INDEX IF EXISTS bon.tour_lignes_client_uid_key;
ALTER TABLE bon.tours DROP COLUMN IF EXISTS client_uid;
ALTER TABLE bon.tour_lignes DROP COLUMN IF EXISTS client_uid;
DELETE FROM meta.schema_migrations WHERE version = '0057_bon_sur_telephone';
NOTIFY pgrst, 'reload schema';
