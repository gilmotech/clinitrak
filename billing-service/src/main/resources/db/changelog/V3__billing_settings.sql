--liquibase formatted sql

--changeset clinitrak:billing-v3
-- ============================================================
-- CliniTrak — Billing Service — V3 : paramètres du vendeur (mentions du PDF de facture)
-- Une ligne par tenant. Aucune valeur par défaut : sans coordonnées, le PDF est refusé.
-- ============================================================
CREATE TABLE billing_settings (
    id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id              VARCHAR(64)  NOT NULL,
    seller_name            VARCHAR(255) NOT NULL,
    seller_address         VARCHAR(500) NOT NULL,
    seller_vat             VARCHAR(30)  NOT NULL,
    seller_iban            VARCHAR(40),
    seller_bic             VARCHAR(20),
    payment_terms          VARCHAR(500),
    vat_exemption_note     VARCHAR(500),
    footer_note            VARCHAR(500),
    structured_communication BOOLEAN    NOT NULL DEFAULT FALSE,
    created_at             TIMESTAMP    NOT NULL DEFAULT NOW(),
    updated_at             TIMESTAMP    NOT NULL DEFAULT NOW(),
    deleted_at             TIMESTAMP,
    version_lock           BIGINT       NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX uq_billing_settings_tenant ON billing_settings(tenant_id);
