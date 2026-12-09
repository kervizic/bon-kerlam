-- @migration:     0049_suppression_colonnes
-- @description:   Bascule du 09/12/2026 (Manu : « Enleve le numero aussi il n'a aucune
--                 utilité […] Drop le », « Note toi de drop ces colonnes lors de la
--                 bascule. », catégorie de motif d'annulation : « Supprime la valeur de
--                 la base !! »). Supprime bon.documents_chauffeur.numero (et sa contrainte)
--                 et bon.lettres_voiture.annulation_categorie. Les vues api qui les
--                 exposaient sont recréées à l'identique sans elles (mêmes colonnes dans le
--                 même ordre, security_invoker, propriétaire et droits relevés en
--                 production) ; le déclencheur des documents et les fonctions d'annulation
--                 n'y touchent plus (le paramètre p_categorie reste accepté et ignoré :
--                 signature des RPC inchangée). Ni libelle ni owner_id ne sont touchés.
-- @role:          superuser
-- @transactional: true
-- @baseline:      false
-- @down:          voir supabase/down/0049_down.sql (colonnes recréées VIDES)

CREATE OR REPLACE FUNCTION bon.trg_documents_chauffeur_check()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'bon', 'pg_temp'
AS $function$
DECLARE
  v_n int;
  v_prefix text;
BEGIN
  -- Document de fiche : jamais de compte propriétaire (le défaut owner_id = moi est annulé).
  IF NEW.chauffeur_id IS NOT NULL THEN
    NEW.owner_id := NULL;
  END IF;
  IF NEW.owner_id IS NULL AND NEW.chauffeur_id IS NULL THEN
    RAISE EXCEPTION 'Document sans propriétaire.' USING ERRCODE = 'check_violation';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NEW.owner_id IS DISTINCT FROM OLD.owner_id OR NEW.id IS DISTINCT FROM OLD.id
       OR NEW.chauffeur_id IS DISTINCT FROM OLD.chauffeur_id THEN
      RAISE EXCEPTION 'Propriétaire ou identifiant non modifiable.' USING ERRCODE = 'check_violation';
    END IF;
    NEW.created_at := OLD.created_at;
    NEW.updated_at := now();
  END IF;
  NEW.libelle := nullif(btrim(NEW.libelle), '');
  v_prefix := CASE WHEN NEW.chauffeur_id IS NOT NULL THEN 'c/' || NEW.chauffeur_id ELSE 'u/' || NEW.owner_id END;
  IF NEW.recto_path IS NULL
     OR NEW.recto_path !~ ('^' || v_prefix || '/' || NEW.id::text || '/[0-9a-f-]{36}\.(jpg|pdf)$')
     OR (NEW.verso_path IS NOT NULL
         AND NEW.verso_path !~ ('^' || v_prefix || '/' || NEW.id::text || '/[0-9a-f-]{36}\.(jpg|pdf)$'))
     OR NEW.verso_path = NEW.recto_path THEN
    RAISE EXCEPTION 'Chemin de document incohérent.' USING ERRCODE = 'check_violation';
  END IF;
  IF TG_OP = 'INSERT' THEN
    PERFORM pg_advisory_xact_lock(hashtextextended('documents_chauffeur:' || v_prefix, 0));
    SELECT count(*) INTO v_n FROM bon.documents_chauffeur
     WHERE (NEW.chauffeur_id IS NOT NULL AND chauffeur_id = NEW.chauffeur_id)
        OR (NEW.chauffeur_id IS NULL AND owner_id = NEW.owner_id);
    IF v_n >= 40 THEN
      RAISE EXCEPTION 'Maximum 40 documents par personne.' USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END $function$;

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

DROP VIEW api.documents_chauffeur;
CREATE VIEW api.documents_chauffeur WITH (security_invoker = true) AS
  SELECT documents_chauffeur.id, documents_chauffeur.owner_id, documents_chauffeur.type, documents_chauffeur.libelle, documents_chauffeur.expiration, documents_chauffeur.recto_path, documents_chauffeur.verso_path, documents_chauffeur.created_at, documents_chauffeur.updated_at, documents_chauffeur.chauffeur_id
    FROM bon.documents_chauffeur;
ALTER VIEW api.documents_chauffeur OWNER TO postgres;
GRANT SELECT, INSERT, UPDATE, DELETE ON api.documents_chauffeur TO authenticated;
GRANT SELECT ON api.documents_chauffeur TO service_role;

DROP VIEW api.lettres_voiture;
CREATE VIEW api.lettres_voiture WITH (security_invoker = true) AS
  SELECT lettres_voiture.id, lettres_voiture.numero, lettres_voiture.date_etablissement, lettres_voiture.date_prise_en_charge, lettres_voiture.expediteur, lettres_voiture.destinataire, lettres_voiture.dest_identique, lettres_voiture.camion_id, lettres_voiture.chauffeur_id, lettres_voiture.projet_id, lettres_voiture.contact_id, lettres_voiture.heures_regie, lettres_voiture.statut, lettres_voiture.preparee, lettres_voiture.owner_email, lettres_voiture.deleted_at, lettres_voiture.created_at, lettres_voiture.updated_at, lettres_voiture.documenso_document_id, lettres_voiture.signature_mode, lettres_voiture.signed_pdf_path, lettres_voiture.signature_sent_at, lettres_voiture.heures, lettres_voiture.annulation_motif, lettres_voiture.annulee_at, lettres_voiture.annulee_par, lettres_voiture.deleted_par, lettres_voiture.client_id, lettres_voiture.destinataire_client_id, lettres_voiture.quantite_estimee, lettres_voiture.quantite_estimee_unite, lettres_voiture.client_adresse_id, lettres_voiture.dest_adresse_id, lettres_voiture.signature_job_state
    FROM bon.lettres_voiture;
ALTER VIEW api.lettres_voiture OWNER TO postgres;
GRANT SELECT, INSERT, UPDATE, DELETE ON api.lettres_voiture TO authenticated;
GRANT SELECT ON api.lettres_voiture TO service_role, bon_worker;

DROP VIEW api.lv_corbeille;
CREATE VIEW api.lv_corbeille WITH (security_invoker = true) AS
  SELECT lettres_voiture.id, lettres_voiture.numero, lettres_voiture.date_etablissement, lettres_voiture.date_prise_en_charge, lettres_voiture.expediteur, lettres_voiture.destinataire, lettres_voiture.dest_identique, lettres_voiture.camion_id, lettres_voiture.chauffeur_id, lettres_voiture.projet_id, lettres_voiture.contact_id, lettres_voiture.heures_regie, lettres_voiture.statut, lettres_voiture.preparee, lettres_voiture.owner_email, lettres_voiture.deleted_at, lettres_voiture.created_at, lettres_voiture.updated_at, lettres_voiture.documenso_document_id, lettres_voiture.signature_mode, lettres_voiture.signed_pdf_path, lettres_voiture.signature_sent_at, lettres_voiture.heures, lettres_voiture.annulation_motif, lettres_voiture.annulee_at, lettres_voiture.annulee_par, lettres_voiture.deleted_par
    FROM bon.lettres_voiture
   WHERE lettres_voiture.deleted_at IS NOT NULL AND lettres_voiture.deleted_at > (now() - '30 days'::interval);
ALTER VIEW api.lv_corbeille OWNER TO postgres;
GRANT SELECT ON api.lv_corbeille TO authenticated;

ALTER TABLE bon.documents_chauffeur DROP CONSTRAINT IF EXISTS documents_chauffeur_numero_check;
ALTER TABLE bon.documents_chauffeur DROP COLUMN numero;
ALTER TABLE bon.lettres_voiture DROP COLUMN annulation_categorie;

NOTIFY pgrst, 'reload schema';
