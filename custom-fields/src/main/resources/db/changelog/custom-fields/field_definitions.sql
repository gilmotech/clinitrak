--liquibase formatted sql

-- ============================================================
-- Bibliothèque custom-fields : table des définitions de champs configurables.
-- À inclure depuis le master Liquibase de chaque service qui embarque la bibliothèque :
--   <include file="classpath:db/changelog/custom-fields/field_definitions.sql"/>
-- Idempotent (IF NOT EXISTS) : sans effet sur une base où la table existe déjà.
-- Par type d'objet, le service ajoute dans sa propre migration :
--   ALTER TABLE <table> ADD COLUMN IF NOT EXISTS custom_fields JSONB NOT NULL DEFAULT '{}'::jsonb;
--   CREATE INDEX IF NOT EXISTS idx_<table>_custom_fields ON <table> USING GIN (custom_fields);
-- NE JAMAIS modifier un changeset publié : ajouter un nouveau changeset à la suite.
-- ============================================================

--changeset clinitrak:custom-fields-1-field-definitions
CREATE TABLE IF NOT EXISTS field_definitions (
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
CREATE INDEX IF NOT EXISTS idx_field_definitions_lookup ON field_definitions (tenant_id, object_type);

--changeset clinitrak:custom-fields-2-printable
-- Champ « imprimable » (PDF, e-mails) : jamais pour un champ sensible (contrôlé par la bibliothèque).
ALTER TABLE field_definitions ADD COLUMN IF NOT EXISTS printable BOOLEAN NOT NULL DEFAULT FALSE;
