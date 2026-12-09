-- @migration:     0047_partage_documents
-- @description:   (Manu 09/12/2026, « Ok go ») Partage des documents d'un chauffeur
--                 par QR code / lien valable 1 h. ADDITIVE : deux tables neuves,
--                 rien d'existant modifié (documents_chauffeur, buckets et règles
--                 de 0034/0035/0038 inchangés).
--                 - bon.partages_documents : un partage = jeton HACHÉ (sha256, le
--                   jeton en clair n'est jamais stocké), documents cochés à la
--                   création, expiration (1 h, plafonnée par contrainte), arrêt.
--                 - bon.partages_journal : création, ouvertures, envois de mail
--                   (qui, à qui, quand), arrêt.
--                 Accès : UNIQUEMENT par le worker (bon_worker, contrôles
--                 explicites dans worker/app/partage.py) ; RLS activée sans
--                 politique => aucun accès pour anon / authenticated.
-- @role:          superuser
-- @transactional: true
-- @baseline:      false
-- @down:          voir supabase/down/0047_down.sql

CREATE TABLE IF NOT EXISTS bon.partages_documents (
  id           bigserial PRIMARY KEY,
  jeton_hash   text NOT NULL UNIQUE CHECK (jeton_hash ~ '^[0-9a-f]{64}$'),
  cree_par     bigint REFERENCES bon.utilisateurs(id) ON DELETE SET NULL,
  owner_id     bigint REFERENCES bon.utilisateurs(id) ON DELETE CASCADE,
  chauffeur_id bigint REFERENCES bon.chauffeurs(id) ON DELETE CASCADE,
  doc_ids      uuid[] NOT NULL CHECK (cardinality(doc_ids) BETWEEN 1 AND 50),
  cree_le      timestamptz NOT NULL DEFAULT now(),
  expire_le    timestamptz NOT NULL,
  arrete_le    timestamptz,
  ouvertures   integer NOT NULL DEFAULT 0 CHECK (ouvertures >= 0),
  CONSTRAINT partages_duree_max CHECK (expire_le > cree_le AND expire_le <= cree_le + interval '1 hour'),
  CONSTRAINT partages_cible CHECK (owner_id IS NOT NULL OR chauffeur_id IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS partages_documents_owner_idx ON bon.partages_documents (owner_id, cree_le DESC);
CREATE INDEX IF NOT EXISTS partages_documents_chauffeur_idx ON bon.partages_documents (chauffeur_id, cree_le DESC);

CREATE TABLE IF NOT EXISTS bon.partages_journal (
  id           bigserial PRIMARY KEY,
  partage_id   bigint NOT NULL REFERENCES bon.partages_documents(id) ON DELETE CASCADE,
  evenement    text NOT NULL CHECK (evenement IN ('creation', 'ouverture', 'mail', 'arret')),
  par          bigint REFERENCES bon.utilisateurs(id) ON DELETE SET NULL,
  destinataire text CHECK (destinataire IS NULL OR char_length(destinataire) <= 254),
  le           timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS partages_journal_partage_idx ON bon.partages_journal (partage_id, le);

ALTER TABLE bon.partages_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE bon.partages_journal ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON bon.partages_documents, bon.partages_journal FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON bon.partages_documents TO bon_worker;
GRANT SELECT, INSERT ON bon.partages_journal TO bon_worker;
GRANT USAGE ON SEQUENCE bon.partages_documents_id_seq, bon.partages_journal_id_seq TO bon_worker;
