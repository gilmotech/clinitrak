-- Catalogue de médicaments et produits de référence (ex : NaCl 0,9 %), composition des préparations.
-- tenant_id NULL = entrée partagée par tous les tenants (lecture seule) ; sinon propre au tenant.

CREATE TABLE pharmacy_catalog (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id VARCHAR(255),
    name VARCHAR(255) NOT NULL,
    inn VARCHAR(255),
    atc_code VARCHAR(20),
    dosage VARCHAR(100),
    form VARCHAR(50),
    manufacturer VARCHAR(255),
    storage_conditions TEXT,
    kind VARCHAR(30) NOT NULL,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    source VARCHAR(20) NOT NULL DEFAULT 'MANUAL',
    source_id VARCHAR(100),
    source_synced_at TIMESTAMP WITH TIME ZONE,
    deleted BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    created_by VARCHAR(255),
    last_modified_by VARCHAR(255),
    version BIGINT DEFAULT 0
);
CREATE INDEX idx_pcat_tenant ON pharmacy_catalog (tenant_id);
-- Une entrée issue d'une source externe n'existe qu'une fois par tenant (ou une fois en partagé).
CREATE UNIQUE INDEX uk_pcat_source ON pharmacy_catalog (COALESCE(tenant_id, ''), source, source_id) WHERE source_id IS NOT NULL;

ALTER TABLE pharmacy_drugs ADD COLUMN catalog_id UUID;
ALTER TABLE pharmacy_drugs ADD CONSTRAINT fk_drug_catalog FOREIGN KEY (catalog_id) REFERENCES pharmacy_catalog (id);

CREATE TABLE pharmacy_drug_components (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id VARCHAR(255) NOT NULL,
    drug_id UUID NOT NULL,
    catalog_id UUID,
    source_drug_id UUID,
    component_role VARCHAR(30) NOT NULL,
    quantity NUMERIC(12,3),
    unit VARCHAR(30),
    notes TEXT,
    deleted BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    created_by VARCHAR(255),
    last_modified_by VARCHAR(255),
    version BIGINT DEFAULT 0,
    CONSTRAINT fk_dc_drug FOREIGN KEY (drug_id) REFERENCES pharmacy_drugs (id),
    CONSTRAINT fk_dc_catalog FOREIGN KEY (catalog_id) REFERENCES pharmacy_catalog (id),
    CONSTRAINT fk_dc_source_drug FOREIGN KEY (source_drug_id) REFERENCES pharmacy_drugs (id),
    CONSTRAINT ck_dc_one_source CHECK ((catalog_id IS NOT NULL) <> (source_drug_id IS NOT NULL))
);
CREATE INDEX idx_dc_tenant ON pharmacy_drug_components (tenant_id);
CREATE INDEX idx_dc_drug ON pharmacy_drug_components (drug_id);

-- Entrées partagées : solvants et diluants courants des préparations.
INSERT INTO pharmacy_catalog (tenant_id, name, inn, dosage, form, kind) VALUES
(NULL, 'Chlorure de sodium 0,9 %', 'sodium chloride', '0,9 %', 'SOLUTION', 'DILUENT'),
(NULL, 'Glucose 5 %', 'glucose', '5 %', 'SOLUTION', 'DILUENT'),
(NULL, 'Eau pour préparations injectables', 'water for injections', NULL, 'SOLUTION', 'DILUENT');
-- (source = MANUAL par défaut : ces trois entrées ne viennent d'aucune base officielle.)
