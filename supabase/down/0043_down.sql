-- down 0043_derniere_mesure : retour à la mémoire d'unité seule (0002).
-- La colonne quantite est retirée (les quantités mémorisées sont perdues).
DROP FUNCTION IF EXISTS api.derniere_mesure(bigint, bigint);
DROP FUNCTION IF EXISTS api.dernieres_mesures(bigint);
DROP FUNCTION IF EXISTS bon.derniere_mesure(bigint, bigint);
DROP FUNCTION IF EXISTS bon.dernieres_mesures(bigint);

CREATE OR REPLACE FUNCTION bon.set_derniere_unite(
  p_chauffeur_id bigint, p_article_id bigint, p_unite text)
  RETURNS void
  LANGUAGE sql AS $$
  INSERT INTO bon.derniere_unite (chauffeur_id, article_id, unite, updated_at)
  VALUES (p_chauffeur_id, p_article_id, p_unite, now())
  ON CONFLICT (chauffeur_id, article_id)
  DO UPDATE SET unite = EXCLUDED.unite, updated_at = now()
$$;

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
    PERFORM bon.set_derniere_unite(v_chauffeur, NEW.article_id, NEW.unite);
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_ligne_unite ON bon.tour_lignes;
CREATE TRIGGER trg_ligne_unite
  AFTER INSERT OR UPDATE OF unite, article_id ON bon.tour_lignes
  FOR EACH ROW EXECUTE FUNCTION bon.trg_ligne_memorise_unite();

DROP FUNCTION IF EXISTS bon.set_derniere_mesure(bigint, bigint, text, numeric);
ALTER TABLE bon.derniere_unite DROP COLUMN IF EXISTS quantite;
NOTIFY pgrst, 'reload schema';
