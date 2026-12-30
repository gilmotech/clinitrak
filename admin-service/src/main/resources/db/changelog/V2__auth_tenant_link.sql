-- ============================================================
-- V2 : auth-service devient propriétaire des tenants et de leurs modules.
-- admin_tenants ne garde que le profil d'administration (configuration, abonnement, logo, statut)
-- et référence le tenant d'auth-service.
-- ============================================================
ALTER TABLE admin_tenants ADD COLUMN auth_tenant_id UUID;
CREATE UNIQUE INDEX uk_admin_tenants_auth_tenant ON admin_tenants (auth_tenant_id);
COMMENT ON COLUMN admin_tenants.auth_tenant_id IS 'Identifiant du tenant dans auth-service (source de vérité des tenants et modules)';

-- Tenant de démo Saint-Luc (même établissement que dans auth-service)
UPDATE admin_tenants SET auth_tenant_id = '00000000-0000-0000-0000-000000000001' WHERE slug = 'saintluc';

-- Les modules sont désormais dans auth-service (tables modules / tenant_modules)
DROP TABLE admin_tenant_active_modules;
