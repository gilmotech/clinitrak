-- ============================================================
-- CliniTrak — Notification Service — V2 : chemin interne ouvert au clic sur une notification
-- ============================================================

ALTER TABLE notifications ADD COLUMN IF NOT EXISTS target_url VARCHAR(300);
