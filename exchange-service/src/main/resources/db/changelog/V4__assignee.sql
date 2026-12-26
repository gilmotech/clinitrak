--liquibase formatted sql

--changeset clinitrak:exchange-4-assignee
-- Propriétaire interne d'une demande : identifiant de l'utilisateur d'auth-service (nullable) et son nom affichable,
-- figé à l'attribution (lecture sans appel à auth-service ; l'e-mail interne n'est jamais stocké ici).
ALTER TABLE exchange_requests ADD COLUMN IF NOT EXISTS assigned_to UUID;
ALTER TABLE exchange_requests ADD COLUMN IF NOT EXISTS assigned_to_name VARCHAR(200);
CREATE INDEX IF NOT EXISTS idx_exchange_requests_assigned_to ON exchange_requests (tenant_id, assigned_to);
