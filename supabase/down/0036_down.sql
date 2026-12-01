-- down 0036_beta38_tour_aller_retour : retire l'aller / retour des tours.
-- GARDE-FOU : échoue si un tour a un retour ou si une ligne est au retour (ces lignes
-- deviendraient des lignes d'aller et seraient imprimées sur le mauvais trajet).
-- Dans ce cas, décider à la main (ex. supprimer ou déplacer ces lignes) avant le down.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM bon.tours WHERE avec_retour)
     OR EXISTS (SELECT 1 FROM bon.tour_lignes WHERE sens = 'retour') THEN
    RAISE EXCEPTION 'down 0036 refusé : des tours ont un retour (données beta.38 présentes)';
  END IF;
END $$;

-- 1. Pré-remplissage serveur : version 0026.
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

  -- Ordre séquentiel.
  NEW.ordre := COALESCE(v_prev.ordre, 0) + 1;

  IF FOUND THEN
    -- Chargement = livraison du tour précédent (site permanent OU adresse de
    -- chantier), seulement si le chargement n'a pas été fourni.
    IF NEW.site_chargement_id IS NULL AND NEW.chargement_adresse IS NULL THEN
      NEW.site_chargement_id := v_prev.site_dechargement_id;
      NEW.chargement_adresse := v_prev.dechargement_adresse;
      NEW.chargement_lat     := v_prev.dechargement_lat;
      NEW.chargement_lon     := v_prev.dechargement_lon;
    END IF;

    -- Livraison : si la livraison précédente était un SITE PERMANENT (commun) et que
    -- la livraison n'a pas été fournie, pré-remplir avec la dernière adresse de
    -- chantier livrée dans le bon. Sinon, laisser vide.
    IF NEW.site_dechargement_id IS NULL AND NEW.dechargement_adresse IS NULL THEN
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

-- 2. RPC de reprise : version 0032 (aller seulement).
CREATE OR REPLACE FUNCTION bon.dernier_chargement_lignes(
  p_site_id bigint, p_adresse text, p_exclude_tour_id bigint)
  RETURNS TABLE(article_id bigint, article_nom text, quantite numeric, unite text)
  LANGUAGE sql STABLE AS $$
  WITH cible AS (
    SELECT t.id
      FROM bon.tours t
      JOIN bon.lettres_voiture lv ON lv.id = t.lv_id
     WHERE t.deleted_at IS NULL
       AND lv.deleted_at IS NULL
       AND (p_exclude_tour_id IS NULL OR t.id <> p_exclude_tour_id)
       AND (
         (p_site_id IS NOT NULL AND t.site_chargement_id = p_site_id)
         OR
         (p_adresse IS NOT NULL AND t.chargement_adresse IS NOT NULL
            AND lower(btrim(t.chargement_adresse)) = lower(btrim(p_adresse)))
       )
     ORDER BY lv.date_etablissement DESC NULLS LAST, lv.created_at DESC,
              t.ordre DESC, t.id DESC
     LIMIT 1
  )
  SELECT tl.article_id, a.nom AS article_nom, tl.quantite, tl.unite
    FROM cible c
    JOIN bon.tour_lignes tl ON tl.tour_id = c.id
    LEFT JOIN bon.articles a ON a.id = tl.article_id
   WHERE tl.article_id IS NOT NULL OR tl.quantite IS NOT NULL
   ORDER BY tl.id
$$;

-- 3. Index, trigger de normalisation, colonnes (les vues api en dépendent).
DROP INDEX IF EXISTS bon.tours_retour_site_dechargement_idx;
DROP INDEX IF EXISTS bon.tours_retour_dechargement_adresse_idx;
DROP TRIGGER IF EXISTS trg_aller_retour_defauts ON bon.tours;
DROP TRIGGER IF EXISTS trg_aller_retour_defauts ON bon.tour_lignes;
DROP FUNCTION IF EXISTS bon.trg_aller_retour_defauts();

DROP VIEW IF EXISTS api.tours;
DROP VIEW IF EXISTS api.tour_lignes;
ALTER TABLE bon.tour_lignes DROP CONSTRAINT IF EXISTS tour_lignes_sens_chk;
ALTER TABLE bon.tour_lignes DROP COLUMN IF EXISTS sens;
ALTER TABLE bon.tours DROP COLUMN IF EXISTS avec_retour;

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

NOTIFY pgrst, 'reload schema';
