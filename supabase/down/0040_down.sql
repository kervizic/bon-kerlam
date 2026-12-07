-- down 0040_terminer_rouvrir_bon : retire « Terminer » / « Rouvrir ». Les lettres
-- déjà terminées restent au statut « a_signer » (statut existant, signables).
DROP FUNCTION IF EXISTS api.lv_terminer(bigint);
DROP FUNCTION IF EXISTS api.lv_rouvrir(bigint);
DROP FUNCTION IF EXISTS bon.lv_terminer(bigint);
DROP FUNCTION IF EXISTS bon.lv_rouvrir(bigint);
NOTIFY pgrst, 'reload schema';
