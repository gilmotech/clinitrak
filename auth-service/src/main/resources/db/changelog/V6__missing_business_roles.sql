-- ============================================================
-- CliniTrak — V6 : rôles métier utilisés par les contrôles d'accès mais jamais créés
-- Les services protègent des endpoints avec ROLE_CTC_MANAGER, ROLE_CE_MEMBER, ROLE_STUDY_COORDINATOR,
-- ROLE_QUALITY_MANAGER et ROLE_BIOSTATISTICIAN, absents du seed V2 : aucun compte ne pouvait les recevoir
-- (une invitation avec ce rôle échouait). Création idempotente ; permissions à définir avec le métier.
-- ============================================================
INSERT INTO roles (id, name, description, tenant_id)
SELECT gen_random_uuid(), v.name, v.description, NULL
FROM (VALUES
    ('ROLE_CTC_MANAGER',       'Responsable du Clinical Trial Center'),
    ('ROLE_CE_MEMBER',         'Membre du Comité d''Éthique'),
    ('ROLE_STUDY_COORDINATOR', 'Coordinateur d''étude'),
    ('ROLE_QUALITY_MANAGER',   'Responsable qualité'),
    ('ROLE_BIOSTATISTICIAN',   'Biostatisticien')
) AS v(name, description)
WHERE NOT EXISTS (SELECT 1 FROM roles r WHERE r.name = v.name AND r.tenant_id IS NULL);
