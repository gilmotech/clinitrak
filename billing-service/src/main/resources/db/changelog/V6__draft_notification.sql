--liquibase formatted sql

--changeset clinitrak:billing-v6
-- ============================================================
-- CliniTrak — Billing Service — V6 : destinataires de l'e-mail « brouillons créés »
-- Rôle des utilisateurs prévenus quand le job quotidien crée des brouillons d'échéances ; NULL = aucun e-mail (défaut).
-- ============================================================
ALTER TABLE billing_settings ADD COLUMN draft_notification_role VARCHAR(40);
