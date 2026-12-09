-- @migration:     0048_civilite_chauffeur
-- @description:   (Manu 09/12/2026, « Il faut ajouter le M. / Mme. Si on ne l'a pas on
--                 ne l'affiche pas. Mets-le pour tout le monde. ») Civilité de la fiche
--                 chauffeur : 'M.', 'Mme' ou vide. ADDITIVE : une colonne en plus,
--                 ajoutée EN FIN de la vue api.chauffeurs (mêmes colonnes, même ordre,
--                 mêmes droits) ; « M. » renseigné sur les fiches existantes sans civilité.
--                 Affichage officiel (page de partage, mail, journal) : « M. KERVIZIC Emmanuel ».
-- @role:          superuser
-- @transactional: true
-- @baseline:      false
-- @down:          voir supabase/down/0048_down.sql

ALTER TABLE bon.chauffeurs ADD COLUMN IF NOT EXISTS civilite text
  CONSTRAINT chauffeurs_civilite_check CHECK (civilite IS NULL OR civilite IN ('M.', 'Mme'));

CREATE OR REPLACE VIEW api.chauffeurs WITH (security_invoker = true) AS
  SELECT chauffeurs.id, chauffeurs.nom, chauffeurs.tel, chauffeurs.email, chauffeurs.camion_id,
         chauffeurs.fco_echeance, chauffeurs.carte_echeance, chauffeurs.nav_app, chauffeurs.theme,
         chauffeurs.actif, chauffeurs.created_at, chauffeurs.updated_at, chauffeurs.civilite
    FROM bon.chauffeurs;

UPDATE bon.chauffeurs SET civilite = 'M.' WHERE civilite IS NULL;

NOTIFY pgrst, 'reload schema';
