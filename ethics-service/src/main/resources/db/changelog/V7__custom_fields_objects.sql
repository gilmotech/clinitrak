-- ============================================================
-- CliniTrak — V7_ : champs configurables (JSONB) sur d'autres objets du service
-- ============================================================
ALTER TABLE meetings ADD COLUMN custom_fields JSONB NOT NULL DEFAULT '{}'::jsonb;
CREATE INDEX idx_meetings_custom_fields ON meetings USING GIN (custom_fields);
ALTER TABLE annual_reports ADD COLUMN custom_fields JSONB NOT NULL DEFAULT '{}'::jsonb;
CREATE INDEX idx_annual_reports_custom_fields ON annual_reports USING GIN (custom_fields);
ALTER TABLE correspondence ADD COLUMN custom_fields JSONB NOT NULL DEFAULT '{}'::jsonb;
CREATE INDEX idx_correspondence_custom_fields ON correspondence USING GIN (custom_fields);
ALTER TABLE committee_members ADD COLUMN custom_fields JSONB NOT NULL DEFAULT '{}'::jsonb;
CREATE INDEX idx_committee_members_custom_fields ON committee_members USING GIN (custom_fields);
