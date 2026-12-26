--liquibase formatted sql

--changeset clinitrak:exchange-6-destination
-- Destination choisie par le demandeur (CTC ou comité d'éthique). Les demandes existantes restent au CTC.
ALTER TABLE exchange_requests ADD COLUMN IF NOT EXISTS destination VARCHAR(30) NOT NULL DEFAULT 'CTC';
CREATE INDEX IF NOT EXISTS idx_exchange_requests_destination ON exchange_requests (tenant_id, destination, status);
