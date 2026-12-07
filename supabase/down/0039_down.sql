-- down 0039_numerotation_bon_en_cours : retour à « numéro au premier tour ».
-- Les numéros déjà attribués restent (ils ne sont jamais réutilisés) ; les
-- lettres créées entre-temps gardent leur numéro, même sans tour.
DROP FUNCTION IF EXISTS api.ouvrir_bon(bigint, boolean);
DROP FUNCTION IF EXISTS bon.ouvrir_bon(bigint, boolean);
DROP TRIGGER IF EXISTS trg_lv_numero_creation ON bon.lettres_voiture;
DROP FUNCTION IF EXISTS bon.trg_lv_numero_creation();
DROP FUNCTION IF EXISTS bon.prochain_numero();
NOTIFY pgrst, 'reload schema';
