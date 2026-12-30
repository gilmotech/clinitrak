-- ============================================================
-- CliniTrak — V5 : module vendable CUSTOM_FIELDS (champs configurables)
-- Autorise la gestion des définitions de champs (création/modification/désactivation).
-- Les champs système et les valeurs déjà saisies restent utilisables sans ce module.
-- ============================================================
INSERT INTO modules (code, name, description, parent_code, display_order) VALUES
('CUSTOM_FIELDS', 'Champs configurables', 'Création et adaptation de champs personnalisés par type d''objet (études, éthique, pharmacie, CTC)', NULL, 70);

-- Tenant de démonstration initial (comme en V3)
INSERT INTO tenant_modules (tenant_id, module_code)
SELECT t.id, 'CUSTOM_FIELDS' FROM tenants t WHERE t.id = '00000000-0000-0000-0000-000000000001';
