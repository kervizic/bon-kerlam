-- down 0045_verrou_signature : retire le verrou « bon parti en signature »
-- (0027, lettre signée, reste en place). Aucune donnée touchée.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['tours', 'tour_lignes', 'lv_prestations', 'ligne_photos', 'lv_projets', 'lettres_voiture'] LOOP
    IF to_regclass('bon.' || t) IS NOT NULL THEN
      EXECUTE format('DROP TRIGGER IF EXISTS trg_verrou_signature ON bon.%I', t);
    END IF;
  END LOOP;
END $$;
DROP FUNCTION IF EXISTS bon.trg_verrou_signature_lv();
DROP FUNCTION IF EXISTS bon.trg_verrou_signature_enfant();
DROP FUNCTION IF EXISTS bon.verrou_signature_applicable();
DROP FUNCTION IF EXISTS bon.lv_verrou_message(bigint);
