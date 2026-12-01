-- @migration:     0036_beta38_tour_aller_retour
-- @description:   (beta.38) Aller / Retour dans un tour. Un tour = l'aller (chargement
--                 A -> déchargement B) ; avec_retour = true ajoute le retour B -> A
--                 (adresses NON stockées : toujours l'inverse de l'aller). Les lignes
--                 d'article portent leur sens ('aller' | 'retour'). La RPC de reprise
--                 du dernier chargement considère qu'un retour de A -> B charge en B.
--                 Le pré-remplissage serveur d'un nouveau tour (trigger beta.28)
--                 enchaîne sur A si le tour précédent a un retour (camion revenu au
--                 départ), sinon sur B. Additive, idempotente, down fourni.
-- @role:          superuser
-- @transactional: true
-- @baseline:      false
-- @down:          voir supabase/down/0036_down.sql

-- 1. Colonnes (défauts = comportement actuel : pas de retour, lignes à l'aller).
ALTER TABLE bon.tours
  ADD COLUMN IF NOT EXISTS avec_retour boolean NOT NULL DEFAULT false;
ALTER TABLE bon.tour_lignes
  ADD COLUMN IF NOT EXISTS sens text NOT NULL DEFAULT 'aller';
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'tour_lignes_sens_chk') THEN
    ALTER TABLE bon.tour_lignes
      ADD CONSTRAINT tour_lignes_sens_chk CHECK (sens IN ('aller', 'retour'));
  END IF;
END $$;

-- 2. Normalisation NULL -> défaut AVANT les contraintes NOT NULL. Indispensable pour
--    l'annulation (bon.lv_undo) d'une action enregistrée AVANT cette migration : son
--    instantané jsonb ne contient pas ces colonnes et jsonb_populate_record les
--    mettrait à NULL (UPDATE complet ou ré-insertion d'une ligne supprimée).
CREATE OR REPLACE FUNCTION bon.trg_aller_retour_defauts() RETURNS trigger
  LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME = 'tours' THEN
    NEW.avec_retour := COALESCE(NEW.avec_retour, false);
  ELSE
    NEW.sens := COALESCE(NEW.sens, 'aller');
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_aller_retour_defauts ON bon.tours;
CREATE TRIGGER trg_aller_retour_defauts BEFORE INSERT OR UPDATE ON bon.tours
  FOR EACH ROW EXECUTE FUNCTION bon.trg_aller_retour_defauts();
DROP TRIGGER IF EXISTS trg_aller_retour_defauts ON bon.tour_lignes;
CREATE TRIGGER trg_aller_retour_defauts BEFORE INSERT OR UPDATE ON bon.tour_lignes
  FOR EACH ROW EXECUTE FUNCTION bon.trg_aller_retour_defauts();

-- 3. Vues api (SELECT * figé à la création) : recréées pour exposer les colonnes.
CREATE OR REPLACE VIEW api.tours WITH (security_invoker = true) AS
  SELECT * FROM bon.tours;
ALTER VIEW api.tours OWNER TO postgres;
GRANT SELECT, INSERT, UPDATE, DELETE ON api.tours TO authenticated;
GRANT SELECT ON api.tours TO service_role, bon_worker;

CREATE OR REPLACE VIEW api.tour_lignes WITH (security_invoker = true) AS
  SELECT * FROM bon.tour_lignes;
ALTER VIEW api.tour_lignes OWNER TO postgres;
GRANT SELECT, INSERT, UPDATE, DELETE ON api.tour_lignes TO authenticated;
GRANT SELECT ON api.tour_lignes TO service_role, bon_worker;

-- 4. Index : un retour de A -> B charge en B (recherche par lieu de déchargement).
CREATE INDEX IF NOT EXISTS tours_retour_site_dechargement_idx
  ON bon.tours (site_dechargement_id)
  WHERE deleted_at IS NULL AND avec_retour AND site_dechargement_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS tours_retour_dechargement_adresse_idx
  ON bon.tours (lower(btrim(dechargement_adresse)))
  WHERE deleted_at IS NULL AND avec_retour AND dechargement_adresse IS NOT NULL;

-- 5. RPC de reprise : dernier CHARGEMENT fait au lieu donné, aller OU retour.
--    - aller d'un tour dont le chargement est ce lieu -> ses lignes 'aller' ;
--    - retour d'un tour (avec_retour) dont le DÉchargement est ce lieu -> ses
--      lignes 'retour' (le camion recharge en B).
--    Même signature et même tri qu'en 0032 ; à égalité dans un même tour, le
--    retour (postérieur) l'emporte. RLS appliquée (SECURITY INVOKER via api).
CREATE OR REPLACE FUNCTION bon.dernier_chargement_lignes(
  p_site_id bigint, p_adresse text, p_exclude_tour_id bigint)
  RETURNS TABLE(article_id bigint, article_nom text, quantite numeric, unite text)
  LANGUAGE sql STABLE AS $$
  WITH chargements AS (
    SELECT t.id AS tour_id, 'aller'::text AS sens, 0 AS rang,
           lv.date_etablissement, lv.created_at, t.ordre
      FROM bon.tours t
      JOIN bon.lettres_voiture lv ON lv.id = t.lv_id
     WHERE t.deleted_at IS NULL AND lv.deleted_at IS NULL
       AND (p_exclude_tour_id IS NULL OR t.id <> p_exclude_tour_id)
       AND ((p_site_id IS NOT NULL AND t.site_chargement_id = p_site_id)
         OR (p_adresse IS NOT NULL AND t.chargement_adresse IS NOT NULL
             AND lower(btrim(t.chargement_adresse)) = lower(btrim(p_adresse))))
    UNION ALL
    SELECT t.id, 'retour', 1, lv.date_etablissement, lv.created_at, t.ordre
      FROM bon.tours t
      JOIN bon.lettres_voiture lv ON lv.id = t.lv_id
     WHERE t.deleted_at IS NULL AND lv.deleted_at IS NULL AND t.avec_retour
       AND (p_exclude_tour_id IS NULL OR t.id <> p_exclude_tour_id)
       AND ((p_site_id IS NOT NULL AND t.site_dechargement_id = p_site_id)
         OR (p_adresse IS NOT NULL AND t.dechargement_adresse IS NOT NULL
             AND lower(btrim(t.dechargement_adresse)) = lower(btrim(p_adresse))))
  ), cible AS (
    SELECT tour_id, sens FROM chargements
     ORDER BY date_etablissement DESC NULLS LAST, created_at DESC,
              ordre DESC, tour_id DESC, rang DESC
     LIMIT 1
  )
  SELECT tl.article_id, a.nom AS article_nom, tl.quantite, tl.unite
    FROM cible c
    JOIN bon.tour_lignes tl ON tl.tour_id = c.tour_id AND tl.sens = c.sens
    LEFT JOIN bon.articles a ON a.id = tl.article_id
   WHERE tl.article_id IS NOT NULL OR tl.quantite IS NOT NULL
   ORDER BY tl.id
$$;
-- api.dernier_chargement_lignes (0032) délègue à bon.* : inchangée.

-- 6. Pré-remplissage serveur d'un nouveau tour (remplace la version 0026) :
--    chargement = A si le tour précédent a un retour (camion revenu au départ),
--    sinon B (livraison précédente). La proposition de la dernière adresse de
--    chantier en livraison (beta.28) ne s'applique qu'après un aller simple.
CREATE OR REPLACE FUNCTION bon.trg_tour_prefill() RETURNS trigger
  LANGUAGE plpgsql AS $$
DECLARE
  v_prev bon.tours;
  v_prev_dech_commun boolean := false;
  v_last_chantier RECORD;
BEGIN
  SELECT * INTO v_prev
    FROM bon.tours
   WHERE lv_id = NEW.lv_id AND deleted_at IS NULL
   ORDER BY ordre DESC, id DESC
   LIMIT 1;

  NEW.ordre := COALESCE(v_prev.ordre, 0) + 1;

  IF FOUND THEN
    IF NEW.site_chargement_id IS NULL AND NEW.chargement_adresse IS NULL THEN
      IF v_prev.avec_retour THEN
        NEW.site_chargement_id := v_prev.site_chargement_id;
        NEW.chargement_adresse := v_prev.chargement_adresse;
        NEW.chargement_lat     := v_prev.chargement_lat;
        NEW.chargement_lon     := v_prev.chargement_lon;
      ELSE
        NEW.site_chargement_id := v_prev.site_dechargement_id;
        NEW.chargement_adresse := v_prev.dechargement_adresse;
        NEW.chargement_lat     := v_prev.dechargement_lat;
        NEW.chargement_lon     := v_prev.dechargement_lon;
      END IF;
    END IF;

    IF NOT v_prev.avec_retour
       AND NEW.site_dechargement_id IS NULL AND NEW.dechargement_adresse IS NULL THEN
      SELECT (s.portee = 'commun') INTO v_prev_dech_commun
        FROM bon.sites s WHERE s.id = v_prev.site_dechargement_id;
      IF COALESCE(v_prev_dech_commun, false) THEN
        SELECT t.dechargement_adresse AS adresse, t.dechargement_lat AS lat,
               t.dechargement_lon AS lon
          INTO v_last_chantier
          FROM bon.tours t
         WHERE t.lv_id = NEW.lv_id AND t.deleted_at IS NULL
           AND t.dechargement_adresse IS NOT NULL
         ORDER BY t.ordre DESC, t.id DESC
         LIMIT 1;
        IF FOUND THEN
          NEW.dechargement_adresse := v_last_chantier.adresse;
          NEW.dechargement_lat     := v_last_chantier.lat;
          NEW.dechargement_lon     := v_last_chantier.lon;
        END IF;
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END $$;

NOTIFY pgrst, 'reload schema';
