-- @migration:     0046_document_aipr
-- @description:   (Manu 08/12/2026) Nouveau type de document chauffeur « aipr »
--                 (Autorisation d'intervention à proximité des réseaux, valable
--                 5 ans) : élargit seulement la contrainte de type de
--                 bon.documents_chauffeur (0034). Mêmes droits, même stockage,
--                 mêmes échéances que les autres types. Aucune donnée modifiée.
-- @role:          superuser
-- @transactional: true
-- @baseline:      false
-- @down:          voir supabase/down/0046_down.sql

ALTER TABLE bon.documents_chauffeur DROP CONSTRAINT IF EXISTS documents_chauffeur_type_check;
ALTER TABLE bon.documents_chauffeur ADD CONSTRAINT documents_chauffeur_type_check
  CHECK (type IN ('permis', 'carte_conducteur', 'fco_fimo', 'caces', 'aipr', 'autre'));
