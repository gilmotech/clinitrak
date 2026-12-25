-- ============================================================
-- CliniTrak — V2 : champs configurables (JSONB) sur les demandes d'échange (EXCHANGE_REQUEST)
-- Table des définitions (module custom-fields) + valeurs JSONB sur exchange_requests.
-- ============================================================
CREATE TABLE field_definitions (
    id            UUID         NOT NULL DEFAULT gen_random_uuid(),
    tenant_id     VARCHAR(255) NOT NULL,
    object_type   VARCHAR(50)  NOT NULL,
    field_key     VARCHAR(50)  NOT NULL,
    label         VARCHAR(150) NOT NULL,
    help_text     VARCHAR(500),
    data_type     VARCHAR(20)  NOT NULL,
    required      BOOLEAN      NOT NULL DEFAULT FALSE,
    choices       JSONB        NOT NULL DEFAULT '[]'::jsonb,
    rules         JSONB        NOT NULL DEFAULT '{}'::jsonb,
    display_order INT          NOT NULL DEFAULT 0,
    system_field  BOOLEAN      NOT NULL DEFAULT FALSE,
    active        BOOLEAN      NOT NULL DEFAULT TRUE,
    read_roles    JSONB        NOT NULL DEFAULT '[]'::jsonb,
    write_roles   JSONB        NOT NULL DEFAULT '[]'::jsonb,
    sensitive     BOOLEAN      NOT NULL DEFAULT FALSE,
    version       INT          NOT NULL DEFAULT 1,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT pk_field_definitions PRIMARY KEY (id),
    CONSTRAINT uk_field_definition_key UNIQUE (tenant_id, object_type, field_key),
    CONSTRAINT chk_field_key_fmt CHECK (field_key ~ '^[a-z][a-z0-9_]{1,49}$'),
    CONSTRAINT chk_field_type CHECK (data_type IN ('TEXT','LONG_TEXT','NUMBER','DATE','BOOLEAN','SELECT','MULTI_SELECT'))
);
CREATE INDEX idx_field_definitions_lookup ON field_definitions (tenant_id, object_type);

ALTER TABLE exchange_requests ADD COLUMN custom_fields JSONB NOT NULL DEFAULT '{}'::jsonb;
CREATE INDEX idx_exchange_requests_custom_fields ON exchange_requests USING GIN (custom_fields);
