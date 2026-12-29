--liquibase formatted sql

--changeset clinitrak:exchange-3-email-verification-expiry
-- Durée de validité du jeton de vérification d'e-mail. Les jetons déjà émis (colonne NULL) sont traités comme
-- expirés : aucun e-mail n'avait été envoyé pour eux, le renvoi en génère un nouveau.
ALTER TABLE exchange_external_users ADD COLUMN IF NOT EXISTS email_verification_expires_at TIMESTAMP;
