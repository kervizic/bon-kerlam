-- @migration:     0045_verrou_signature
-- @description:   (Manu 08/12/2026, incident KER-03016) Un bon parti en
--                 signature (statut « envoyee », document de signature attaché,
--                 signature sur place en cours d'enregistrement ou envoi en
--                 cours) n'est plus modifiable par l'appli : refus de tout
--                 ajout / modification / suppression de ses tours, lignes,
--                 prestations et projets, de la modification / suppression de
--                 ses photos, et de ses champs de saisie, avec un message en
--                 français. Comme pour une lettre SIGNÉE (déjà figée par la RLS
--                 de 0004 et 0027, inchangées), AJOUTER une photo reste permis :
--                 les photos ne figurent pas sur le document signé (beta.35).
--                 Ne concerne QUE les rôles de l'appli (authenticated,
--                 anon) : le worker (bon_worker) et les fonctions SECURITY
--                 DEFINER (annulation, terminer / rouvrir, annuler la lettre)
--                 gardent la main sur les colonnes de signature et sur le retour
--                 à un état modifiable. Aucune donnée modifiée. Rejouable.
-- @role:          superuser
-- @transactional: true
-- @baseline:      false
-- @down:          voir supabase/down/0045_down.sql

-- Message de verrou d'une lettre (NULL : modifiable). Lit la lettre sans RLS.
CREATE OR REPLACE FUNCTION bon.lv_verrou_message(p_lv_id bigint) RETURNS text
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = bon, pg_temp AS $$
  SELECT CASE
           WHEN lv.statut = 'signee' THEN NULL  -- déjà figée par la RLS (0004) et 0027
           WHEN lv.statut = 'envoyee'
             OR lv.documenso_document_id IS NOT NULL
             OR lv.signature_job_state IN ('recording', 'sending')
             THEN 'Ce bon est parti en signature : annulez la demande pour le modifier.'
         END
    FROM bon.lettres_voiture lv
   WHERE lv.id = p_lv_id
$$;
REVOKE ALL ON FUNCTION bon.lv_verrou_message(bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bon.lv_verrou_message(bigint) TO authenticated, service_role;

-- Rôles de l'appli seulement (pas SECURITY DEFINER : current_user = rôle réel).
CREATE OR REPLACE FUNCTION bon.verrou_signature_applicable() RETURNS boolean
  LANGUAGE sql STABLE AS $$ SELECT current_user IN ('authenticated', 'anon') $$;

-- Tables rattachées à une lettre : tours, prestations, photos, projets (lv_id),
-- lignes (via leur tour). Lettre absente (suppression en cascade) : rien à verrouiller.
CREATE OR REPLACE FUNCTION bon.trg_verrou_signature_enfant() RETURNS trigger
  LANGUAGE plpgsql AS $$
DECLARE
  v_ids bigint[] := '{}';
  v_id  bigint;
  v_msg text;
BEGIN
  IF NOT bon.verrou_signature_applicable() THEN
    RETURN COALESCE(NEW, OLD);
  END IF;
  -- Photo AJOUTÉE : permise (hors document signé, comme sur une lettre signée).
  IF TG_TABLE_NAME = 'ligne_photos' AND TG_OP = 'INSERT' THEN
    RETURN NEW;
  END IF;
  IF TG_TABLE_NAME = 'tour_lignes' THEN
    IF TG_OP <> 'DELETE' THEN v_ids := v_ids || bon.tour_lv(NEW.tour_id); END IF;
    IF TG_OP <> 'INSERT' THEN v_ids := v_ids || bon.tour_lv(OLD.tour_id); END IF;
  ELSE
    IF TG_OP <> 'DELETE' THEN v_ids := v_ids || (to_jsonb(NEW) ->> 'lv_id')::bigint; END IF;
    IF TG_OP <> 'INSERT' THEN v_ids := v_ids || (to_jsonb(OLD) ->> 'lv_id')::bigint; END IF;
  END IF;
  FOREACH v_id IN ARRAY v_ids LOOP
    CONTINUE WHEN v_id IS NULL;
    v_msg := bon.lv_verrou_message(v_id);
    IF v_msg IS NOT NULL THEN
      RAISE EXCEPTION '%', v_msg USING ERRCODE = 'check_violation';
    END IF;
  END LOOP;
  RETURN COALESCE(NEW, OLD);
END $$;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['tours', 'tour_lignes', 'lv_prestations', 'ligne_photos', 'lv_projets'] LOOP
    IF to_regclass('bon.' || t) IS NOT NULL THEN
      EXECUTE format('DROP TRIGGER IF EXISTS trg_verrou_signature ON bon.%I', t);
      EXECUTE format('CREATE TRIGGER trg_verrou_signature BEFORE INSERT OR UPDATE OR DELETE ON bon.%I '
                     'FOR EACH ROW EXECUTE FUNCTION bon.trg_verrou_signature_enfant()', t);
    END IF;
  END LOOP;
END $$;

-- La lettre elle-même : aucun champ ne change (hors updated_at) et elle ne se
-- supprime pas depuis l'appli tant qu'elle est en signature ou signée.
CREATE OR REPLACE FUNCTION bon.trg_verrou_signature_lv() RETURNS trigger
  LANGUAGE plpgsql AS $$
DECLARE
  v_msg text;
BEGIN
  IF NOT bon.verrou_signature_applicable() THEN
    RETURN COALESCE(NEW, OLD);
  END IF;
  v_msg := bon.lv_verrou_message(OLD.id);
  IF v_msg IS NULL THEN
    RETURN COALESCE(NEW, OLD);
  END IF;
  IF TG_OP = 'DELETE'
     OR (to_jsonb(NEW) - 'updated_at') IS DISTINCT FROM (to_jsonb(OLD) - 'updated_at') THEN
    RAISE EXCEPTION '%', v_msg USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_verrou_signature ON bon.lettres_voiture;
CREATE TRIGGER trg_verrou_signature BEFORE UPDATE OR DELETE ON bon.lettres_voiture
  FOR EACH ROW EXECUTE FUNCTION bon.trg_verrou_signature_lv();
