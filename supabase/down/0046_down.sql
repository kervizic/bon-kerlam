-- down 0046_document_aipr : retire le type « aipr ». Les AIPR déjà déposées sont
-- conservées en « autre » avec le libellé « AIPR » (aucun document perdu).
UPDATE bon.documents_chauffeur SET type = 'autre', libelle = COALESCE(libelle, 'AIPR') WHERE type = 'aipr';
ALTER TABLE bon.documents_chauffeur DROP CONSTRAINT IF EXISTS documents_chauffeur_type_check;
ALTER TABLE bon.documents_chauffeur ADD CONSTRAINT documents_chauffeur_type_check
  CHECK (type IN ('permis', 'carte_conducteur', 'fco_fimo', 'caces', 'autre'));
