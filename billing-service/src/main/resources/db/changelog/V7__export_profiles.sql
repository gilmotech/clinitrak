--liquibase formatted sql

--changeset clinitrak:billing-v7
-- ============================================================
-- CliniTrak — Billing Service — V7 : profils d'export comptable
-- Un profil = colonnes choisies (ordre, en-têtes), format, séparateurs ; sauvegardé par tenant, nom unique.
-- ============================================================
CREATE TABLE export_profiles (
    id                    UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id             VARCHAR(64)  NOT NULL,
    name                  VARCHAR(100) NOT NULL,
    description           VARCHAR(500),
    format                VARCHAR(10)  NOT NULL,
    granularity           VARCHAR(10)  NOT NULL,
    delimiter             VARCHAR(2)   NOT NULL,
    decimal_separator     VARCHAR(1)   NOT NULL,
    credit_note_negative  BOOLEAN      NOT NULL,
    columns_json          TEXT         NOT NULL,
    created_at            TIMESTAMP    NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMP    NOT NULL DEFAULT NOW(),
    deleted_at            TIMESTAMP,
    version_lock          BIGINT       NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX uq_export_profiles_name ON export_profiles(tenant_id, lower(name)) WHERE deleted_at IS NULL;
