-- @migration:     0041_fin_corbeille
-- @description:   (numérotation, décision Manu 07/12/2026) Plus de brouillon ni
--                 de corbeille : « supprimer » une lettre NON signée = toujours
--                 l'ANNULER avec motif (numéro conservé, aucun trou) ; signée :
--                 jamais (inchangé). bon.lv_supprimer / bon.lv_supprimer_lot
--                 n'utilisent plus deleted_at ; la clé « corbeille » du
--                 récapitulatif reste (toujours 0) pour la compatibilité.
--                 bon.lv_restaurer refuse (plus de corbeille).
--                 PRUDENCE : bon.purge_corbeille devient SANS EFFET (elle effaçait
--                 physiquement les brouillons en corbeille depuis 30 jours) : les
--                 lettres déjà en corbeille restent intactes jusqu'à la purge
--                 MANUELLE validée par Manu (supabase/manuel/). Cette migration
--                 ne détruit aucune donnée : elle peut être appliquée avec les
--                 autres. Rejouable.
-- @role:          superuser
-- @transactional: true
-- @baseline:      false
-- @down:          voir supabase/down/0041_down.sql

CREATE OR REPLACE FUNCTION bon.lv_supprimer(
    p_lv_id bigint, p_categorie text DEFAULT NULL, p_motif text DEFAULT NULL)
  RETURNS jsonb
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
         annulation_categorie = p_categorie,
         annulation_motif = p_motif,
         annulee_at = now(),
         annulee_par = v_actor
   WHERE id = p_lv_id;
  RETURN jsonb_build_object('mode', 'annulee', 'lv_id', p_lv_id, 'numero', v_lv.numero);
END $$;
GRANT EXECUTE ON FUNCTION bon.lv_supprimer(bigint, text, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION bon.lv_supprimer_lot(
    p_lv_ids bigint[], p_categorie text DEFAULT NULL, p_motif text DEFAULT NULL)
  RETURNS jsonb
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = bon, pg_temp AS $$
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
             annulation_categorie = p_categorie,
             annulation_motif = p_motif,
             annulee_at = now(),
             annulee_par = v_actor
       WHERE id = v_id;
      v_annulee := v_annulee + 1;
    END LOOP;
  END IF;
  RETURN jsonb_build_object('corbeille', 0, 'annulee', v_annulee,
                            'ignore_signee', v_ignore_signee, 'ignore_autre', v_ignore_autre);
END $$;
GRANT EXECUTE ON FUNCTION bon.lv_supprimer_lot(bigint[], text, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION bon.lv_restaurer(p_lv_id bigint) RETURNS jsonb
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = bon, pg_temp AS $$
BEGIN
  RAISE EXCEPTION 'La corbeille n''existe plus : une lettre annulée reste annulée (lettre %)', p_lv_id;
END $$;

-- Sans effet : plus aucune suppression physique automatique (voir en-tête).
CREATE OR REPLACE FUNCTION bon.purge_corbeille() RETURNS jsonb
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = bon, pg_temp AS $$
BEGIN
  RETURN jsonb_build_object('purged', 0, 'ids', '[]'::jsonb, 'desactivee', true);
END $$;

NOTIFY pgrst, 'reload schema';
