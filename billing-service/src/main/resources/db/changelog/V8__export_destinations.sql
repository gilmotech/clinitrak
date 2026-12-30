--liquibase formatted sql

--changeset clinitrak:billing-v8
-- ============================================================
-- CliniTrak — Billing Service — V8 : destinations webhook et historique des envois d'export
-- Le jeton d'authentification est chiffré (AES-256-GCM) et n'est jamais renvoyé par l'API.
-- ============================================================
CREATE TABLE export_destinations (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       VARCHAR(64)  NOT NULL,
    name            VARCHAR(100) NOT NULL,
    url             VARCHAR(500) NOT NULL,
    header_name     VARCHAR(40)  NOT NULL DEFAULT 'Authorization',
    token_encrypted TEXT,
    created_at      TIMESTAMP    NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMP    NOT NULL DEFAULT NOW(),
    deleted_at      TIMESTAMP,
    version_lock    BIGINT       NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX uq_export_destinations_name ON export_destinations(tenant_id, lower(name)) WHERE deleted_at IS NULL;

CREATE TABLE export_deliveries (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id        VARCHAR(64)  NOT NULL,
    profile_name     VARCHAR(100) NOT NULL,
    destination_name VARCHAR(100) NOT NULL,
    period_from      DATE         NOT NULL,
    period_to        DATE         NOT NULL,
    status           VARCHAR(10)  NOT NULL,
    http_status      INTEGER,
    bytes_sent       BIGINT       NOT NULL DEFAULT 0,
    error            VARCHAR(300),
    sent_by          VARCHAR(255),
    created_at       TIMESTAMP    NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMP    NOT NULL DEFAULT NOW(),
    deleted_at       TIMESTAMP,
    version_lock     BIGINT       NOT NULL DEFAULT 0
);
CREATE INDEX idx_export_deliveries_tenant ON export_deliveries(tenant_id, created_at DESC);
