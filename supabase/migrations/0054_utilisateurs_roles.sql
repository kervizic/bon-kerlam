-- @migration:     0054_utilisateurs_roles
-- @description:   (Accord de Manu le 10/12/2026 : « ok ») La colonne « Accès » de Entreprise >
--                 Équipe était vide en production et « Nouvel utilisateur » échouait : la vue
--                 api.utilisateurs n'expose pas bon.utilisateurs.roles. On l'ajoute EN FIN de vue
--                 (mêmes colonnes, même ordre, mêmes droits). Règles inchangées : lecture = bureau
--                 ou son propre compte (util_select), écriture = bureau (util_write), garde-fous
--                 des rôles (sync_user_roles, trg_zz_admin_guard). Aucune donnée modifiée.
-- @role:          superuser
-- @transactional: true
-- @baseline:      false
-- @down:          voir supabase/down/0054_down.sql

CREATE OR REPLACE VIEW api.utilisateurs WITH (security_invoker = true) AS
  SELECT utilisateurs.id, utilisateurs.email, utilisateurs.role, utilisateurs.nom, utilisateurs.auth_uid,
         utilisateurs.actif, utilisateurs.created_at, utilisateurs.updated_at, utilisateurs.exclu_statistiques,
         utilisateurs.roles
    FROM bon.utilisateurs;

NOTIFY pgrst, 'reload schema';
