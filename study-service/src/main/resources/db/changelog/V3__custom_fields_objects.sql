-- ============================================================
-- CliniTrak — V3_ : champs configurables (JSONB) sur d'autres objets du service
-- ============================================================
ALTER TABLE study_contacts ADD COLUMN custom_fields JSONB NOT NULL DEFAULT '{}'::jsonb;
CREATE INDEX idx_study_contacts_custom_fields ON study_contacts USING GIN (custom_fields);
ALTER TABLE submissions ADD COLUMN custom_fields JSONB NOT NULL DEFAULT '{}'::jsonb;
CREATE INDEX idx_submissions_custom_fields ON submissions USING GIN (custom_fields);
