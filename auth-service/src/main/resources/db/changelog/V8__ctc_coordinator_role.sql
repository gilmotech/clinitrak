-- ============================================================
-- CliniTrak — V8 : rôle système CTC_COORDINATOR (coordinateur de terrain du CTC)
-- Gère au quotidien la demande sur site pour la firme et le médecin : traite les demandes d'échange, crée l'étude,
-- les contrats financiers et les factures. Périmètre de CTC_MANAGER sans les droits d'administration du CTC.
-- Les rôles système sont globaux (tenant_id NULL) : un seul enregistrement sert tous les tenants existants et futurs.
-- Création idempotente (rejouable).
-- ============================================================
INSERT INTO roles (id, name, description, tenant_id)
SELECT gen_random_uuid(), 'ROLE_CTC_COORDINATOR', 'Coordinateur de terrain du CTC', NULL
WHERE NOT EXISTS (SELECT 1 FROM roles r WHERE r.name = 'ROLE_CTC_COORDINATOR' AND r.tenant_id IS NULL);

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.name IN ('STUDY:READ', 'STUDY:CREATE', 'STUDY:UPDATE',
                                 'CTC:READ', 'CTC:CREATE',
                                 'BILLING:READ', 'BILLING:CREATE',
                                 'DOC:READ', 'DOC:UPLOAD')
WHERE r.name = 'ROLE_CTC_COORDINATOR' AND r.tenant_id IS NULL
  AND NOT EXISTS (SELECT 1 FROM role_permissions rp WHERE rp.role_id = r.id AND rp.permission_id = p.id);
