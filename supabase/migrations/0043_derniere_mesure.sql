-- @migration:     0043_derniere_mesure
-- @description:   (décision Manu 07/12/2026) « Dernière mesure utilisée » : la
--                 mémoire existante bon.derniere_unite (chauffeur + article ->
--                 unité, 0001/0002) mémorise aussi la QUANTITÉ. Écriture : le
--                 déclencheur existant des lignes (désormais aussi sur la
--                 quantité) ; une quantité vide ne remplace pas la mémoire, sauf
--                 si l'unité change (une quantité d'une autre unité n'a pas de
--                 sens). Lecture EXPOSÉE à l'appli : api.dernieres_mesures(chauffeur)
--                 (toutes ses mesures, un seul appel) et api.derniere_mesure
--                 (chauffeur, article). Chauffeur : les siennes ; bureau : toutes.
--                 La reprise du dernier chargement au même lieu reste
--                 prioritaire (règle d'interface). Additive, rejouable.
-- @role:          superuser
-- @transactional: true
-- @baseline:      false
-- @down:          voir supabase/down/0043_down.sql

ALTER TABLE bon.derniere_unite
  ADD COLUMN IF NOT EXISTS quantite numeric(12,3);

-- Mise à jour commune (déclencheur + appel explicite de l'appli).
CREATE OR REPLACE FUNCTION bon.set_derniere_mesure(
  p_chauffeur_id bigint, p_article_id bigint, p_unite text, p_quantite numeric)
  RETURNS void
  LANGUAGE sql SECURITY DEFINER SET search_path = bon, pg_temp AS $$
  INSERT INTO bon.derniere_unite (chauffeur_id, article_id, unite, quantite, updated_at)
  VALUES (p_chauffeur_id, p_article_id, p_unite, p_quantite, now())
  ON CONFLICT (chauffeur_id, article_id) DO UPDATE
     SET quantite = CASE
                      WHEN EXCLUDED.quantite IS NOT NULL THEN EXCLUDED.quantite
                      WHEN bon.derniere_unite.unite = EXCLUDED.unite THEN bon.derniere_unite.quantite
                      ELSE NULL
                    END,
         unite = EXCLUDED.unite,
         updated_at = now()
$$;
REVOKE ALL ON FUNCTION bon.set_derniere_mesure(bigint, bigint, text, numeric) FROM PUBLIC;

-- L'appel existant (changement d'unité dans l'appli) garde sa signature et
-- reste soumis à la RLS (du_write : le chauffeur n'écrit que SA mémoire) ; même
-- règle pour la quantité (effacée si l'unité change).
CREATE OR REPLACE FUNCTION bon.set_derniere_unite(
  p_chauffeur_id bigint, p_article_id bigint, p_unite text)
  RETURNS void
  LANGUAGE sql AS $$
  INSERT INTO bon.derniere_unite (chauffeur_id, article_id, unite, updated_at)
  VALUES (p_chauffeur_id, p_article_id, p_unite, now())
  ON CONFLICT (chauffeur_id, article_id) DO UPDATE
     SET quantite = CASE WHEN bon.derniere_unite.unite = EXCLUDED.unite
                         THEN bon.derniere_unite.quantite ELSE NULL END,
         unite = EXCLUDED.unite,
         updated_at = now()
$$;

-- Déclencheur des lignes : unité ET quantité, chauffeur du bon.
CREATE OR REPLACE FUNCTION bon.trg_ligne_memorise_unite() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = bon, pg_temp AS $$
DECLARE v_chauffeur bigint;
BEGIN
  IF NEW.unite IS NULL OR NEW.article_id IS NULL THEN
    RETURN NEW;
  END IF;
  SELECT lv.chauffeur_id INTO v_chauffeur
    FROM bon.tours t JOIN bon.lettres_voiture lv ON lv.id = t.lv_id
   WHERE t.id = NEW.tour_id;
  IF v_chauffeur IS NOT NULL THEN
    PERFORM bon.set_derniere_mesure(v_chauffeur, NEW.article_id, NEW.unite, NEW.quantite);
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_ligne_unite ON bon.tour_lignes;
CREATE TRIGGER trg_ligne_unite
  AFTER INSERT OR UPDATE OF unite, article_id, quantite ON bon.tour_lignes
  FOR EACH ROW EXECUTE FUNCTION bon.trg_ligne_memorise_unite();

-- Lecture.
CREATE OR REPLACE FUNCTION bon.dernieres_mesures(p_chauffeur_id bigint)
  RETURNS TABLE (article_id bigint, unite text, quantite numeric, updated_at timestamptz)
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = bon, pg_temp AS $$
BEGIN
  IF NOT (bon.is_bureau() OR p_chauffeur_id = COALESCE(bon.my_chauffeur_id(), -1)) THEN
    RAISE EXCEPTION 'Lecture non autorisée' USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN QUERY
    SELECT d.article_id, d.unite, d.quantite, d.updated_at
      FROM bon.derniere_unite d
     WHERE d.chauffeur_id = p_chauffeur_id
     ORDER BY d.updated_at DESC;
END $$;

CREATE OR REPLACE FUNCTION bon.derniere_mesure(p_chauffeur_id bigint, p_article_id bigint)
  RETURNS jsonb
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = bon, pg_temp AS $$
  SELECT jsonb_build_object('unite', m.unite, 'quantite', m.quantite)
    FROM bon.dernieres_mesures(p_chauffeur_id) m
   WHERE m.article_id = p_article_id
$$;
GRANT EXECUTE ON FUNCTION bon.dernieres_mesures(bigint), bon.derniere_mesure(bigint, bigint)
  TO authenticated, service_role;

CREATE OR REPLACE FUNCTION api.dernieres_mesures(p_chauffeur_id bigint)
  RETURNS TABLE (article_id bigint, unite text, quantite numeric, updated_at timestamptz)
  LANGUAGE sql STABLE AS $$ SELECT * FROM bon.dernieres_mesures(p_chauffeur_id) $$;
CREATE OR REPLACE FUNCTION api.derniere_mesure(p_chauffeur_id bigint, p_article_id bigint)
  RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT bon.derniere_mesure(p_chauffeur_id, p_article_id) $$;
GRANT EXECUTE ON FUNCTION api.dernieres_mesures(bigint), api.derniere_mesure(bigint, bigint)
  TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
