-- ============================================================
-- CliniTrak — V7 : libellés personnalisés par tenant (renommage des champs des écrans)
-- Une ligne = un libellé redéfini ; absence de ligne = libellé par défaut du frontend.
-- ============================================================
CREATE TABLE tenant_labels (
    id         UUID         NOT NULL DEFAULT gen_random_uuid(),
    tenant_id  UUID         NOT NULL,
    label_key  VARCHAR(100) NOT NULL,
    label_text VARCHAR(80)  NOT NULL,
    deleted    BOOLEAN      NOT NULL DEFAULT FALSE,
    version    BIGINT       NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    created_by VARCHAR(255),
    updated_by VARCHAR(255),

    CONSTRAINT pk_tenant_labels PRIMARY KEY (id),
    CONSTRAINT uk_tenant_label  UNIQUE (tenant_id, label_key),
    CONSTRAINT fk_tenant_labels_tenant FOREIGN KEY (tenant_id) REFERENCES tenants (id)
);
CREATE INDEX idx_tenant_labels_tenant ON tenant_labels (tenant_id);
