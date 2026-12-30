--liquibase formatted sql

--changeset clinitrak:billing-v9
-- ============================================================
-- CliniTrak — Billing Service — V9 : signature HMAC des webhooks, nombre de tentatives, envois planifiés
-- ============================================================
ALTER TABLE export_destinations ADD COLUMN signing_secret_encrypted TEXT;
ALTER TABLE export_deliveries   ADD COLUMN attempts INTEGER NOT NULL DEFAULT 1;
ALTER TABLE export_deliveries   ADD COLUMN trigger_type VARCHAR(10) NOT NULL DEFAULT 'MANUAL';

-- Un envoi planifié : chaque mois, à partir du jour indiqué, le profil est envoyé pour le mois précédent.
CREATE TABLE export_schedules (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       VARCHAR(64) NOT NULL,
    profile_id      UUID        NOT NULL,
    destination_id  UUID        NOT NULL,
    day_of_month    INTEGER     NOT NULL CHECK (day_of_month BETWEEN 1 AND 28),
    enabled         BOOLEAN     NOT NULL DEFAULT TRUE,
    last_run_on     DATE,
    created_by      VARCHAR(255),
    created_at      TIMESTAMP   NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMP   NOT NULL DEFAULT NOW(),
    deleted_at      TIMESTAMP,
    version_lock    BIGINT      NOT NULL DEFAULT 0
);
CREATE INDEX idx_export_schedules_tenant ON export_schedules(tenant_id) WHERE deleted_at IS NULL;
