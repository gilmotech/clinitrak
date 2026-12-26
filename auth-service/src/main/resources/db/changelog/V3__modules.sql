-- ============================================================
-- CliniTrak — V3 : Catalogue de modules vendables et droits par tenant
-- ============================================================
-- Socle non vendable (toujours actif, absent du catalogue) :
--   auth, tenants, administration, notifications, batch.
-- ============================================================

-- ----------------------------------------------------------
-- TABLE : modules (catalogue global)
-- ----------------------------------------------------------
CREATE TABLE modules (
    id            UUID         NOT NULL DEFAULT gen_random_uuid(),
    code          VARCHAR(30)  NOT NULL,
    name          VARCHAR(100) NOT NULL,
    description   VARCHAR(500),
    parent_code   VARCHAR(30),
    display_order INT          NOT NULL DEFAULT 0,
    active        BOOLEAN      NOT NULL DEFAULT TRUE,
    deleted       BOOLEAN      NOT NULL DEFAULT FALSE,
    version       BIGINT       NOT NULL DEFAULT 0,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    created_by    VARCHAR(255),
    updated_by    VARCHAR(255),

    CONSTRAINT pk_modules      PRIMARY KEY (id),
    CONSTRAINT uk_module_code  UNIQUE (code),
    CONSTRAINT chk_module_code_fmt CHECK (code ~ '^[A-Z][A-Z_]{1,29}$'),
    CONSTRAINT fk_module_parent    FOREIGN KEY (parent_code) REFERENCES modules(code),
    CONSTRAINT chk_module_not_self_parent CHECK (parent_code IS NULL OR parent_code <> code)
);

COMMENT ON TABLE  modules        IS 'Catalogue des modules vendables séparément (le socle n''en fait pas partie)';
COMMENT ON COLUMN modules.code   IS 'Code stable (ex: ETHICS) — clé fonctionnelle, valeur de la claim JWT "modules"';
COMMENT ON COLUMN modules.parent_code IS 'Module parent (un seul niveau) : un sous-module n''est effectif que si son parent l''est';
COMMENT ON COLUMN modules.active IS 'FALSE = module retiré de la vente : plus activable, ignoré dans la claim JWT';

-- Parents / modules autonomes (parent_code NULL)
INSERT INTO modules (code, name, description, parent_code, display_order) VALUES
('CTC',      'Clinical Trial Center',     'Cœur de la gestion des études : registre, statuts, contacts, soumissions, chronologie, tableau de bord', NULL, 10),
('ETHICS',   'Comité d''Éthique',         'Dossiers, réunions et avis du comité d''éthique (vendable seul)',                                       NULL, 20),
('PHARMACY', 'Pharmacie',                 'Médicaments, stocks, dispensations, levée d''aveugle (vendable seul)',                                  NULL, 30),
('EXCHANGE', 'Portail d''échanges',       'Portail externe promoteurs / CRO',                                                                      NULL, 40),
('DOCUMENT', 'Gestion documentaire',      'GED (MinIO) et versions de documents',                                                                  NULL, 50),
('BILLING',  'Facturation',               'Facturation des études',                                                                                NULL, 60);

-- Sous-modules du CTC (exigent CTC)
INSERT INTO modules (code, name, description, parent_code, display_order) VALUES
('CTC_PATIENTS',   'CTC — Patients',        'Inclusion et suivi des patients par étude (RGPD)',        'CTC', 11),
('CTC_MONITORING', 'CTC — Monitoring',      'Plan de monitoring, visites, affectation des CRA',        'CTC', 12),
('CTC_QUALITY',    'CTC — Qualité',         'Événements qualité, déviations, actions correctives',     'CTC', 13),
('CTC_FINANCE',    'CTC — Finances',        'Contrats financiers et tableau de bord financier',        'CTC', 14),
('CTC_STATISTICS', 'CTC — Statistiques',    'Demandes de statistiques (biostatistique)',               'CTC', 15),
('CTC_TRIALDESK',  'CTC — Trial desk',      'Guichet de demandes d''aide aux investigateurs',          'CTC', 16);

-- ----------------------------------------------------------
-- TABLE : tenant_modules (droits d'un tenant sur un module)
-- ----------------------------------------------------------
CREATE TABLE tenant_modules (
    id          UUID        NOT NULL DEFAULT gen_random_uuid(),
    tenant_id   UUID        NOT NULL,
    module_code VARCHAR(30) NOT NULL,
    start_date  DATE        NOT NULL DEFAULT CURRENT_DATE,
    end_date    DATE,
    active      BOOLEAN     NOT NULL DEFAULT TRUE,
    options     JSONB,
    deleted     BOOLEAN     NOT NULL DEFAULT FALSE,
    version     BIGINT      NOT NULL DEFAULT 0,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_by  VARCHAR(255),
    updated_by  VARCHAR(255),

    CONSTRAINT pk_tenant_modules   PRIMARY KEY (id),
    CONSTRAINT uk_tenant_module    UNIQUE (tenant_id, module_code),
    CONSTRAINT fk_tm_tenant        FOREIGN KEY (tenant_id)   REFERENCES tenants(id) ON DELETE CASCADE,
    CONSTRAINT fk_tm_module        FOREIGN KEY (module_code) REFERENCES modules(code),
    CONSTRAINT chk_tm_dates        CHECK (end_date IS NULL OR end_date >= start_date)
);

CREATE INDEX idx_tenant_modules_tenant ON tenant_modules(tenant_id);

COMMENT ON TABLE  tenant_modules          IS 'Modules achetés par un tenant ; un module est utilisable si active ET start_date <= aujourd''hui <= end_date (end_date inclusive, NULL = sans fin)';
COMMENT ON COLUMN tenant_modules.options  IS 'Options JSON propres à l''abonnement (quotas, fonctionnalités...)';

CREATE TRIGGER trg_modules_updated_at BEFORE UPDATE ON modules
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER trg_tenant_modules_updated_at BEFORE UPDATE ON tenant_modules
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Tenant de démo Saint-Luc : tous les modules (rien ne doit casser)
INSERT INTO tenant_modules (tenant_id, module_code)
SELECT '00000000-0000-0000-0000-000000000001', code FROM modules;
